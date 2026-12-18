import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {createHandler} from '../supabase/functions/check-profile-content/handler.js';

const MEMBER = '11111111-1111-4111-8111-1111111111aa', OPERATOR = '33333333-3333-4333-8333-3333333333cc';
const PHOTO = MEMBER + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';

async function setup() {
  const db = new PGlite({extensions: {vector}});
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create schema extensions;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema public,auth,storage to anon,authenticated,service_role;grant select,insert,delete,update on storage.objects to anon,authenticated;
    create schema vault;
    create table vault.secrets(id uuid primary key default gen_random_uuid(),name text unique,secret text,description text,created_at timestamptz not null default now());
    create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
    create function vault.create_secret(p_secret text,p_name text,p_description text default null) returns uuid language plpgsql as $$
      declare new_id uuid; begin insert into vault.secrets(name,secret,description) values(p_name,p_secret,p_description) returning id into new_id; return new_id; end;$$;
    create function public.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$; create function extensions.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
    create schema net;
    create table net._http_calls(id serial primary key,url text,body jsonb,headers jsonb,called_at timestamptz default now());
    create function net.http_post(url text,body jsonb default null,headers jsonb default null,timeout_milliseconds integer default null) returns bigint
      language plpgsql as $$ declare new_id bigint; begin insert into net._http_calls(url,body,headers) values(url,body,headers) returning id into new_id; return new_id; end; $$;`);
  const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !/kingdom|newsroom/.test(f)).sort();
  for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(text)) continue; await db.exec(text); }
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now())', [MEMBER, 'member@example.test', OPERATOR, 'op@example.test']);
  await db.query('insert into public.operators(user_id) values($1)', [OPERATOR]);
  const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); };
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  const checkCalls = async () => (await raw("select body->>'user_id' as id from net._http_calls where url like '%check-profile-content' order by id")).rows.map(r => r.id);
  return {db, as, raw, checkCalls};
}
const addPhoto = async (db, as, raw) => { await as(MEMBER); await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [PHOTO]); await db.query('select public.set_profile_avatar($1)', [PHOTO]); };

test('saving a bio or photo queues the server check; removing one, or an operator, does not', async () => {
  const {db, as, raw, checkCalls} = await setup();
  try {
    await as(MEMBER);
    await db.query("select public.update_profile_details('Blair','Loves vintage pennants')");
    assert.deepEqual(await checkCalls(), [MEMBER]);
    await db.query("select public.update_profile_details('Blair B.','Loves vintage pennants')"); // only the name changed
    assert.equal((await checkCalls()).length, 1, 'a name-only change does not ask again');
    await addPhoto(db, as, raw);
    assert.equal((await checkCalls()).length, 2);
    await as(MEMBER); await db.query('select public.clear_profile_avatar()'); await db.query("select public.update_profile_details('Blair B.','')");
    assert.equal((await checkCalls()).length, 2, 'taking something away is not checked');
    await as(OPERATOR); await db.query("select public.update_profile_details('Credabilia','Our own profile')");
    assert.equal((await checkCalls()).length, 2, 'the operator’s own profile is not checked');
  } finally { await db.close(); }
});

test('the checker is claimed once, and a flagged photo or bio is removed and the member told', async () => {
  const {db, as, raw} = await setup();
  try {
    await as(MEMBER); await db.query("select public.update_profile_details('Blair','A bio the check will flag')"); await addPhoto(db, as, raw);
    await as(MEMBER);
    await assert.rejects(db.query('select public.claim_profile_check($1)', [MEMBER]), /permission denied/);
    await assert.rejects(db.query('select public.finish_profile_check($1,now(),false,false)', [MEMBER]), /permission denied/);
    await as(null, 'service_role');
    const job = (await db.query('select public.claim_profile_check($1) as j', [MEMBER])).rows[0].j;
    assert.equal(job.bio, 'A bio the check will flag'); assert.equal(job.avatar_path, PHOTO);
    assert.equal((await db.query('select public.claim_profile_check($1) as j', [MEMBER])).rows[0].j, null, 'a second claim finds nothing waiting');
    // an answer for an older request is ignored
    assert.deepEqual((await db.query('select public.finish_profile_check($1,$2,false,false) as o', [MEMBER, '2020-01-01T00:00:00Z'])).rows[0].o, {stale: true});
    const out = (await db.query('select public.finish_profile_check($1,$2,false,false) as o', [MEMBER, job.requested_at])).rows[0].o;
    assert.deepEqual(out.removed.sort(), ['bio', 'photo']); assert.equal(out.removed_photo_path, PHOTO);
    const row = (await raw('select bio,avatar_path,moderation_note from public.profiles where id=$1', [MEMBER])).rows[0];
    assert.equal(row.bio, null); assert.equal(row.avatar_path, null); assert.match(row.moderation_note, /photo was removed.*bio was removed/);
    assert.equal((await raw("select count(*)::int as n from net._http_calls where body->>'user_id'=$1 and url like '%send%'", [MEMBER])).rows[0].n, 0);
    // the member's next save clears the note
    await as(MEMBER); await db.query("select public.update_profile_details('Blair','A fresh bio')");
    assert.equal((await raw('select moderation_note from public.profiles where id=$1', [MEMBER])).rows[0].moderation_note, null);
    // a clean answer removes nothing
    await as(null, 'service_role');
    const job2 = (await db.query('select public.claim_profile_check($1) as j', [MEMBER])).rows[0].j;
    assert.deepEqual((await db.query('select public.finish_profile_check($1,$2,true,true) as o', [MEMBER, job2.requested_at])).rows[0].o.removed, []);
    assert.equal((await raw('select bio from public.profiles where id=$1', [MEMBER])).rows[0].bio, 'A fresh bio');
  } finally { await db.close(); }
});

function fakeClient({job, photo = {size: 5, type: 'image/jpeg', arrayBuffer: async () => new Uint8Array([1, 2, 3, 4, 5]).buffer}, finishOutcome = {removed: []}} = {}) {
  const calls = {rpc: [], removed: []};
  return {calls, createClient: () => ({
    rpc: async (name, args) => { calls.rpc.push([name, args]); return name === 'claim_profile_check' ? {data: job, error: null} : {data: finishOutcome, error: null}; },
    storage: {from: bucket => ({download: async () => ({data: photo}), remove: async paths => { calls.removed.push([bucket, paths]); return {}; }})},
  })};
}
const post = (handler, body) => handler(new Request('https://x.test/', {method: 'POST', body: JSON.stringify(body)}));
const ENV = name => ({OPENAI_API_KEY: 'k', SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 's'}[name]);
const JOB = {requested_at: '2026-12-02T10:00:00Z', bio: 'hello there', avatar_path: PHOTO, display_name: 'Blair'};
const moderation = flaggedFor => async (url, init) => { const input = JSON.parse(init.body).input; const isImage = Array.isArray(input); return Response.json({results: [{flagged: isImage ? flaggedFor.includes('photo') : flaggedFor.includes('bio')}]}); };

test('the checker function judges the words and the photo separately and removes only what is flagged', async () => {
  for (const [flagged, expectBio, expectPhoto] of [[[], true, true], [['bio'], false, true], [['photo'], true, false], [['bio', 'photo'], false, false]]) {
    const {calls, createClient} = fakeClient({job: JOB, finishOutcome: {removed: [], removed_photo_path: expectPhoto ? null : PHOTO}});
    const handler = createHandler({createClient, env: ENV, fetcher: moderation(flagged)});
    const res = await post(handler, {user_id: '11111111-1111-4111-8111-1111111111aa'});
    assert.equal(res.status, 200);
    const finish = calls.rpc.find(([name]) => name === 'finish_profile_check')[1];
    assert.equal(finish.p_bio_ok, expectBio); assert.equal(finish.p_photo_ok, expectPhoto); assert.equal(finish.p_requested_at, JOB.requested_at);
    assert.deepEqual(calls.removed, expectPhoto ? [] : [['avatars', [PHOTO]]], 'a flagged photo is also deleted from storage');
  }
});

test('the checker function: bad requests, nothing waiting, an unreachable service and an unreadable photo', async () => {
  const ok = fakeClient({job: JOB});
  assert.equal((await createHandler({createClient: ok.createClient, env: ENV, fetcher: moderation([])})(new Request('https://x.test/'))).status, 405);
  assert.equal((await post(createHandler({createClient: ok.createClient, env: ENV, fetcher: moderation([])}), {user_id: 'nope'})).status, 400);
  assert.equal((await post(createHandler({createClient: ok.createClient, env: name => name === 'OPENAI_API_KEY' ? undefined : ENV(name), fetcher: moderation([])}), {user_id: '11111111-1111-4111-8111-1111111111aa'})).status, 503);
  const none = fakeClient({job: null});
  const skipped = await post(createHandler({createClient: none.createClient, env: ENV, fetcher: moderation([])}), {user_id: '11111111-1111-4111-8111-1111111111aa'});
  assert.deepEqual(await skipped.json(), {skipped: true});
  // moderation down: nothing is changed (finish is never called)
  const down = fakeClient({job: JOB});
  const res = await post(createHandler({createClient: down.createClient, env: ENV, fetcher: async () => new Response('no', {status: 500})}), {user_id: '11111111-1111-4111-8111-1111111111aa'});
  assert.equal(res.status, 503); assert.ok(!down.calls.rpc.some(([name]) => name === 'finish_profile_check'));
  // a "photo" that is not a picture is not passed
  const odd = fakeClient({job: {...JOB, bio: null}, photo: {size: 5, type: 'text/html', arrayBuffer: async () => new ArrayBuffer(5)}});
  await post(createHandler({createClient: odd.createClient, env: ENV, fetcher: moderation([])}), {user_id: '11111111-1111-4111-8111-1111111111aa'});
  assert.equal(odd.calls.rpc.find(([name]) => name === 'finish_profile_check')[1].p_photo_ok, false);
});
