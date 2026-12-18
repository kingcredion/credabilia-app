import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {earnedBadgeKeys} from '../src/rewards.js';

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
  for (const file of MIGRATIONS) { const sql = await readFile(new URL('../supabase/migrations/'+file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(sql)) continue; await db.exec(sql); }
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

// --- Growth step: friend referral coins, badges, weekly challenge ---------------------------------------------------------------------------------------------------------
async function referredFriend(raw, inviter) {
  const friend = await member(raw);
  await raw('update public.profiles set referred_by=$1, referred_at=now()-interval \'1 day\' where id=$2', [inviter, friend]);
  return friend;
}
const claim = async (as, db, user) => { await as(user); return (await db.query('select public.claim_rewards() as r')).rows[0].r; };

test('a friend who buys for $30+ pays both the inviter and the friend 2 coins, once each, and not before', async () => {
  const {as, raw, db} = await freshDb();
  const inviter = await member(raw), seller = await member(raw);
  const friend = await referredFriend(raw, inviter);
  assert.deepEqual(await claim(as, db, inviter), [], 'joining alone pays nothing');
  assert.deepEqual(await claim(as, db, friend), []);
  await as(friend);
  assert.equal((await db.query('select public.my_rewards() as r')).rows[0].r.referral.welcome_state, 'waiting');

  await sale(raw, seller, {buyer: friend, priceCents: 5000});
  const mine = await claim(as, db, inviter);
  assert.deepEqual(mine.map(g => [g.kind, g.amount_cents]), [['referral_friend', 200]]);
  const theirs = await claim(as, db, friend);
  assert.deepEqual(theirs.map(g => [g.kind, g.amount_cents]), [['referral_welcome', 200]]);
  assert.equal(await balance(raw, inviter), 200);
  assert.equal(await balance(raw, friend), 200);
  assert.deepEqual(await claim(as, db, inviter), []);
  assert.deepEqual(await claim(as, db, friend), []);
  // a second order from the same friend pays nothing more
  await sale(raw, seller, {buyer: friend, priceCents: 9000});
  assert.deepEqual(await claim(as, db, inviter), []);
  await as(inviter);
  const info = (await db.query('select public.my_rewards() as r')).rows[0].r.referral;
  assert.equal(info.friends_paid, 1);
  assert.equal(info.friends_waiting, 0);
});

test('referral coins need a real qualifying order: $30 or more, paid out, not a test order, and not from the inviter or the friend themselves', async () => {
  const {as, raw, db} = await freshDb();
  const inviter = await member(raw), seller = await member(raw);
  const friend = await referredFriend(raw, inviter);
  await sale(raw, seller, {buyer: friend, priceCents: 2900});
  await sale(raw, seller, {buyer: friend, priceCents: 9000, released: false});
  await sale(raw, seller, {buyer: friend, priceCents: 9000, testOrder: true});
  await sale(raw, inviter, {buyer: friend, priceCents: 9000}); // bought from the person who invited them
  const referralOnly = grants => grants.filter(g => g.kind.startsWith('referral'));
  assert.deepEqual(referralOnly(await claim(as, db, inviter)), []);
  assert.deepEqual(referralOnly(await claim(as, db, friend)), []);
  await as(inviter);
  assert.equal((await db.query('select public.my_rewards() as r')).rows[0].r.referral.friends_waiting, 1);

  // a purchase from before the friend was invited does not count
  const early = await member(raw);
  await sale(raw, seller, {buyer: early, priceCents: 9000});
  await raw('update public.profiles set referred_by=$1, referred_at=now() + interval \'1 hour\' where id=$2', [inviter, early]);
  assert.deepEqual(referralOnly(await claim(as, db, inviter)), []);

  // an account that invites itself earns nothing
  const self = await member(raw);
  await raw('update public.profiles set referred_by=$1, referred_at=now() - interval \'1 day\' where id=$1', [self]);
  await sale(raw, seller, {buyer: self, priceCents: 9000});
  assert.deepEqual(await claim(as, db, self), []);
});

test('banned inviters and friends are not paid, and referral coins count toward the 20-coin monthly limit', async () => {
  const {as, raw, db} = await freshDb();
  const inviter = await member(raw), seller = await member(raw);
  const friend = await referredFriend(raw, inviter);
  await sale(raw, seller, {buyer: friend, priceCents: 5000});
  await raw('update public.profiles set banned_at=now() where id=$1', [inviter]);
  assert.deepEqual(await claim(as, db, friend), [], 'no welcome gift when the inviter is banned');
  assert.deepEqual(await claim(as, db, inviter), []);
  await raw('update public.profiles set banned_at=null where id=$1', [inviter]);
  await raw('update public.profiles set banned_at=now() where id=$1', [friend]);
  assert.deepEqual(await claim(as, db, inviter), [], 'no coins for a banned friend');
  await raw('update public.profiles set banned_at=null where id=$1', [friend]);

  // eleven paying friends: the inviter is paid up to 20 coins this month, then it waits
  for (let i = 0; i < 10; i++) { const f = await referredFriend(raw, inviter); await sale(raw, seller, {buyer: f, priceCents: 5000}); }
  const paid = await claim(as, db, inviter);
  assert.equal(paid.reduce((s, g) => s + g.amount_cents, 0), 2000);
  assert.deepEqual(await claim(as, db, inviter), []);
  await as(inviter);
  const r = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.equal(r.referral.friends_paid, 10);
  assert.equal(r.referral.friends_waiting, 1);
});

test('badges follow the facts: sales and ratings, audits, purchases, challenge weeks; the storefront shows them and strangers cannot compute them', async () => {
  const {as, raw, db} = await freshDb();
  const seller = await member(raw), buyers = [];
  for (let i = 0; i < 3; i++) buyers.push(await sale(raw, seller, {priceCents: 5000}));
  await as(seller);
  assert.deepEqual((await db.query('select public.my_rewards() as r')).rows[0].r.badges.earned, [], 'no ratings yet, so no seller badge');
  const purchases = (await raw('select id,buyer_id from public.purchases where seller_id=$1 order by created_at', [seller])).rows;
  for (const p of purchases) await raw('insert into public.seller_ratings(purchase_id,seller_id,buyer_id,rating) values($1,$2,$3,5)', [p.id, seller, p.buyer_id]);
  await as(seller);
  let r = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.deepEqual(r.badges.earned, ['trusted_seller']);
  assert.deepEqual(earnedBadgeKeys(r.badges.stats), r.badges.earned);
  assert.equal(r.badges.stats.completed_sales, 3);
  for (let i = 0; i < 7; i++) buyers.push(await sale(raw, seller, {priceCents: 5000}));
  const more = (await raw('select id,buyer_id from public.purchases where seller_id=$1 and id not in (select purchase_id from public.seller_ratings)', [seller])).rows;
  for (const p of more.slice(0, 2)) await raw('insert into public.seller_ratings(purchase_id,seller_id,buyer_id,rating) values($1,$2,$3,5)', [p.id, seller, p.buyer_id]);
  await as(seller);
  r = (await db.query('select public.my_rewards() as r')).rows[0].r;
  assert.deepEqual(r.badges.earned, ['top_seller'], 'only the highest rung of a ladder shows');
  assert.deepEqual(earnedBadgeKeys(r.badges.stats), r.badges.earned);

  // collector, auditor and challenger rungs
  const fan = await member(raw), other = await member(raw);
  for (let i = 0; i < 3; i++) await sale(raw, other, {buyer: fan, priceCents: 5000});
  await audits(raw, fan, 10, other);
  await as(fan);
  assert.deepEqual((await db.query('select public.my_rewards() as r')).rows[0].r.badges.earned, ['active_auditor', 'collector']);
  await audits(raw, fan, 40, other);
  for (let w = 1; w <= 4; w++) await raw("insert into public.weekly_challenge_wins(user_id,week_start,xp) values($1,current_date - ($2||' weeks')::interval,10)", [fan, String(w * 2)]);
  await as(fan);
  const finalBadges = (await db.query('select public.my_rewards() as r')).rows[0].r.badges;
  assert.deepEqual(finalBadges.earned, ['senior_auditor', 'collector', 'challenger']);
  assert.deepEqual(earnedBadgeKeys(finalBadges.stats), finalBadges.earned, 'the page and the database use the same thresholds');

  const slug = (await raw('select slug from public.profiles where id=$1', [seller])).rows[0].slug;
  await as(null, 'anon');
  assert.deepEqual((await db.query('select public.get_storefront($1) as s', [slug])).rows[0].s.badges, ['top_seller']);
  await assert.rejects(db.query('select public.member_badges($1)', [seller]), /permission denied/);
});

test('the weekly challenge pays 10 XP once for 5 audits this week, adds no audit rows, and cannot be claimed early, twice or by someone signed out', async () => {
  const {as, raw, db} = await freshDb();
  const auditor = await member(raw), seller = await member(raw);
  await audits(raw, auditor, 4, seller);
  await as(auditor);
  let r = (await db.query('select public.my_rewards() as r')).rows[0].r.challenge;
  assert.deepEqual([r.goal, r.xp, r.audits, r.done], [5, 10, 4, false]);
  assert.ok(r.days_left >= 1 && r.days_left <= 7);
  assert.equal((await db.query('select public.claim_weekly_challenge() as c')).rows[0].c.xp_earned, 0);

  await audits(raw, auditor, 1, seller);
  await as(auditor);
  const before = Number((await raw('select xp from public.user_progress where user_id=$1', [auditor])).rows[0].xp);
  await as(auditor);
  assert.equal((await db.query('select public.claim_weekly_challenge() as c')).rows[0].c.xp_earned, 10);
  assert.equal((await db.query('select public.claim_weekly_challenge() as c')).rows[0].c.xp_earned, 0);
  assert.equal(Number((await raw('select xp from public.user_progress where user_id=$1', [auditor])).rows[0].xp), before + 10);
  assert.equal(Number((await raw('select count(*) c from public.reward_events where user_id=$1', [auditor])).rows[0].c), 5, 'the pool ranking only ever sees real audits');
  await as(auditor);
  assert.equal((await db.query('select public.my_rewards() as r')).rows[0].r.challenge.done, true);

  // audits from an earlier week do not count toward this week
  const lastWeek = await member(raw);
  await audits(raw, lastWeek, 5, seller);
  await raw("update public.reward_events set created_at=now()-interval '8 days' where user_id=$1", [lastWeek]);
  await as(lastWeek);
  assert.equal((await db.query('select public.claim_weekly_challenge() as c')).rows[0].c.xp_earned, 0);

  await as(null);
  await assert.rejects(db.query('select public.claim_weekly_challenge()'), /Sign in first|permission denied/);
  await as(auditor);
  await assert.rejects(db.query("insert into public.weekly_challenge_wins(user_id,week_start,xp) values($1,current_date+7,10)", [auditor]), /permission denied/);
});
