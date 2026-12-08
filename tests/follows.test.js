import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {PLATFORM_STUBS, forPglite} from './support/platformStubs.js';

const A = '11111111-1111-4111-8111-1111111111aa', B = '22222222-2222-4222-8222-2222222222bb', C = '33333333-3333-4333-8333-3333333333cc';
const MIGRATIONS = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort();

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
    create function public.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
    create schema net;
    create table net._http_calls(id serial primary key,url text,body jsonb,headers jsonb,called_at timestamptz default now());
    create function net.http_post(url text,body jsonb default null,headers jsonb default null,timeout_milliseconds integer default null) returns bigint
      language plpgsql as $$ declare new_id bigint; begin insert into net._http_calls(url,body,headers) values(url,body,headers) returning id into new_id; return new_id; end; $$;`);
  await db.exec(PLATFORM_STUBS);
  for (const file of MIGRATIONS) await db.exec(forPglite(await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8')));
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now())', [A, 'a@example.test', B, 'b@example.test', C, 'c@example.test']);
  await db.query("update public.profiles set display_name=case id when $1::uuid then 'Avery Cards' when $2::uuid then 'Blake Bats' else 'Casey Coins' end, slug=case id when $1::uuid then 'avery' when $2::uuid then 'blake' else 'casey' end where id in ($1,$2,$3)", [A, B, C]);
  await db.query("insert into vault.secrets(name,secret) values('push_trigger_secret','test-secret') on conflict (name) do update set secret=excluded.secret");
  const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); };
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  const call = async (actor, sql, params) => { await as(actor); return (await db.query(sql, params)).rows[0]?.r; };
  const info = (actor, member) => call(actor, 'select public.get_follow_info($1) as r', [member]);
  const follow = (actor, member) => call(actor, 'select public.follow_member($1) as r', [member]);
  const alerts = actor => call(actor, 'select public.my_follow_alerts() as r');
  const list = async (seller, title, status = 'active') => (await raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,$2,'A fictional listing for testing only, with enough text to count as a description.','Sports',12500,$3) returning id, went_live_at", [seller, title, status])).rows[0];
  const pushes = async to => (await raw("select body from net._http_calls where url like '%/send-push' and body->>'user_id'=$1 order by id", [to])).rows.map(r => r.body);
  return {db, as, raw, call, info, follow, alerts, list, pushes};
}

test('following: anyone sees the counts; the follower sees they follow; "follows you" only when it goes both ways; unfollow undoes it', async () => {
  const {db, info, follow, call} = await setup();
  try {
    assert.deepEqual(await info(null, B), {followers: 0, following: 0, is_following: false, push: false, follows_you: false});
    const after = await follow(A, B);
    assert.deepEqual(after, {followers: 1, following: 0, is_following: true, push: false, follows_you: false});
    await follow(A, B); // following twice changes nothing
    assert.equal((await info(null, B)).followers, 1);
    assert.equal((await info(null, A)).following, 1);
    assert.equal((await info(B, A)).follows_you, true, 'B sees that A follows them');
    assert.equal((await info(C, A)).follows_you, false);
    await call(A, 'select public.unfollow_member($1) as r', [B]);
    assert.deepEqual(await info(A, B), {followers: 0, following: 0, is_following: false, push: false, follows_you: false});
  } finally { await db.close(); }
});

test('following is refused for yourself, signed-out visitors, banned members, and across a block; blocking ends following both ways', async () => {
  const {db, as, raw, info, follow} = await setup();
  try {
    await assert.rejects(follow(A, A), /cannot follow yourself/);
    await as(null, 'anon');
    await assert.rejects(db.query('select public.follow_member($1)', [B]), /permission denied/);
    await raw('update public.profiles set banned_at=now() where id=$1', [C]);
    await assert.rejects(follow(A, C), /cannot follow this member/);
    await follow(A, B); await follow(B, A);
    await raw('insert into public.blocks(blocker_id,blocked_id) values($1,$2)', [B, A]);
    assert.equal((await info(null, B)).followers, 0);
    assert.equal((await info(null, A)).followers, 0);
    await assert.rejects(follow(A, B), /cannot follow this member/);
  } finally { await db.close(); }
});

test('the follows table is not readable or writable by app users; only the functions touch it', async () => {
  const {db, as} = await setup();
  try {
    for (const role of ['anon', 'authenticated']) {
      await as(A, role);
      await assert.rejects(db.query('select * from public.follows'), /permission denied/);
      await assert.rejects(db.query('insert into public.follows(follower_id,followed_id) values($1,$2)', [A, B]), /permission denied/);
    }
  } finally { await db.close(); }
});

test('a listing is stamped when it first goes live: created live, or a draft published; not an older listing coming back from a checkout', async () => {
  const {db, raw, list} = await setup();
  try {
    assert.ok((await list(B, 'Live straight away')).went_live_at);
    const draft = await list(B, 'Draft first', 'draft');
    assert.equal(draft.went_live_at, null);
    await raw("update public.listings set status='active' where id=$1", [draft.id]);
    assert.ok((await raw('select went_live_at from public.listings where id=$1', [draft.id])).rows[0].went_live_at);
    const old = await list(B, 'Listed before follows existed');
    await raw("update public.listings set went_live_at=null, status='pending' where id=$1", [old.id]);
    await raw("update public.listings set status='active' where id=$1", [old.id]);
    assert.equal((await raw('select went_live_at from public.listings where id=$1', [old.id])).rows[0].went_live_at, null);
  } finally { await db.close(); }
});

test('the bell: one item per followed member, only for what they list after you follow; several new items fold into one; opening it clears it', async () => {
  const {db, raw, follow, alerts, list, call} = await setup();
  try {
    await list(B, 'Already up before the follow');
    await follow(A, B);
    assert.deepEqual(await alerts(A), []);
    const first = await list(B, '1985 Topps Pete Rose');
    let bell = await alerts(A);
    assert.equal(bell.length, 1);
    assert.deepEqual([bell[0].kind, bell[0].message, bell[0].listing_id, bell[0].title, bell[0].seller_slug, bell[0].count], ['new_listings', 'Blake Bats listed a new item', first.id, '1985 Topps Pete Rose', 'blake', 1]);
    const second = await list(B, 'Signed Wilkins photo');
    bell = await alerts(A);
    assert.equal(bell.length, 1);
    assert.deepEqual([bell[0].message, bell[0].listing_id, bell[0].count], ['Blake Bats listed 2 new items', second.id, 2]);
    assert.deepEqual(await alerts(C), [], 'someone who does not follow sees nothing');
    await call(A, 'select public.mark_follow_alerts_seen($1) as r', [B]);
    assert.deepEqual(await alerts(A), []);
    await list(B, 'Third one');
    assert.equal((await alerts(A))[0].count, 1, 'a later listing shows again');
    // gone when sold or taken down, after 7 days, or when the seller is banned
    await raw("update public.listings set status='archived' where seller_id=$1", [B]);
    assert.deepEqual(await alerts(A), []);
    await list(B, 'Old news');
    await raw("update public.listings set went_live_at=now()-interval '8 days' where title='Old news'");
    assert.deepEqual(await alerts(A), []);
    await list(B, 'Fresh again');
    await raw('update public.profiles set banned_at=now() where id=$1', [B]);
    assert.deepEqual(await alerts(A), []);
    await as_anon_rejects(db);
  } finally { await db.close(); }
});

async function as_anon_rejects(db) {
  await db.exec('reset role'); await db.exec('set role anon');
  await assert.rejects(db.query('select public.my_follow_alerts()'), /permission denied/);
}

test('the profile bell: only for someone you follow; it pushes their new listing, at most once an hour per member; never without the bell', async () => {
  const {db, raw, follow, list, call, pushes, info} = await setup();
  try {
    await assert.rejects(call(A, 'select public.set_follow_push($1,true) as r', [B]), /Follow this member first/);
    await follow(A, B); await follow(C, B);
    assert.equal((await call(A, 'select public.set_follow_push($1,true) as r', [B])).push, true);
    assert.equal((await info(A, B)).push, true);
    // push only goes to someone with a device or browser registered
    await raw("insert into public.push_devices(user_id,platform,token) values($1,'ios',$2),($3,'android',$4)", [A, 'a'.repeat(64), C, 'c'.repeat(64)]);
    const item = await list(B, 'Signed Ali glove');
    const sent = await pushes(A);
    assert.equal(sent.length, 1);
    assert.deepEqual([sent[0].title, sent[0].body, sent[0].url], ['Blake Bats listed a new item', 'Signed Ali glove', '/item/' + item.id]);
    assert.deepEqual(await pushes(C), [], 'C follows but did not ring the bell: bell only');
    await list(B, 'A second item the same hour');
    assert.equal((await pushes(A)).length, 1, 'bundled: one push an hour');
    await raw("update public.follows set last_pushed_at=now()-interval '2 hours' where follower_id=$1", [A]);
    await list(B, 'Next day item');
    assert.equal((await pushes(A)).length, 2);
    // a draft pushes when it is published, not when it is saved
    await raw("update public.follows set last_pushed_at=null where follower_id=$1", [A]);
    const draft = await list(B, 'Saved as a draft', 'draft');
    assert.equal((await pushes(A)).length, 2);
    await raw("update public.listings set status='active' where id=$1", [draft.id]);
    assert.equal((await pushes(A)).length, 3);
    // turning the bell off stops it
    await call(A, 'select public.set_follow_push($1,false) as r', [B]);
    await raw("update public.follows set last_pushed_at=null where follower_id=$1", [A]);
    await list(B, 'After the bell went off');
    assert.equal((await pushes(A)).length, 3);
  } finally { await db.close(); }
});

// ---- the app side ----
import {alertRows} from '../src/alertsPanel.js';
import {readyForPush} from '../src/follow.js';
const src = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('the bell shows one row per member you follow, each with its own item, and the rows never share a key', () => {
  const rows = alertRows([
    {kind: 'new_listings', listing_id: 'l1', title: 'Pete Rose card', message: 'Blake Bats listed a new item', at: '2026-12-08T10:00:00Z', seller_id: B, count: 1},
    {kind: 'new_listings', listing_id: 'l2', title: 'Ali glove', message: 'Casey Coins listed 3 new items', at: '2026-12-08T11:00:00Z', seller_id: C, count: 3},
  ]);
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(r => [r.title, r.sub]), [['Blake Bats listed a new item', 'Pete Rose card'], ['Casey Coins listed 3 new items', 'Ali glove']]);
  assert.equal(new Set(rows.map(r => r.key)).size, 2);
});

test('ringing the bell asks for notification permission only where this device can get pushes, and says plainly when it cannot', async () => {
  const fake = (status, enable = async () => {}) => ({pushSubscriptionStatus: async () => status, enableNotifications: enable});
  assert.equal(await readyForPush(fake({supported: true, subscribed: true})), '');
  let asked = 0;
  assert.equal(await readyForPush(fake({supported: true, subscribed: false}, async () => { asked++; })), '');
  assert.equal(asked, 1);
  assert.match(await readyForPush(fake({supported: true, subscribed: false}, async () => { throw new Error('denied'); })), /Allow notifications/);
  assert.match(await readyForPush(fake({supported: true, subscribed: false, blocked: true})), /switched off/);
  assert.match(await readyForPush(fake({supported: false, subscribed: false})), /Credabilia app/);
});

test('wiring: Follow on every profile but your own (signed-out visitors are sent to sign in), new-item alerts never pulse, and opening one clears it', async () => {
  const store = await src('src/Storefront.jsx'), app = await src('src/App.jsx'), button = await src('src/FollowButton.jsx'), service = await src('src/service.js');
  assert.match(store, /\{!isOwn && <FollowButton service=\{service\} store=\{store\} session=\{session\} info=\{follow\} onInfo=\{setFollow\} onJoin=\{onJoin\}\/>\}/);
  assert.match(button, /if \(!session\) return <button[^>]*onClick=\{onJoin\}/);
  assert.match(app, /const loud = notifications\.filter\(n => n\.kind !== 'new_listings' && isLoud\(n, seen, clock\)\);/);
  assert.match(app, /if \(n\.kind === 'new_listings'\) \{[\s\S]*?service\.markFollowAlertsSeen\(n\.seller_id\)[\s\S]*?n\.count > 1 && n\.seller_slug\) navigate\('\/' \+ n\.seller_slug\)/);
  assert.match(service, /client\.rpc\('my_follow_alerts'\)/);
  assert.match(button, /king-credion-new-item-bell-v1-480\.webp/);
});
