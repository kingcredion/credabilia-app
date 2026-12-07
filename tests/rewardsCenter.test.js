import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';

// The Newsroom/Kingdom migrations need Postgres extensions the in-memory database lacks and nothing here depends on them.
const MIGRATIONS = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !/kingdom|newsroom/i.test(f)).sort();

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
    create function extensions.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
    create schema net;
    create table net._http_calls(id serial primary key,url text,body jsonb,headers jsonb,called_at timestamptz default now());
    create function net.http_post(url text,body jsonb default null,headers jsonb default null,timeout_milliseconds integer default null) returns bigint
      language plpgsql as $$ declare new_id bigint; begin
        if coalesce(headers->>'Content-Type','application/json')<>'application/json' then raise exception 'Content-Type header must be "application/json"'; end if;
        insert into net._http_calls(url,body,headers) values(url,body,headers) returning id into new_id; return new_id; end; $$;`);
  for (const file of MIGRATIONS) { const sql = await readFile(new URL('../supabase/migrations/'+file, import.meta.url), 'utf8'); if (/cron.(un)?schedule/.test(sql)) continue; await db.exec(sql); }
  async function as(actor, role = 'authenticated') { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); }
  async function raw(sql, params) { await db.exec('reset role'); return db.query(sql, params); }
  return { db, as, raw };
}

let n = 0;
const id = () => '00000000-0000-4000-8000-' + String(++n).padStart(12, '0');

async function member(raw, {ready = false} = {}) {
  const uid = id();
  await raw('insert into auth.users(id,email) values($1,$2)', [uid, uid.slice(-6) + '@example.test']);
  if (ready) await raw('insert into public.stripe_accounts(user_id,stripe_account_id,charges_enabled) values($1,$2,true)', [uid, 'acct_' + uid.slice(-8)]);
  return uid;
}
async function listing(raw, seller, {ageDays = 10, photos = 3, status = 'active'} = {}) {
  const r = await raw("insert into public.listings(seller_id,title,description,category,price_cents,status,created_at) values($1,'Reward test item','A fictional listing for testing only.','Sports',5000,$2,now()-($3||' days')::interval) returning id", [seller, status, String(ageDays)]);
  const listingId = r.rows[0].id;
  for (let i = 0; i < photos; i++) await raw("insert into public.listing_media(path,listing_id,kind,position) values($1,$2,'item',$3)", [`${listingId}/item-${i}.jpg`, listingId, i]);
  return listingId;
}
async function sale(raw, seller, {priceCents = 5000, buyer, released = true, testOrder = false} = {}) {
  const buyerId = buyer ?? await member(raw);
  const l = await listing(raw, seller, {status: 'sold', photos: 0});
  // every purchase needs a conversation, and a conversation cannot have the same person on both sides, so a self-purchase borrows someone else's thread
  const threadBuyer = buyerId === seller ? await member(raw) : buyerId;
  const conv = (await raw('insert into public.conversations(listing_id,buyer_id,seller_id) values($1,$2,$3) returning id', [l, threadBuyer, seller])).rows[0].id;
  await raw(`insert into public.purchases(listing_id,buyer_id,seller_id,price_cents,platform_fee_cents,escrow_status,funds_released_at,test_order,conversation_id) values($1,$2,$3,$4,500,$5,$6,$7,$8)`,
    [l, buyerId, seller, priceCents, released ? 'released' : 'held', released ? new Date().toISOString() : null, testOrder, conv]);
  return buyerId;
}
const balance = async (raw, user) => Number((await raw('select coalesce(sum(amount_cents),0) as b from public.credit_events where user_id=$1', [user])).rows[0].b);

test('a payout-ready member is paid for payout setup once, and claiming again pays nothing more', async () => {
  const {as, raw, db} = await freshDb();
  const ready = await member(raw, {ready: true});
  await as(ready);
  const first = (await db.query('select public.claim_rewards() as r')).rows[0].r;
  assert.deepEqual(first.map(g => g.kind), ['payout_setup']);
  assert.equal(first[0].amount_cents, 100);
  const again = (await db.query('select public.claim_rewards() as r')).rows[0].r;
  assert.deepEqual(again, []);
  assert.equal(await balance(raw, ready), 100);
  assert.equal((await raw("select reason from public.credit_events where user_id=$1", [ready])).rows[0].reason, 'Reward — finished payout setup');
});

test('a member who has not finished payout setup earns nothing, and nobody can claim for someone else or while signed out', async () => {
  const {as, raw, db} = await freshDb();
  const notReady = await member(raw);
  await listing(raw, notReady);
  await as(notReady);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r, []);
  await as(null);
  await assert.rejects(db.query('select public.claim_rewards()'), /Sign in first|permission denied/);
  await assert.rejects(db.query('select public.my_rewards()'), /Sign in first|permission denied/);
  // the member cannot write their own grants or coins directly
  await as(notReady);
  await assert.rejects(db.query("insert into public.reward_grants(user_id,kind,ref,amount_cents) values($1,'payout_setup','once',100)", [notReady]), /permission denied/);
  await assert.rejects(db.query("insert into public.credit_events(user_id,amount_cents,reason) values($1,100,'free coins')", [notReady]), /permission denied/);
  await assert.rejects(db.query('select * from public.reward_candidates($1)', [notReady]), /permission denied/);
});

test('the first-listing reward needs 3 item photos, 7 days live and payout setup; a young listing shows the days left', async () => {
  const {as, raw, db} = await freshDb();
  const seller = await member(raw, {ready: true});
  const young = await listing(raw, seller, {ageDays: 2, photos: 3});
  await as(seller);
  let rewards = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.equal(rewards.first_listing.state, 'waiting');
  assert.equal(rewards.first_listing.days_left, 5);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r.map(g => g.kind), ['payout_setup']);

  await raw('update public.listings set created_at=now()-interval \'9 days\' where id=$1', [young]);
  await raw('delete from public.listing_media where listing_id=$1 and position=2', [young]);
  await as(seller);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r, [], 'two photos is not enough');

  await raw("insert into public.listing_media(path,listing_id,kind,position) values($1,$2,'item',2)", [`${young}/item-again.jpg`, young]);
  await as(seller);
  const paid = (await db.query('select public.claim_rewards() as r')).rows[0].r;
  assert.deepEqual(paid.map(g => g.kind), ['first_listing']);
  assert.equal(paid[0].amount_cents, 200);
  rewards = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.equal(rewards.first_listing.state, 'paid');
  assert.equal(rewards.balance_cents, 300);
  assert.ok(rewards.history.length === 2);

  // a listing from someone who has not finished payout setup never pays, however old
  const unready = await member(raw);
  await listing(raw, unready, {ageDays: 30});
  await as(unready);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r, []);
});

test('sale milestones pay at the 1st, 5th and 25th completed sale, counting only real $20+ paid-out orders to different buyers', async () => {
  const {as, raw, db} = await freshDb();
  const seller = await member(raw, {ready: true});
  const claim = async () => { await as(seller); return (await db.query('select public.claim_rewards() as r')).rows[0].r; };
  await claim(); // payout setup

  // none of these count: still held, a test order, under $20, or the seller buying from themselves
  await sale(raw, seller, {released: false});
  await sale(raw, seller, {testOrder: true});
  await sale(raw, seller, {priceCents: 1999});
  await sale(raw, seller, {buyer: seller});
  assert.deepEqual(await claim(), []);

  const repeatBuyer = await sale(raw, seller);
  const firstSale = await claim();
  assert.deepEqual(firstSale.map(g => g.ref), ['sale-1']);
  assert.equal(firstSale[0].amount_cents, 200);

  await sale(raw, seller, {buyer: repeatBuyer}); // same buyer again does not count as another sale
  assert.deepEqual(await claim(), []);

  for (let i = 0; i < 4; i++) await sale(raw, seller); // four more distinct buyers: 5 different buyers in total
  const fifth = await claim();
  assert.deepEqual(fifth.map(g => g.ref), ['sale-5']);
  assert.equal(fifth[0].amount_cents, 500);
  assert.deepEqual(await claim(), []);

  const rewards = (await (async () => { await as(seller); return db.query('select public.my_rewards() as r'); })()).rows[0].r;
  assert.equal(rewards.sales.completed, 5);
  assert.deepEqual(rewards.sales.milestones.map(m => m.n), [1, 5, 25]);
  assert.equal(await balance(raw, seller), 100 + 200 + 500);
});

test('non-audit rewards stop at 20 coins a calendar month and the rest are paid next month', async () => {
  const {as, raw, db} = await freshDb();
  const seller = await member(raw, {ready: true});
  // 1 (payout) + 2 (first listing) + 2 + 5 + 10 = 20 coins would exactly fit, so earn one more reward that does not fit: pretend 19 coins were already paid this month
  await raw("insert into public.reward_grants(user_id,kind,ref,amount_cents) values($1,'sale_milestone','sale-25',1900)", [seller]);
  await listing(raw, seller);
  await as(seller);
  const paid = (await db.query('select public.claim_rewards() as r')).rows[0].r;
  assert.deepEqual(paid.map(g => g.kind), ['payout_setup'], 'the 1-coin reward fits under the cap, the 2-coin one does not');
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r, []);

  // a new month: the earlier grants no longer count toward the cap
  await raw("update public.reward_grants set created_at=now()-interval '40 days' where user_id=$1", [seller]);
  await as(seller);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r.map(g => g.kind), ['first_listing']);
});

test('banned members earn nothing, and audit coins are not counted against the monthly cap', async () => {
  const {as, raw, db} = await freshDb();
  const banned = await member(raw, {ready: true});
  await raw("update public.profiles set banned_at=now() where id=$1", [banned]);
  await as(banned);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r, []);

  const auditor = await member(raw, {ready: true});
  await raw("insert into public.credit_events(user_id,amount_cents,reason) values($1,5000,'Top 10% auditor reward — Oct 2026')", [auditor]);
  await as(auditor);
  assert.deepEqual((await db.query('select public.claim_rewards() as r')).rows[0].r.map(g => g.kind), ['payout_setup']);
  const rewards = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.equal(rewards.month_earned_cents, 100);
  assert.equal(rewards.month_cap_cents, 2000);
  assert.equal(rewards.balance_cents, 5100);
});

async function audits(raw, auditor, count, seller) {
  for (let i = 0; i < count; i++) {
    const l = await listing(raw, seller, {photos: 0});
    const a = (await raw("insert into public.audits(listing_id,auditor_id,verdict,explanation) values($1,$2,'authentic','A long enough explanation for testing.') returning id", [l, auditor])).rows[0].id;
    await raw('insert into public.reward_events(user_id,audit_id,xp) values($1,$2,5)', [auditor, a]);
  }
}

test('the live monthly pool follows the payout formula and tells each auditor where they stand', async () => {
  const {as, raw, db} = await freshDb();
  const seller = await member(raw, {ready: true});
  const [a, b, c, d] = [await member(raw), await member(raw), await member(raw), await member(raw)];
  const status = async user => { await as(user); return (await db.query('select public.reward_pool_status() as s')).rows[0].s; };

  // nobody has audited yet and nothing has sold: an empty pool, and one audit would already be the top
  let s = await status(d);
  assert.equal(s.pool_cents, 0); assert.equal(s.auditors, 0); assert.equal(s.winners, 0); assert.equal(s.share_cents, 0);
  assert.equal(s.audits_to_top, 1); assert.equal(s.in_top, false); assert.equal(s.my_audits, 0);
  assert.ok(s.days_left >= 1 && s.days_left <= 31);

  // pool = 5% of this month's platform fees, without waived fees and without last month's sales (each fake sale pays a 500 fee)
  await sale(raw, seller); await sale(raw, seller); await sale(raw, seller);
  const fees = (await raw('select id from public.purchases order by created_at')).rows.map(r => r.id);
  await raw('update public.purchases set selling_fee_waived=true where id=$1', [fees[1]]);
  await raw("update public.purchases set created_at=now()-interval '40 days' where id=$1", [fees[2]]);

  await audits(raw, a, 5, seller); await audits(raw, b, 3, seller); await audits(raw, c, 1, seller);
  s = await status(a);
  assert.equal(s.pool_cents, 25); // round(500 * 5%)
  assert.equal(s.auditors, 3); assert.equal(s.winners, 1); assert.equal(s.share_cents, 25);
  assert.equal(s.in_top, true); assert.equal(s.audits_to_top, 0); assert.equal(s.my_audits, 5);
  s = await status(b); assert.equal(s.in_top, false); assert.equal(s.audits_to_top, 2); assert.equal(s.my_audits, 3);
  s = await status(c); assert.equal(s.audits_to_top, 4);
  s = await status(d); assert.equal(s.audits_to_top, 5); assert.equal(s.my_audits, 0);
  assert.deepEqual(Object.keys(s).sort(), ['auditors', 'audits_to_top', 'days_left', 'ends_at', 'in_top', 'my_audits', 'pool_cents', 'share_cents', 'winners']);

  await as(null);
  await assert.rejects(db.query('select public.reward_pool_status()'), /Sign in first|permission denied/);
});
