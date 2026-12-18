import {test} from 'node:test';
import {PLATFORM_STUBS, forPglite} from './support/platformStubs.js';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {createHandler} from '../supabase/functions/seo-search-console-sync/handler.js';

const MIGRATIONS = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort();

async function freshDb() {
  const db = new PGlite({extensions:{vector}});
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema extensions;
    create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema public,auth,storage to anon,authenticated;grant select,insert,delete,update on storage.objects to anon,authenticated;
    create schema vault;
    create table vault.secrets(id uuid primary key default gen_random_uuid(),name text unique,secret text,description text,created_at timestamptz not null default now());
    create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
    create function vault.create_secret(p_secret text,p_name text,p_description text default null) returns uuid language plpgsql as $$
      declare new_id uuid; begin insert into vault.secrets(name,secret,description) values(p_name,p_secret,p_description) returning id into new_id; return new_id; end;$$;
    create function public.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
    create schema net;
    create table net._http_calls(id serial primary key,url text,body jsonb,headers jsonb,called_at timestamptz default now());
    create function net.http_post(url text,body jsonb default null,headers jsonb default null,timeout_milliseconds integer default null) returns bigint
      language plpgsql as $$ declare new_id bigint; begin insert into net._http_calls(url,body,headers) values(url,body,headers) returning id into new_id; return new_id; end; $$;`);
  await db.exec(PLATFORM_STUBS);
  for (const file of MIGRATIONS) { const sql = await readFile(new URL('../supabase/migrations/'+file, import.meta.url), 'utf8'); await db.exec(forPglite(sql)); }
  async function as(actor, role = 'authenticated') { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); }
  async function raw(sql, params) { await db.exec('reset role'); return db.query(sql, params); }
  return { db, as, raw };
}

let n = 0;
const id = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');
const day = offset => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);

test('rows are saved once per day, page and search, and saving a day again replaces it', async () => {
  const {db, as, raw} = await freshDb();
  await as(null, 'service_role');
  const row = {day: day(3), page: 'https://credabilia.com/item/a', query: 'sidney crosby signed photo', clicks: 1, impressions: 10, position: 7.5};
  assert.equal((await db.query('select public.seo_ingest_search_rows($1) as n', [JSON.stringify([row])])).rows[0].n, 1);
  await db.query('select public.seo_ingest_search_rows($1)', [JSON.stringify([{...row, clicks: 2, impressions: 12}])]);
  const rows = (await raw('select * from public.seo_search_daily')).rows;
  assert.equal(rows.length, 1); assert.equal(rows[0].clicks, 2); assert.equal(rows[0].impressions, 12);
  await assert.rejects(() => db.query("select public.seo_ingest_search_rows('{}'::jsonb)"), /list/);
});

test('only the sync job can write search data, and only the operator can read the report', async () => {
  const {db, as, raw} = await freshDb();
  const member = id(), operator = id();
  await raw('insert into auth.users(id,email) values($1,$2),($3,$4)', [member, 'member@example.test', operator, 'op@example.test']);
  await raw('insert into public.operators(user_id) values($1)', [operator]);
  await as(member);
  await assert.rejects(() => db.query("select public.seo_ingest_search_rows('[]'::jsonb)"), /permission denied/);
  await assert.rejects(() => db.query('select * from public.seo_search_daily'), /permission denied/);
  await assert.rejects(() => db.query('select public.admin_seo_report()'), /Not authorized/);
  await as(operator);
  const empty = (await db.query('select public.admin_seo_report() as r')).rows[0].r;
  assert.equal(empty.newest_day, null); assert.deepEqual(empty.low_ctr, []); assert.deepEqual(empty.suggestions, []);
});

test('the weekly report compares this week to last, and names the searches and pages to work on', async () => {
  const {db, as, raw} = await freshDb();
  const operator = id(); await raw('insert into auth.users(id,email) values($1,$2)', [operator, 'op@example.test']); await raw('insert into public.operators(user_id) values($1)', [operator]);
  const rows = [
    {day: day(3), page: 'https://credabilia.com/item/a', query: 'frameworth crosby photo', clicks: 0, impressions: 30, position: 6},     // seen, never clicked
    {day: day(3), page: 'https://credabilia.com/category/sports', query: 'sports memorabilia', clicks: 1, impressions: 15, position: 12}, // close to page one
    {day: day(10), page: 'https://credabilia.com/', query: 'credabilia', clicks: 2, impressions: 10, position: 3},                      // the week before
  ];
  const pageRows = [
    {day: day(3), page: 'https://credabilia.com/item/a', query: '', clicks: 0, impressions: 40, position: 6},
    {day: day(3), page: 'https://credabilia.com/category/sports', query: '', clicks: 1, impressions: 20, position: 12},
    {day: day(10), page: 'https://credabilia.com/', query: '', clicks: 2, impressions: 12, position: 3},
    {day: day(3), page: '', query: '', clicks: 1, impressions: 50, position: 7},   // the whole site, as Search Console's own headline shows it
    {day: day(10), page: '', query: '', clicks: 2, impressions: 12, position: 3},
  ]; // what Google reports for the pages and the site overall, including phrases it hides
  await as(null, 'service_role'); await db.query('select public.seo_ingest_search_rows($1)', [JSON.stringify([...rows, ...pageRows])]);
  await as(operator);
  const report = (await db.query('select public.admin_seo_report() as r')).rows[0].r;
  assert.equal(report.last_7_days.impressions, 50, 'totals come from the site-wide rows, so they match Search Console and hidden phrases still count'); assert.equal(report.last_7_days.clicks, 1);
  assert.equal(report.previous_7_days.impressions, 12); assert.equal(report.previous_7_days.clicks, 2);
  assert.equal(Number(report.last_7_days.position), 7);
  assert.deepEqual(report.low_ctr.map(r => r.query), ['frameworth crosby photo']);
  assert.deepEqual(report.striking_distance.map(r => r.query), ['sports memorabilia']);
  assert.equal(report.top_queries[0].query, 'credabilia'); assert.equal(report.top_queries[0].clicks, 2, 'the search with the most clicks leads, over the 28 days');
  assert.ok(report.suggestions.some(s => s.includes('/item/a') && s.includes('frameworth crosby photo')), 'a plain instruction for the low-click search');
  assert.ok(report.suggestions.some(s => s.includes('/category/sports') && s.includes('close to page one')));
  assert.ok(report.suggestions.some(s => s.includes('/item/a') && s.includes('40 times with no clicks')), 'a page seen 40 times with no clicks');
  assert.ok(report.top_queries.every(q => q.query !== ''), 'page-level rows are never listed as a search');
});

test('the report lists public listings too thin to rank, with the reason, and leaves out healthy ones', async () => {
  const {db, as, raw} = await freshDb();
  const operator = id(), seller = id();
  await raw('insert into auth.users(id,email) values($1,$2),($3,$4)', [operator, 'op@example.test', seller, 'seller@example.test']); await raw('insert into public.operators(user_id) values($1)', [operator]);
  const make = async (title, description, tags) => (await raw("insert into public.listings(seller_id,title,description,category,price_cents,status,tags) values($1,$2,$3,'Sports',5000,'active',$4) returning id", [seller, title, description, JSON.stringify(tags)])).rows[0].id;
  const thin = await make('Ball', 'Signed ball, good shape.', []);
  const healthy = await make('Mike Tyson Red Everlast Boxing Glove with Handwritten Signature', 'A red Everlast boxing glove with a handwritten signature in black marker, shown in clear photos from several angles.', ['mike tyson']);
  await raw("insert into public.listing_media(listing_id,path,kind,position) values($1,'x/y.jpg','item',0)", [healthy]);
  await as(operator);
  const report = (await db.query('select public.admin_seo_report() as r')).rows[0].r;
  const found = report.listing_issues.find(l => l.id === thin);
  assert.deepEqual([...found.issues].sort(), ['no photo', 'no tags', 'short title', 'thin description']);
  assert.ok(!report.listing_issues.some(l => l.id === healthy));
  assert.ok(report.suggestions.some(s => s.includes('1 public listings')));
});

// The daily brief uses the same Google rows as the existing dashboard. Simulate
// both privileged callers without ever hitting search or model endpoints.
const ali = 'https://credabilia.com/autograph/muhammad-ali';
const mantle = 'https://credabilia.com/autograph/mickey-mantle';
const observation = (day, page, clicks, impressions, position, query = '') => ({ day, page, query, clicks, impressions, position });

async function briefDb(t) {
  const { db, as, raw } = await freshDb();
  t.after(() => db.close());
  const member = id(), operator = id();
  await raw('insert into auth.users(id,email) values($1,$2),($3,$4)', [member, 'member@example.test', operator, 'op@example.test']);
  await raw('insert into public.operators(user_id) values($1)', [operator]);
  const value = async (expression, params = []) => (await db.query('select ' + expression + ' as value', params)).rows[0].value;
  return {
    member, operator, as, raw, db, service: () => as(null, 'service_role'),
    ingest: rows => value('public.seo_ingest_search_rows($1)', [JSON.stringify(rows)]),
    log: (status, count) => value('public.seo_log_sync($1,$2)', [status, count]),
    claim: () => value('public.seo_claim_brief()'),
    finish: (date, document, issue = null) => value('public.seo_finish_brief($1,$2,$3)', [date, document && JSON.stringify(document), issue]),
    report: () => value('public.admin_seo_brief()'),
    track: (date, page) => value('public.admin_track_seo_edit($1,$2)', [date, page]),
    close: (date, kind, target, status) => value('public.admin_close_seo_suggestion($1,$2,$3,$4)', [date, kind, target, status]),
    refresh: step => value('public.admin_seo_refresh($1)', [step]),
  };
}

test('daily SEO brief separates operator and worker access, claims a successful import once and keeps the last good brief on failure', async t => {
  const { member, operator, as, raw, db, service, ingest, log, claim, finish, report, track } = await briefDb(t);
  const date = day(3), next = day(2), phrase = 'muhammad ali signed gloves worth';
  for (const [user, role] of [[null, 'anon'], [member, 'authenticated'], [operator, 'authenticated']]) {
    await as(user, role);
    await assert.rejects(claim, /permission denied/);
    await assert.rejects(() => finish(date, null, 'error'), /permission denied/);
    await assert.rejects(() => db.query('select * from seo_internal.briefs'), /permission denied/);
    await assert.rejects(() => db.query('select * from seo_internal.edits'), /permission denied/);
    if (user !== operator) {
      await assert.rejects(report, /permission denied|Not authorized/);
      await assert.rejects(() => track(date, ali), /permission denied|Not authorized/);
    }
  }
  assert.deepEqual(await report(), { latest: null, saved: null, tracked: [], first_seen: {}, closed: [] });
  await service();
  const saved = await ingest([
    observation(day(10), '', 1, 41, 17), observation(date, '', 5, 380, 14.3),
    observation(date, ali, 0, 74, 10.9), observation(date, mantle, 0, 59, 11),
    observation(date, ali, 0, 10, 14.2, phrase), observation(date, ali, 0, 4, 6, 'someone@example.test'),
    observation(date, ali, 0, 2, 10, '5551234567')
  ]);
  assert.equal(await claim(), null, 'no completed sync');
  await log('failed', saved);
  assert.equal(await claim(), null);
  await log('ok', 0);
  assert.equal(await claim(), null);
  await log('ok', saved);
  const input = await claim();
  assert.equal(input.newest_day, date);
  assert.deepEqual(input.last_7_days, { clicks: 5, impressions: 380, position: 14.3 });
  assert.deepEqual(input.previous_7_days, { clicks: 1, impressions: 41, position: 17 });
  assert.deepEqual(input.pages.map(p => [p.page, p.impressions]), [[ali, 74], [mantle, 59]]);
  assert.deepEqual(input.pages[0].queries, [{ query: phrase, clicks: 0, impressions: 10, avg_position: 14.2 }]);
  assert.deepEqual(input.top_queries, input.pages[0].queries);
  assert.equal(await claim(), null, 'a second call cannot claim a running job');
  const document = { model: 'test-model', actions: [{ page: ali, title: 'Gloves' }], articles: [], evidence: input.pages };
  await assert.rejects(() => finish(date, {}), /Invalid SEO brief/);
  assert.equal(await finish(date, document), true);
  assert.equal(await finish(date, null, 'late-failure'), false, 'completed results cannot be overwritten');
  await as(operator);
  const ready = await report();
  assert.equal(ready.latest.status, 'ready');
  assert.equal(ready.saved.data_day, date);
  assert.deepEqual(ready.saved.evidence, input.pages);
  await service();
  await ingest([observation(next, '', 1, 12, 7)]);
  assert.equal(await claim(), null, 'another data date cannot trigger a second paid run today');
  await raw('update seo_internal.briefs set run_day=run_day-1');
  await service();
  assert.equal((await claim()).newest_day, next);
  assert.equal(await finish(next, null, 'model_failed'), true);
  await as(operator);
  const fallback = await report();
  assert.equal(fallback.latest.status, 'failed');
  assert.equal(fallback.latest.issue, 'model_failed');
  assert.deepEqual(fallback.saved, ready.saved);
});

test('SEO edits detect changed metadata only, support manual tracking and compare complete windows excluding edit day', async t => {
  const { operator, as, raw, service, ingest, log, claim, finish, report, track } = await briefDb(t);
  const date = day(4), next = day(3), other = 'https://credabilia.com/autograph/babe-ruth';
  await service();
  const actions = [{ page: ali, title: 'New title' }, { page: mantle, description: 'New summary' }, { page: other, title: 'Existing title' }];
  const document = { model: 'test-model', actions, articles: [], evidence: [
    { page: ali, title: 'Old title' }, { page: mantle, description: 'Old summary' }, { page: other, title: 'Existing title' }
  ] };
  await ingest([observation(date, '', 2, 70, 8)]);
  await log('ok', 1);
  await claim();
  assert.equal(await finish(date, document), true);
  await raw('update seo_internal.briefs set run_day=run_day-1');
  await service();
  await ingest([observation(next, '', 3, 60, 6)]);
  await claim();
  assert.equal(await finish(next, { ...document, actions: [], evidence: actions }), true);
  await as(operator);
  const detected = (await report()).tracked;
  assert.deepEqual(detected.map(r => [r.page, r.source, r.data_day]).sort(), [[ali, 'detected', date], [mantle, 'detected', date]].sort());
  await assert.rejects(() => track(date, 'https://credabilia.com/no-such-page'), /Unknown recommendation/);
  await track(date, other);
  await track(date, other);
  assert.equal((await report()).tracked.length, 3, 'marking the same recommendation twice is harmless');

  // Freeze a past edit and feed fifteen days around it. Deliberately omit one site
  // day in the second week, add an outlier on the change day and a phrase-level row.
  await raw('update seo_internal.edits set changed_on=$1 where page=$2', [day(10), other]);
  await service();
  const days = Array.from({ length: 15 }, (_, i) => i + 3).filter(i => i !== 7);
  await ingest([
    ...days.map(i => observation(day(i), '', 5, 150, 9)),
    observation(day(17), other, 1, 10, 20), observation(day(11), other, 2, 30, 10),
    observation(day(10), other, 50, 1000, 1), observation(day(9), other, 1, 15, 10),
    observation(day(3), other, 4, 35, 6), observation(day(3), other, 3, 10, 3, 'related query')
  ]);
  await as(operator);
  const readEdit = async () => (await report()).tracked.find(r => r.page === other);
  const edit = await readEdit();
  assert.equal(edit.source, 'operator');
  assert.deepEqual(edit.windows.before, { start: day(17), end: day(11), days: 7, clicks: 3, impressions: 40, position: 12.5 });
  assert.deepEqual(edit.windows.after, { start: day(9), end: day(3), days: 6, clicks: null, impressions: null, position: null });
  await service();
  await ingest([observation(day(7), '', 3, 140, 7)]);
  await as(operator);
  assert.deepEqual((await readEdit()).windows.after, { start: day(9), end: day(3), days: 7, clicks: 5, impressions: 50, position: 7.2 });
});

test('a finished or skipped suggestion is remembered, can be put back, and stays out of the next review', async t => {
  const { member, operator, as, raw, db, service, ingest, log, claim, finish, report, close } = await briefDb(t);
  const date = day(4), next = day(3), jordan = 'michael jordan autographed picture value', glove = 'muhammad ali signed gloves worth';
  const rows = d => [observation(d, '', 1, 200, 9), observation(d, ali, 0, 74, 10.9), observation(d, mantle, 0, 59, 11), observation(d, ali, 0, 10, 14, glove), observation(d, mantle, 0, 6, 17, jordan)];
  await service(); await ingest(rows(date)); await log('ok', 5); await claim();
  await finish(date, { model: 'test-model', actions: [{ page: ali, title: 'Gloves' }], articles: [{ query: jordan, title: 'Photos' }], evidence: [] });
  for (const [user, role] of [[null, 'anon'], [member, 'authenticated']]) { await as(user, role); await assert.rejects(() => close(date, 'article', jordan, 'done'), /permission denied|Not authorized/); }
  await as(operator);
  await assert.rejects(() => db.query('select * from seo_internal.closed'), /permission denied/);
  for (const bad of [['article', 'never suggested', 'done'], ['page', mantle, 'skipped'], ['other', ali, 'done']]) await assert.rejects(() => close(date, ...bad), /Unknown recommendation/);
  await assert.rejects(() => close(date, 'article', jordan, 'maybe'), /check/);
  await close(date, 'article', jordan, 'done'); await close(date, 'article', jordan, 'skipped'); await close(date, 'page', ali, 'skipped');
  const seen = await report();
  assert.deepEqual(seen.closed.map(c => [c.kind, c.target, c.status]).sort(), [['article', jordan, 'skipped'], ['page', ali, 'skipped']]);
  assert.ok(seen.first_seen[ali] && seen.first_seen[jordan], 'the screen can tell when each one first appeared');
  await raw('update seo_internal.briefs set run_day=run_day-1'); await service(); await ingest(rows(next)); await log('ok', 5);
  const input = await claim();
  assert.deepEqual(input.pages.map(p => p.page), [mantle], 'the skipped page is left out');
  assert.ok(!JSON.stringify(input).includes(jordan), 'the closed search is left out');
  await as(operator); await close(date, 'article', jordan, null);
  assert.deepEqual((await report()).closed.map(c => c.target), [ali], 'putting one back reopens it');
});

test('only the operator can refresh, repeated taps do not pile up, and a refresh never buys a second review for the same numbers', async t => {
  const { member, operator, as, raw, service, ingest, log, claim, finish, refresh } = await briefDb(t);
  const calls = async () => (await raw('select url from net._http_calls where url like \'%/seo-%\' order by id')).rows.map(r => r.url.split('/').pop());
  for (const [user, role] of [[null, 'anon'], [member, 'authenticated']]) { await as(user, role); await assert.rejects(() => refresh('sync'), /permission denied|Not authorized/); }
  await as(operator);
  await assert.rejects(() => refresh('publish'), /Unknown step/);
  assert.equal((await refresh('review')).state, 'no_data');
  assert.equal((await refresh('sync')).state, 'started'); assert.equal((await refresh('sync')).state, 'started');
  assert.deepEqual(await calls(), ['seo-search-console-sync'], 'two taps start one import');
  const date = day(3), next = day(2);
  await service(); await ingest([observation(date, '', 1, 50, 9), observation(date, ali, 0, 30, 9)]); await log('ok', 2);
  await as(operator);
  assert.equal((await refresh('sync')).state, 'recent', 'a fresh import is not repeated');
  assert.deepEqual([(await refresh('review')).state, (await refresh('review')).state], ['started', 'started']);
  assert.deepEqual(await calls(), ['seo-search-console-sync', 'seo-daily-brief']);
  await service(); await claim(); await finish(date, null, 'SEO_TIMEOUT');
  await raw("update seo_internal.refreshes set requested_at=now()-interval '5 minutes'"); await as(operator);
  assert.equal((await refresh('review')).state, 'started', 'a failed review can be tried again');
  await service(); assert.equal((await claim()).newest_day, date);
  await finish(date, { model: 'test-model', actions: [], articles: [], evidence: [] });
  await raw("update seo_internal.refreshes set requested_at=now()-interval '5 minutes'"); await as(operator);
  assert.equal((await refresh('review')).state, 'current');
  await service(); await ingest([observation(next, '', 1, 50, 9)]); await as(operator);
  assert.equal((await refresh('review')).state, 'tomorrow', 'one review per day');
  assert.equal((await calls()).length, 3);
});

// ---- the sync function ----
async function serviceAccount() {
  const keys = await crypto.subtle.generateKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'}, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', keys.privateKey)).toString('base64');
  return JSON.stringify({client_email: 'seo@project.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\n' + der.match(/.{1,64}/g).join('\n') + '\n-----END PRIVATE KEY-----\n'});
}
function harness({secret, google, login}) {
  const calls = {rpc: [], fetch: []};
  const createClient = () => ({rpc: async (name, args) => { calls.rpc.push([name, args]); return {data: name === 'seo_ingest_search_rows' ? args.p_rows.length : null, error: null}; }});
  const fetchFn = async (url, options) => {
    calls.fetch.push([String(url), options]);
    if (String(url).startsWith('https://oauth2.googleapis.com/token')) return {ok: true, json: async () => ({access_token: 'tok'})};
    return google(url, options);
  };
  const env = name => ({SUPABASE_URL: 'https://x.test', SUPABASE_SERVICE_ROLE_KEY: 'k', GOOGLE_SC_SERVICE_ACCOUNT_JSON: secret, ...(login ? {GOOGLE_SC_CLIENT_ID: 'cid', GOOGLE_SC_CLIENT_SECRET: 'csecret', GOOGLE_SC_REFRESH_TOKEN: 'rtoken'} : {})}[name]);
  return {calls, handler: createHandler({createClient, env, fetchFn, now: () => new Date('2026-10-17T08:15:00Z')})};
}
const post = (handler, body) => handler(new Request('https://x.test', {method: 'POST', ...(body ? {body: JSON.stringify(body), headers: {'Content-Type': 'application/json'}} : {})}));

test('the sync does nothing but say so until the Google service account is set up', async () => {
  const {calls, handler} = harness({secret: undefined, google: () => { throw new Error('must not call Google'); }});
  const response = await post(handler);
  assert.deepEqual(await response.json(), {configured: false});
  assert.deepEqual(calls.rpc.map(c => [c[0], c[1].p_status]), [['seo_log_sync', 'not_configured']]);
  assert.equal(calls.fetch.length, 0);
});

test('the sync signs in to Google, asks for the last days of search data, and saves each row', async () => {
  const {calls, handler} = harness({secret: await serviceAccount(), google: async () => ({ok: true, json: async () => ({rows: [
    {keys: ['2026-10-14', 'https://credabilia.com/item/a', 'sidney crosby photo'], clicks: 1, impressions: 9, position: 4.2},
    {keys: ['2026-10-14', 'https://credabilia.com/', 'credabilia'], clicks: 2, impressions: 5, position: 1}]})})});
  const response = await post(handler);
  assert.deepEqual(await response.json(), {configured: true, rows: 6}, 'two rows by phrase, the same two by page, and the same two by day for the whole site');
  const token = calls.fetch[0]; assert.match(token[1].body.get('assertion'), /^[\w-]+\.[\w-]+\.[\w-]+$/, 'a signed three-part token');
  const query = calls.fetch[1]; assert.match(query[0], /sites\/sc-domain%3Acredabilia\.com\/searchAnalytics\/query/);
  assert.equal(query[1].headers.Authorization, 'Bearer tok');
  const sent = JSON.parse(query[1].body); assert.deepEqual(sent.dimensions, ['date', 'page', 'query']);
  assert.equal(sent.startDate, '2026-10-11'); assert.equal(sent.endDate, '2026-10-15', 'ends two days back, when Google has settled');
  const ingest = calls.rpc.find(c => c[0] === 'seo_ingest_search_rows')[1].p_rows;
  assert.deepEqual(ingest[0], {day: '2026-10-14', page: 'https://credabilia.com/item/a', query: 'sidney crosby photo', clicks: 1, impressions: 9, position: 4.2});
  assert.deepEqual(calls.rpc.at(-1), ['seo_log_sync', {p_status: 'ok', p_rows: 6, p_note: '2026-10-11 to 2026-10-15'}]);
  const pageRead = JSON.parse(calls.fetch[2][1].body); assert.deepEqual(pageRead.dimensions, ['date', 'page'], 'a second read by page alone, which Google never hides');
  const saved = calls.rpc.filter(c => c[0] === 'seo_ingest_search_rows').flatMap(c => c[1].p_rows);
  assert.ok(saved.some(r => r.query === '' && r.page === 'https://credabilia.com/'), 'page-level rows are saved with an empty phrase');
  assert.deepEqual(JSON.parse(calls.fetch[3][1].body).dimensions, ['date']); assert.ok(saved.some(r => r.query === '' && r.page === ''), 'site-wide rows have an empty page and phrase');
});

test('a Google error is logged as failed and never reported as success', async () => {
  const {calls, handler} = harness({secret: await serviceAccount(), google: async () => ({ok: false, status: 403, json: async () => ({error: {message: 'User does not have sufficient permission for site'}})})});
  const response = await post(handler);
  assert.equal(response.status, 502);
  const log = calls.rpc.at(-1); assert.equal(log[1].p_status, 'failed'); assert.match(log[1].p_note, /sufficient permission/);
});

test('the sync schedule is its own migration and the function never calls Google with anything but read access', async () => {
  const schedule = await readFile(new URL('../supabase/migrations/202610170153_seo_sync_schedule.sql', import.meta.url), 'utf8');
  assert.match(schedule, /cron\.schedule\('seo-search-console-sync', '15 8 \* \* \*'/);
  const source = await readFile(new URL('../supabase/functions/seo-search-console-sync/handler.js', import.meta.url), 'utf8');
  assert.ok(source.includes('webmasters.readonly') && !source.includes("scope: 'https://www.googleapis.com/auth/webmasters'"), 'read-only scope');
});

test('the admin dashboard has an SEO tab that reads the weekly report', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'), service = await readFile(new URL('../src/service.js', import.meta.url), 'utf8');
  assert.ok(app.includes("onClick={() => setTab('seo')}>SEO</button>") && app.includes("{tab === 'seo' && <AdminSeo/>}"));
  assert.ok(app.includes('service.adminSeoReport()') && service.includes("client.rpc('admin_seo_report')"));
  assert.ok(app.includes('Google access is not connected yet'), 'it says plainly when the data source is not connected');
});

test('the sync can sign in with your own Google login (a saved refresh token) instead of a service account key', async () => {
  const {calls, handler} = harness({secret: undefined, login: true, google: async () => ({ok: true, json: async () => ({rows: [{keys: ['2026-10-14', 'https://credabilia.com/', 'credabilia'], clicks: 2, impressions: 5, position: 1}]})})});
  const response = await post(handler);
  assert.deepEqual(await response.json(), {configured: true, rows: 3});
  const token = calls.fetch[0][1].body;
  assert.equal(token.get('grant_type'), 'refresh_token'); assert.equal(token.get('client_id'), 'cid'); assert.equal(token.get('refresh_token'), 'rtoken');
  assert.equal(calls.fetch[1][1].headers.Authorization, 'Bearer tok');
  assert.equal(calls.rpc.at(-1)[1].p_status, 'ok');
});

test('a login that is only half saved is treated as not set up, never as an error', async () => {
  const calls = [];
  const handler = createHandler({createClient: () => ({rpc: async (n, a) => { calls.push([n, a]); return {data: null, error: null}; }}), env: name => ({GOOGLE_SC_CLIENT_ID: 'cid'}[name]), fetchFn: () => { throw new Error('must not call Google'); }});
  assert.deepEqual(await (await post(handler)).json(), {configured: false});
  assert.equal(calls[0][1].p_status, 'not_configured');
});

test('a one-off catch-up can read a longer stretch of history, within a limit', async () => {
  const startDate = async body => { const {calls, handler} = harness({secret: undefined, login: true, google: async () => ({ok: true, json: async () => ({rows: []})})}); await post(handler, body); return JSON.parse(calls.fetch[1][1].body).startDate; };
  assert.equal(await startDate(), '2026-10-11', 'the daily run reads the last few days');
  assert.equal(await startDate({days: 60}), '2026-08-18');
  assert.equal(await startDate({days: 100000}), '2026-06-19', 'capped at 120 days');
  assert.equal(await startDate({days: 'abc'}), '2026-10-11', 'nonsense falls back to the daily window');
});

test('the SEO autopilot changes guides within stored limits, judges them later, and every change can be put back', async t => {
  const { member, operator, as, raw, db, service, ingest, log, claim, finish } = await briefDb(t);
  const value = async (expression, params = []) => (await db.query('select ' + expression + ' as value', params)).rows[0].value;
  const work = () => value('public.seo_autopilot_claim()'), save = run => value('public.seo_autopilot_finish($1)', [JSON.stringify(run)]);
  const view = () => value('public.admin_seo_autopilot()'), flip = on => value('public.admin_seo_autopilot_switch($1)', [on]), undo = change => value('public.admin_seo_autopilot_undo($1)', [change]);
  const wording = 'select page,title,description,focus from public.seo_page_overrides order by page';
  const shown = async () => Object.fromEntries((await raw(wording)).rows.map(r => [r.page, r]));
  const busy = async page => (await raw('select seo_internal.autopilot_busy($1,current_date) as value', [page])).rows[0].value;
  const site = 'https://credabilia.com', guide = slug => '/autograph/' + slug;
  const [aliG, mantleG, ruth, kobe, ted] = ['muhammad-ali', 'mickey-mantle', 'babe-ruth', 'kobe-bryant', 'ted-williams'].map(guide);
  const words = 'What these autographs sell for, why, and how to check one before buying or selling.';
  const suggestion = (page, title) => ({ page: site + page, title, description: words, query: '', content: '' });
  const date = day(3), next = day(2);

  for (const [user, role] of [[null, 'anon'], [member, 'authenticated'], [operator, 'authenticated']]) {
    await as(user, role);
    for (const call of [work, () => save({}), () => value('public.seo_autopilot_styles()')]) await assert.rejects(call, /permission denied/);
    for (const table of ['autopilot', 'autopilot_changes', 'autopilot_log', 'autopilot_runs']) await assert.rejects(() => db.query('select * from seo_internal.' + table), /permission denied/);
    // Anyone may read the stored wording, as they can read the page. Nobody outside the database's own functions can write it.
    assert.deepEqual((await db.query(wording)).rows, []);
    await assert.rejects(() => db.query("insert into public.seo_page_overrides(page,title,change_id) values('/autograph/babe-ruth','Babe Ruth Autograph Value Guide',1)"), /permission denied/);
    if (user !== operator) for (const call of [view, () => flip(false), () => undo(1)]) await assert.rejects(call, /permission denied|Not authorized/);
  }
  assert.deepEqual(await view(), { enabled: true, changes: [], log: [], trends: [], news: null });

  await service();
  const rows = [observation(day(10), '', 1, 41, 17), observation(date, '', 5, 380, 14.3)];
  for (const page of [aliG, mantleG, ruth, kobe, ted]) rows.push(observation(date, site + page, 0, 60, 11));
  await log('ok', await ingest(rows));
  assert.deepEqual(await work(), { enabled: true, data_day: date, due: [], actions: [], skipped: [], trends: [] }, 'nothing to do before the review is ready');
  const input = await claim();
  assert.deepEqual(input.title_styles, {});
  await finish(date, { model: 'm', articles: [], evidence: input.pages, actions: [
    suggestion(aliG, 'Muhammad Ali Autograph Value Guide'), suggestion(mantleG, 'Mickey Mantle Autograph Value Guide'), suggestion(ruth, 'Babe Ruth Autograph Value Guide'),
    suggestion(kobe, 'Kobe Bryant Autograph Value Guide'), suggestion(ted, 'Ted Williams Autograph Value Guide'), suggestion('/sell', 'Sell Your Collectibles') ] });
  const first = await work();
  assert.deepEqual(first.actions.map(a => a.page), [aliG, mantleG, ruth, kobe, ted]);
  assert.deepEqual(first.skipped, [{ page: site + '/sell', reason: 'only autograph guides are changed automatically' }]);

  // The run may send anything. Only suggested guides, wording within the stored limits, and three a day get through.
  const change = (page, title, more = {}) => ({ page, title, description: '', focus: '', style: 'plain', note: '', ...more });
  const done = await save({ data_day: date, verdicts: [{ id: 1, status: 'kept', verdict: { why: 'too early' } }], held: first.skipped, changes: [
    change(aliG, 'Muhammad Ali Autograph Value Guide', { description: words, focus: 'glove', style: 'item' }), change(guide('pele'), 'Pele Autograph Value Guide'),
    change(mantleG, 'Mickey Mantle Autographs From $500'), change(ruth, 'Babe Ruth Autograph Value Guide'), change(kobe, 'How Much Is a Kobe Bryant Autograph Worth', { style: 'question' }),
    change(ted, 'Ted Williams Autograph Value Guide') ] });
  assert.deepEqual(done, { pages: [aliG, ruth, kobe] });
  await as(null, 'anon');
  assert.equal((await db.query(wording)).rows.length, 3, 'the public site can read the stored wording');
  assert.deepEqual(await shown(), {
    [ruth]: { page: ruth, title: 'Babe Ruth Autograph Value Guide', description: null, focus: null },
    [kobe]: { page: kobe, title: 'How Much Is a Kobe Bryant Autograph Worth', description: null, focus: null },
    [aliG]: { page: aliG, title: 'Muhammad Ali Autograph Value Guide', description: words, focus: 'glove' } });
  await as(operator);
  let screen = await view();
  assert.deepEqual(screen.changes.map(c => [c.page, c.status, c.shown]), [[kobe, 'live', true], [ruth, 'live', true], [aliG, 'live', true]]);
  assert.deepEqual(screen.log.filter(l => l.kind === 'held').map(l => [l.page, l.detail]).sort(), [
    [ted, 'three guides were already changed today'], [mantleG, 'the wording broke a stored limit'], [site + '/sell', 'only autograph guides are changed automatically']].sort());
  assert.equal(await busy(aliG), 'its last change is still being measured');
  await service();
  assert.deepEqual((await work()).actions, [], 'one run per day of Google data');
  assert.deepEqual(await save({ data_day: date, changes: [change(ted, 'Ted Williams Autograph Value Guide')] }), { pages: [] });
  assert.equal((await raw("select count(*)::int n from seo_internal.edits where source='autopilot'")).rows[0].n, 3);

  // Sixteen days of results later, each change is read beside the guides nobody changed.
  await raw('update seo_internal.autopilot_changes set applied_on=applied_on-19');
  await raw('update seo_internal.edits set changed_on=changed_on-19');
  await service();
  const later = await work();
  assert.deepEqual(later.due.map(d => d.page), [aliG, ruth, kobe]);
  assert.deepEqual(Object.keys(later.due[0]).sort(), ['guide', 'id', 'look', 'others', 'page']);
  assert.equal(later.due[0].look, 16);
  assert.deepEqual(later.due[0].guide.after, { clicks: 0, impressions: 60, position: 11 });
  assert.equal(later.due[0].others.after.impressions, 0, 'a guide Google did not show before the change is no comparison: new guides would look like growth');
  await raw(`insert into public.seo_search_daily(day,page,query,clicks,impressions,avg_position) select applied_on-5,p,'',0,10,12 from seo_internal.autopilot_changes c,unnest(array[$1,$2]) p where c.id=$3`, [site + mantleG, site + ted, later.due[0].id]);
  await service();
  assert.equal((await work()).due[0].others.after.impressions, 120, 'only the two guides nobody changed are the comparison');
  // Between looks nothing is read.
  await raw('update seo_internal.autopilot_changes set applied_on=applied_on-6');
  await service();
  assert.deepEqual((await work()).due, []);
  await raw('update seo_internal.autopilot_changes set applied_on=applied_on+6');
  // A guide with too few searches is read again at 30 and 44 days.
  for (const [age, look] of [[33, 30], [60, 44]]) {
    await raw('update seo_internal.autopilot_changes set applied_on=applied_on-$1::int', [age - 19]);
    await service();
    assert.equal((await work()).due[0].look, look);
    await raw('update seo_internal.autopilot_changes set applied_on=applied_on+$1::int', [age - 19]);
  }
  await service();
  const [aliChange, ruthChange, kobeChange] = later.due.map(d => d.id);
  assert.deepEqual(await save({ verdicts: [{ id: aliChange, status: 'reverted', verdict: { why: 'fewer clicks' } }, { id: ruthChange, status: 'flat', verdict: { why: 'no difference' } },
    { id: kobeChange, status: 'kept', verdict: { why: 'more clicks' } }, { id: kobeChange, status: 'reverted', verdict: {} }, { id: 999, status: 'deleted' }] }), { pages: [aliG] });
  assert.deepEqual(Object.keys(await shown()), [ruth, kobe], 'the change that did worse is gone; the guide shows its own wording again');
  assert.equal(await busy(aliG), 'a change was put back recently');
  assert.equal(await busy(kobe), 'its last change worked, so it is left alone');
  assert.equal(await busy(ruth), null, 'a change that made no difference may be followed by another angle');
  assert.deepEqual(await value('public.seo_autopilot_styles()'), { plain: { kept: 0, flat: 1, reverted: 0 }, item: { kept: 0, flat: 0, reverted: 1 }, question: { kept: 1, flat: 0, reverted: 0 } });

  // The next review is not offered guides that are resting or kept, and a second change remembers what it replaced.
  await ingest([observation(next, '', 2, 300, 12), ...[aliG, mantleG, ruth, kobe, ted].map(page => observation(next, site + page, 0, 50, 10))]);
  await raw('update seo_internal.briefs set run_day=run_day-1');
  await service();
  const second = await claim();
  assert.deepEqual(second.pages.map(p => p.page).sort(), [site + ruth, site + mantleG, site + ted].sort());
  assert.deepEqual(second.title_styles.question, { kept: 1, flat: 0, reverted: 0 });
  await finish(next, { model: 'm', articles: [], evidence: second.pages, actions: [suggestion(ruth, 'What Is a Babe Ruth Autograph Worth')] });
  assert.deepEqual(await save({ data_day: next, changes: [change(ruth, 'Babe Ruth Autograph Value Guide')] }), { pages: [] }, 'the same wording again is not a change');
  await raw('delete from seo_internal.autopilot_runs where data_day=$1', [next]);
  await service();
  assert.deepEqual(await save({ data_day: next, changes: [change(ruth, 'What Is a Babe Ruth Autograph Worth', { style: 'question' })] }), { pages: [ruth] });
  assert.equal((await shown())[ruth].title, 'What Is a Babe Ruth Autograph Worth');

  await as(member);
  await assert.rejects(() => undo(kobeChange), /Not authorized/);
  await as(operator);
  await assert.rejects(() => undo(ruthChange), /no longer showing/, 'only the change a guide shows now can be undone');
  const newest = (await view()).changes[0];
  assert.deepEqual([newest.page, newest.status, newest.before.title], [ruth, 'live', 'Babe Ruth Autograph Value Guide']);
  await undo(newest.id);
  assert.equal((await shown())[ruth].title, 'Babe Ruth Autograph Value Guide', 'undo puts back exactly what was there before');
  await undo(kobeChange);
  assert.deepEqual(Object.keys(await shown()), [ruth]);
  await assert.rejects(() => undo(kobeChange), /no longer showing/);

  // Off means off: nothing is claimed and nothing is saved.
  assert.equal(await flip(false), false);
  await service();
  assert.deepEqual(await work(), { enabled: false });
  await raw('delete from seo_internal.autopilot_runs');
  await service();
  assert.deepEqual(await save({ data_day: next, changes: [change(ted, 'Ted Williams Autograph Value Guide')] }), { pages: [] });
  assert.deepEqual(Object.keys(await shown()), [ruth]);
  await as(operator);
  screen = await view();
  assert.equal(screen.enabled, false);
  assert.deepEqual(screen.log.slice(0, 3).map(l => l.kind), ['off', 'undone', 'undone']);
  assert.equal((await raw("select schedule from cron.job where jobname='seo-autopilot'")).rows[0].schedule, '55 8,14 * * *');
});

test('trends decide what gets attention first, and a rising search can only choose a guide\'s opening question', async t => {
  const { member, operator, as, raw, db, service, ingest, log, claim, finish } = await briefDb(t);
  const value = async (expression, params = []) => (await db.query('select ' + expression + ' as value', params)).rows[0].value;
  const note = (name, why = null) => value('public.seo_add_trend($1,$2)', [name, why]);
  const scan = () => value('public.seo_trends_claim()'), found = run => value('public.seo_trends_finish($1)', [JSON.stringify(run)]);
  const work = () => value('public.seo_autopilot_claim()'), save = run => value('public.seo_autopilot_finish($1)', [JSON.stringify(run)]);
  const queue = async name => (await raw('select status,trend_on::text,trend_note from public.signer_queue where name=$1', [name])).rows[0];
  const site = 'https://credabilia.com', today = day(0), date = day(3);
  const [aliG, mantleG, ruth, ted] = ['muhammad-ali', 'mickey-mantle', 'babe-ruth', 'ted-williams'].map(slug => '/autograph/' + slug);
  const gloves = 'muhammad ali signed gloves worth', card = 'how much is a signed mickey mantle baseball card worth';
  await raw(`insert into public.signer_queue(name,category,interest_rank,status,slug) values
    ('Mickey Mantle','Baseball',1,'live','mickey-mantle'),('Muhammad Ali','Boxing',2,'live','muhammad-ali'),
    ('Shaquille O''Neal','Basketball',20,'queued',null),('Pelé','Soccer',30,'queued',null),('Kurt Cobain','Music',40,'skipped',null),
    ('Stan Musial','Baseball',50,'queued',null),('Yogi Berra','Baseball',60,'queued',null),('Prince','Music',70,'queued',null)`);

  for (const [user, role] of [[null, 'anon'], [member, 'authenticated'], [operator, 'authenticated']]) {
    await as(user, role);
    for (const call of [() => note('Pelé'), scan, () => found({})]) await assert.rejects(call, /permission denied/);
    for (const table of ['trends', 'trend_runs', 'autopilot_passed']) await assert.rejects(() => db.query('select * from seo_internal.' + table), /permission denied/);
  }

  // Claude notes what it saw. The name is matched however it is spelled, and only its place in line changes.
  await service();
  assert.equal(await note('shaquille oneal', 'Elected to a hall of fame'), 'queue');
  assert.deepEqual(await queue("Shaquille O'Neal"), { status: 'queued', trend_on: today, trend_note: 'Elected to a hall of fame' });
  assert.equal(await note('PELE'), 'queue');
  assert.equal(await note('Pelé', 'again'), 'duplicate');
  assert.equal(await note('Mickey Mantle', 'A signed card set a record'), 'guide');
  assert.equal(await note('Kurt Cobain'), 'skipped');
  assert.equal(await note('Somebody New'), 'unlisted');
  for (const bad of ['<b>Stan Lee</b>', 'x', '', null, 'someone@example.test']) assert.equal(await note(bad), 'invalid');
  assert.deepEqual(await queue('Kurt Cobain'), { status: 'skipped', trend_on: null, trend_note: null });
  assert.equal((await raw('select count(*)::int n from public.seo_page_overrides')).rows[0].n, 0, 'a trend writes nothing on a page');

  // Astra's news search: one run a day, told which names we already have, at most eight names kept.
  const first = await scan();
  assert.deepEqual([first.enabled, first.day], [true, today]);
  assert.deepEqual([...first.known].sort(), ['Kurt Cobain', 'Mickey Mantle', 'Pelé', "Shaquille O'Neal", 'Somebody New'].sort());
  assert.deepEqual(await scan(), { enabled: true, done: true });
  assert.deepEqual(await found({ issue: null, trends: [{ name: 'Stan Musial', reason: 'An anniversary' }, { name: 'Mickey Mantle', reason: 'Seen in the news' }, { name: 42 }, { name: '<i>x</i>' },
    ...Array.from({ length: 10 }, (_, i) => ({ name: 'Extra Person ' + 'abcdefghij'[i] }))] }), { saved: 6 });
  assert.equal((await queue('Stan Musial')).trend_note, 'An anniversary');
  assert.deepEqual(await found({ trends: [{ name: 'Yogi Berra' }] }), { saved: 0 }, 'a finished run cannot be added to');
  assert.equal((await queue('Yogi Berra')).trend_on, null);

  // Our own Google data. A waiting name people already find us for moves up; a short name inside another phrase does not.
  const rows = [observation(day(10), '', 1, 41, 17), observation(date, '', 5, 380, 14.3)];
  for (const [page, shown] of [[aliG, 90], [mantleG, 40], [ruth, 60], [ted, 50]]) rows.push(observation(date, site + page, 0, shown, 11));
  rows.push(observation(date, site + aliG, 0, 22, 9, gloves), observation(date, site + mantleG, 0, 9, 8, card), observation(date, site + mantleG, 0, 30, 8, 'mickey mantle autograph'),
    observation(date, site + ruth, 0, 5, 8, 'babe ruth signed baseball'), observation(date, site + '/autograph', 0, 6, 12, 'yogi berra signed baseball value'),
    observation(date, site + '/autograph', 0, 40, 12, 'prince fielder autograph'));
  await log('ok', await ingest(rows));
  for (const name of ['Ted Williams', 'Babe Ruth']) await raw(`insert into public.signer_queue(name,category,status,slug) values($1,'Baseball','live',$2)`, [name, name.toLowerCase().replace(' ', '-')]);
  await service();
  assert.equal(await note('Ted Williams'), 'guide'); assert.equal(await note('Babe Ruth'), 'guide');
  const input = await claim();
  assert.deepEqual(input.pages.map(p => p.page), [ruth, ted, aliG, mantleG].map(p => site + p), 'two guides in the news come first; a third waits its turn behind busier pages');
  assert.ok(!('news' in input.pages[0]) && !('place' in input.pages[0]));
  await finish(date, { model: 'm', articles: [], evidence: input.pages, actions: [{ page: site + ruth, title: 'Babe Ruth Autograph Value Guide', description: '', query: '', content: '' }] });
  const offer = await work();
  assert.equal((await queue('Yogi Berra')).trend_on, today);
  assert.equal((await queue('Prince')).trend_on, null);
  // At the size of the real list and a busy fortnight the scan stays quick: the database stops a request at 8 seconds.
  await raw(`insert into public.signer_queue(name,category,interest_rank,status) select 'Person'||chr(97+i%26)||' Number'||chr(97+(i/26)%26)||chr(97+i/676),'Test',5000+i,'queued' from generate_series(0,1399) i`);
  await raw(`insert into public.seo_search_daily(day,page,query,clicks,impressions,avg_position) select (select max(day) from public.seo_search_daily where page='' and query=''),$1,'how much is a signed item number '||i||' worth today',0,1,9 from generate_series(1,3000) i`, [site + '/autograph']);
  const started = Date.now();
  await raw(`select seo_internal.trends_scan((select max(day) from public.seo_search_daily where page='' and query=''))`);
  assert.ok(Date.now() - started < 4000, 'the scan took ' + (Date.now() - started) + ' ms');
  await raw(`delete from public.signer_queue where category='Test'`); await raw(`delete from public.seo_search_daily where query like 'how much is a signed item number %'`);
  assert.deepEqual(offer.actions.map(a => a.page), [ruth]);
  // Searches naming a kind of item, the most searched first. "mickey mantle autograph" names none; Babe Ruth's is too rare and already has a suggestion.
  assert.deepEqual(offer.trends, [{ page: aliG, query: gloves }, { page: mantleG, query: card }]);

  const done = await save({ data_day: date, passed: [{ page: aliG, query: gloves }, { page: '/admin', query: 'x' }, { page: aliG }], changes: [
    { page: mantleG, title: 'Mickey Mantle Autograph Value Guide', description: 'Any wording sent with a rising search is dropped, whatever it says, however long.', focus: 'card', style: 'plain', note: 'rising search: ' + card },
    { page: ted, title: '', description: '', focus: 'bat', style: 'plain', note: 'rising search: made up' }] });
  assert.deepEqual(done, { pages: [mantleG] });
  assert.deepEqual((await raw('select page,title,description,focus from public.seo_page_overrides')).rows, [{ page: mantleG, title: null, description: null, focus: 'card' }]);
  assert.deepEqual((await raw('select page,query from seo_internal.autopilot_passed')).rows, [{ page: aliG, query: gloves }]);
  await raw('delete from seo_internal.autopilot_runs');
  await service();
  assert.deepEqual((await work()).trends, [], 'a guide being measured and a search the rules turned down are not offered again');
  assert.deepEqual(await value('public.seo_autopilot_styles()'), {});

  await as(operator);
  const screen = await value('public.admin_seo_autopilot()');
  assert.deepEqual(screen.changes.map(c => [c.page, c.after.focus, c.note]), [[mantleG, 'card', 'rising search: ' + card]]);
  assert.deepEqual(screen.log.filter(l => l.kind === 'held'), [], 'a rising search that changes nothing is not reported as held back');
  assert.deepEqual(screen.news, { day: today, found: 6, issue: null });
  const byName = Object.fromEntries(screen.trends.map(x => [x.name, [x.source, x.place, x.page]]));
  assert.deepEqual(byName['Mickey Mantle'], ['astra', 'guide', mantleG]);
  assert.deepEqual(byName["Shaquille O'Neal"], ['claude', 'queue', null]);
  assert.deepEqual(byName['Yogi Berra'], ['search', 'queue', null]);
  assert.deepEqual(byName['Kurt Cobain'], ['claude', 'skipped', null]);
  assert.deepEqual(byName['Somebody New'], ['claude', 'unlisted', null]);
  assert.equal(screen.trends.length, new Set(screen.trends.map(x => x.name)).size, 'each name is listed once');
  assert.equal((await raw("select schedule from cron.job where jobname='seo-trends'")).rows[0].schedule, '25 8 * * *');
});
