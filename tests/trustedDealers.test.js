import {test} from 'node:test';
import {PLATFORM_STUBS, forPglite} from './support/platformStubs.js';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';

const MIGRATIONS = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql')).sort();

async function freshDb() {
  const db = new PGlite({extensions:{vector}});
  await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema extensions;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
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
  return {db, as, raw};
}

const ADDRESS = {name: 'Jamie Buyer', street1: '123 Main St', city: 'Springfield', state: 'IL', zip: '62704', country: 'US'};
const OP = '00000000-0000-4000-8000-0000000000a1', S = '11111111-1111-4111-8111-111111111111', B1 = '22222222-2222-4222-8222-222222222222', B2 = '33333333-3333-4333-8333-333333333333';
let counter = 0;
const uid = () => '99999999-0000-4000-8000-' + String(++counter).padStart(12, '0');

async function member(raw, email, {verified = true} = {}) {
  const id = uid();
  await raw('insert into auth.users(id,email,email_confirmed_at) values($1,$2,$3)', [id, email, verified ? new Date().toISOString() : null]);
  return id;
}

// A world with an operator, a seller, two buyers, and a finished auction ready to be paid for.
async function world() {
  const ctx = await freshDb(); const {db, as, raw} = ctx;
  await raw('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now()),($7,$8,now())', [OP, 'operator@example.test', S, 'seller@example.test', B1, 'buyer1@example.test', B2, 'buyer2@example.test']);
  await raw('insert into public.operators(user_id) values($1)', [OP]);
  for (const [id, fp] of [[B1, 'fp_b1_000001'], [B2, 'fp_b2_000002']]) await raw("insert into public.payment_fingerprints(user_id,kind,fingerprint) values($1,'card',$2)", [id, fp]);
  await as(S);
  await db.query('select public.save_shipping_address($1)', [{...ADDRESS, name: 'Sam Seller'}]);
  await db.query("select public.save_stripe_account('acct_test_seller')");
  await as(S, 'service_role');
  await db.query("select public.update_stripe_account_status('acct_test_seller',true,true)");
  let n = 0;
  ctx.sale = async (buyer = B1, {credit = 0, cents = 80000} = {}) => {
    n++;
    const path = S + `/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa${String(n).padStart(4, '0')}.png`;
    await as(S); await raw("insert into storage.objects(bucket_id,name) values('listing-media',$1)", [path]);
    const id = (await db.query("select public.create_listing_with_details('Signed helmet','A fictional listing for testing.','Sports',$1,'',null,null,null,$2,'{}','[]',40,12,12,12,false,p_listing_type=>'auction',p_auction_days=>5) as id", [cents, JSON.stringify([{path, kind: 'item'}])])).rows[0].id;
    await as(buyer); await db.query('select public.place_bid($1,$2)', [id, cents]);
    await db.exec("select set_config('app.auction_internal','1',false)");
    await raw("update public.listings set auction_ends_at=now()-interval '1 minute' where id=$1", [id]);
    await db.exec("select set_config('app.auction_internal','',false)");
    await as(S, 'service_role'); await db.query('select public.settle_ended_auctions()');
    await as(buyer);
    if (credit) await raw("insert into public.credit_events(user_id,amount_cents,reason) values($1,$2,'test')", [buyer, credit]);
    await as(buyer);
    const reservation = (await db.query('select public.reserve_listing_checkout($1,$2,$3) as r', [id, ADDRESS, credit])).rows[0].r;
    const session = 'cs_' + n;
    await db.query('select public.attach_stripe_checkout_session($1,$2)', [reservation.checkout_session_id, session]);
    await as(buyer, 'service_role'); await db.query('select public.finalize_checkout_session($1,$2)', [session, 'pi_' + n]);
    const purchase = (await raw('select price_cents,platform_fee_cents,selling_fee_waived,waived_selling_fee_cents,seller_payout_cents from public.purchases where stripe_checkout_session_id=$1', [session])).rows[0];
    return {reservation, purchase: Object.fromEntries(Object.entries(purchase).map(([k, v]) => [k, typeof v === 'string' ? Number(v) : v]))};
  };
  // Starts the campaign as the operator and loads invitations the way staff would.
  ctx.startCampaign = async () => { await as(OP); return (await db.query('select public.admin_start_founding_campaign() as r')).rows[0].r; };
  ctx.invite = async rows => { await as(OP); return (await db.query('select public.admin_founding_import($1) as r', [JSON.stringify(rows)])).rows[0].r; };
  ctx.claim = async who => { await as(who); return (await db.query('select public.claim_founding_spot() as r')).rows[0].r; };
  ctx.status = async who => { await as(who); return (await db.query('select public.founding_status() as r')).rows[0].r; };
  return ctx;
}

const sha = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
async function makeDealer(w, user = S, {fee = 1500} = {}) {
  await w.as(user, 'service_role');
  await w.db.query('select public.create_dealer($1,$2,$3,$4,$5)', [user, 'Sam\'s Sports Cards', 'sam@example.test', '555-0100', fee]);
}

test('DEALER FEE: an ordinary seller is charged exactly as before; a trusted dealer pays a flat 15% and nothing else', async () => {
  const w = await world();
  const ordinary = await w.sale(B1);
  assert.equal(ordinary.purchase.platform_fee_cents, 10920, 'unchanged: 13.6% + 40c');
  await w.raw("update public.purchases set escrow_status='released'"); // an account is only switched once its orders are complete
  await makeDealer(w);
  const dealer = await w.sale(B2);
  assert.equal(dealer.purchase.platform_fee_cents, 12000, '15% of $800 and no fixed amount on top');
  assert.equal(dealer.purchase.seller_payout_cents, 68000);
});

test('DEALER FEE: a dealer who is switched off goes back to the normal fee, and the rate can be changed per dealer', async () => {
  const w = await world();
  await makeDealer(w, S, {fee: 1000});
  assert.equal((await w.sale(B1)).purchase.platform_fee_cents, 8000, '10% of $800');
  await w.as(OP);
  await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,$5,$6,$7)', [S, 'Sam\'s Sports Cards', null, '', false, 1500, false]);
  assert.equal((await w.sale(B2)).purchase.platform_fee_cents, 10920, 'inactive: normal fee again');
});

test('DEALER BADGE: listings from a trusted dealer say so in the browse payload, and nobody else\'s do', async () => {
  const w = await world();
  const flags = async () => { await w.as(B1); const rows = (await w.db.query('select public.browse_listings_with_certificates(50) as r')).rows[0].r; return rows.map(row => row.trusted_dealer); };
  await w.as(S);
  const path = S + '/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbb0001.png';
  await w.raw("insert into storage.objects(bucket_id,name) values('listing-media',$1)", [path]);
  await w.db.query("select public.create_listing_with_details('Signed ball','A fictional listing for testing.','Sports',5000,'',null,null,null,$1,'{}','[]',40,12,12,12,false)", [JSON.stringify([{path, kind: 'item', position: 0}])]);
  assert.deepEqual(await flags(), [false]);
  await makeDealer(w);
  assert.deepEqual(await flags(), [true]);
});

test('the admin account can never be made a dealer', async () => {
  const w = await world();
  await w.as(OP, 'service_role');
  await assert.rejects(w.db.query('select public.create_dealer($1,$2,$3)', [OP, 'King Credion', 'operator@example.test']), /admin account, so it cannot be a dealer/);
  assert.equal((await w.raw('select count(*)::int n from public.dealer_profiles')).rows[0].n, 0);
  await w.as(S, 'service_role');
  await w.db.query('select public.create_dealer($1,$2,$3)', [S, 'Sam Cards', 'seller@example.test']);
  assert.equal((await w.raw('select count(*)::int n from public.dealer_profiles')).rows[0].n, 1, 'everyone else still can');
});

test('DEALER ACCESS: members cannot read or change anything about dealers, and only operators can use the admin screens', async () => {
  const w = await world();
  await makeDealer(w);
  for (const table of ['dealer_profiles', 'dealer_upload_links', 'dealer_uploads']) { await w.as(B1); await assert.rejects(w.db.query(`select * from public.${table}`), /permission denied/); await w.as(S); await assert.rejects(w.db.query(`select * from public.${table}`), /permission denied/); }
  await w.as(B1);
  assert.equal((await w.db.query('select public.admin_dealers() as r')).rows[0].r, null, 'a member sees nothing');
  await assert.rejects(w.db.query('select public.admin_update_dealer($1,$2,$3,$4,$5,$6,$7)', [S, 'x y', null, '', true, 0, true]), /Only an operator/);
  await assert.rejects(w.db.query('select public.create_dealer($1,$2,$3)', [B1, 'Nope', 'a@example.test']), /permission denied/);
  await w.as(OP);
  const list = (await w.db.query('select public.admin_dealers() as r')).rows[0].r;
  assert.equal(list.length, 1); assert.equal(list[0].fee_bps, 1500); assert.equal(list[0].business_name, 'Sam\'s Sports Cards');
});

test('DEALER LINKS: a link attaches uploads to its dealer only; a new link cancels the old one; a switched-off dealer\'s link stops working; only the hash is stored', async () => {
  const w = await world();
  await makeDealer(w);
  const tokenA = 'token-a-' + 'x'.repeat(40), tokenB = 'token-b-' + 'y'.repeat(40);
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [S, await sha(tokenA)]);
  const first = (await w.db.query('select public.use_dealer_link($1) as r', [await sha(tokenA)])).rows[0].r;
  assert.equal(first.dealer_id, S); assert.equal(first.welcome, true, 'the first visit shows the welcome');
  const second = (await w.db.query('select public.use_dealer_link($1) as r', [await sha(tokenA)])).rows[0].r;
  assert.equal(second.welcome, false, 'after that it is just an upload page');
  assert.equal((await w.db.query('select public.use_dealer_link($1) as r', [await sha('not-a-real-token')])).rows[0].r, null);

  await w.db.query('select public.record_dealer_upload($1,$2,$3,$4,$5)', [first.link_id, `${S}/${first.link_id}/1-photo.jpg`, 'photo.jpg', 'image/jpeg', 1234]);
  await w.as(OP);
  const uploads = (await w.db.query('select public.admin_dealer_uploads($1) as r', [S])).rows[0].r;
  assert.equal(uploads.length, 1); assert.equal(uploads[0].status, 'new');
  assert.equal((await w.db.query('select public.admin_mark_dealer_uploads($1,$2) as n', [[uploads[0].id], 'imported'])).rows[0].n, 1);

  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [S, await sha(tokenB)]);
  assert.equal((await w.db.query('select public.use_dealer_link($1) as r', [await sha(tokenA)])).rows[0].r, null, 'the old link is cancelled');
  assert.ok((await w.db.query('select public.use_dealer_link($1) as r', [await sha(tokenB)])).rows[0].r);
  await assert.rejects(w.db.query('select public.record_dealer_upload($1,$2,$3,$4,$5)', [first.link_id, 'x/y.jpg', 'y.jpg', 'image/jpeg', 1]), /no longer active/);

  await w.as(OP);
  await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,$5,$6,$7)', [S, 'Sam\'s Sports Cards', null, '', false, 1500, false]);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_link($1) as r', [await sha(tokenB)])).rows[0].r, null, 'a switched-off dealer\'s link stops working');
  const stored = (await w.raw('select token_hash from public.dealer_upload_links')).rows.map(r => r.token_hash);
  assert.ok(stored.every(h => /^[0-9a-f]{64}$/.test(h)) && !stored.includes(tokenA), 'only hashes are kept');
});

test('DEALER LINKS: a day\'s uploads are capped, and the private bucket only takes photos, PDFs and spreadsheets', async () => {
  const w = await world();
  await makeDealer(w);
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [S, await sha('cap-token')]);
  const link = (await w.db.query('select public.use_dealer_link($1) as r', [await sha('cap-token')])).rows[0].r.link_id;
  await w.raw("insert into public.dealer_uploads(dealer_id,link_id,storage_path,file_name,mime_type,size_bytes) select $1,$2,'p/'||g,'f'||g,'image/jpeg',1 from generate_series(1,400) g", [S, link]);
  await w.as(S, 'service_role');
  await assert.rejects(w.db.query('select public.record_dealer_upload($1,$2,$3,$4,$5)', [link, 'p/last', 'last.jpg', 'image/jpeg', 1]), /a lot of files/);
  const bucket = (await w.raw("select public, file_size_limit, allowed_mime_types from storage.buckets where id='dealer-uploads'")).rows[0];
  assert.equal(bucket.public, false); assert.ok(Number(bucket.file_size_limit) <= 26214400);
  assert.ok(bucket.allowed_mime_types.includes('text/csv') && !bucket.allowed_mime_types.includes('text/html') && !bucket.allowed_mime_types.includes('application/javascript'));
});

test('DEALER PROFILE: a new dealer\'s public name is the business name, and their store page address is made from it (with a number added if it is taken)', async () => {
  const w = await world();
  await makeDealer(w);
  let row = (await w.raw('select display_name, slug from public.profiles where id=$1', [S])).rows[0];
  assert.equal(row.display_name, 'Sam\'s Sports Cards');
  assert.equal(row.slug, 'sam-s-sports-cards');
  const second = await member(w.raw, 'second@example.test');
  await w.as(second, 'service_role');
  await w.db.query('select public.create_dealer($1,$2,$3)', [second, 'Sam\'s Sports Cards', 'second@example.test']);
  row = (await w.raw('select slug from public.profiles where id=$1', [second])).rows[0];
  assert.equal(row.slug, 'sam-s-sports-cards-2', 'a taken address gets a number');
  const third = await member(w.raw, 'third@example.test');
  await w.as(third, 'service_role');
  await w.db.query('select public.create_dealer($1,$2,$3)', [third, '!!', 'third@example.test']);
  assert.match((await w.raw('select slug from public.profiles where id=$1', [third])).rows[0].slug, /^dealer-[0-9a-f]{6}$/, 'a name with no letters still gets an address');
  // The public page is reachable at that address and carries the dealer\'s name.
  await w.as(B1);
  assert.equal((await w.db.query('select public.get_storefront($1) as r', ['sam-s-sports-cards'])).rows[0].r.display_name, 'Sam\'s Sports Cards');
  // Renaming keeps the public name in step.
  await w.as(OP);
  await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,$5,$6,$7)', [S, 'Sam Cards & Co', null, '', true, 1500, true]);
  assert.equal((await w.raw('select display_name from public.profiles where id=$1', [S])).rows[0].display_name, 'Sam Cards & Co');
});

test('DEALER LINKS: the upload page is told whether payouts are already set up, so it only asks the dealer when it is still needed', async () => {
  const w = await world();
  await makeDealer(w);
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [S, await sha('payout-token')]);
  const opened = async () => (await w.db.query('select public.use_dealer_link($1) as r', [await sha('payout-token')])).rows[0].r;
  assert.equal((await opened()).payouts_ready, true, 'the test seller finished Stripe setup in world()');
  await w.raw("update public.stripe_accounts set charges_enabled=false where user_id=$1", [S]);
  await w.as(S, 'service_role');
  assert.equal((await opened()).payouts_ready, false);
});

test('PAYOUT LINK: lasts 10 hours, can be used a few times, is replaced by a newer one, and closes itself once Stripe setup is finished', async () => {
  const w = await world();
  await makeDealer(w);
  await w.raw('delete from public.stripe_accounts where user_id=$1', [S]);
  await w.as(S, 'service_role');
  const issue = async token => (await w.db.query('select public.issue_dealer_payout_link($1,$2,10) as r', [S, await sha(token)])).rows[0].r;
  const use = async token => (await w.db.query('select public.use_dealer_payout_link($1) as r', [await sha(token)])).rows[0].r;
  const link = await issue('payout-one');
  const hours = (new Date(link.expires_at) - Date.now()) / 3600000;
  assert.ok(hours > 9.9 && hours <= 10, 'ten hours');
  const stored = (await w.raw('select token_hash from public.dealer_payout_links')).rows;
  assert.equal(stored.length, 1); assert.equal(stored[0].token_hash, await sha('payout-one'), 'only the hash is stored');
  const first = await use('payout-one');
  assert.deepEqual(first, {done: false, dealer_id: S, business_name: 'Sam\'s Sports Cards', email: 'seller@example.test'});
  assert.equal(await use('not-a-real-token'), null);
  await issue('payout-two');
  assert.equal(await use('payout-one'), null, 'a newer link cancels the older one');
  assert.equal((await use('payout-two')).done, false);
  // used up
  for (let i = 0; i < 8; i++) assert.equal((await use('payout-two')).done, false);
  assert.equal((await use('payout-two')).done, false, 'the tenth use still works');
  assert.equal(await use('payout-two'), null, 'ten uses at most');
  // expires after 10 hours
  await issue('payout-three');
  await w.raw("update public.dealer_payout_links set expires_at=now()-interval '1 minute' where token_hash=$1", [await sha('payout-three')]);
  await w.as(S, 'service_role');
  assert.equal(await use('payout-three'), null);
  // finished setup closes it and says so; a finished dealer cannot be given a new one
  await issue('payout-four');
  await w.as(S); await w.db.query("select public.save_stripe_account('acct_test_seller')");
  await w.as(S, 'service_role'); await w.db.query("select public.update_stripe_account_status('acct_test_seller',false,true)");
  assert.deepEqual(await use('payout-four'), {done: true, business_name: 'Sam\'s Sports Cards'});
  assert.equal(await use('payout-four'), null, 'closed for good');
  await assert.rejects(issue('payout-five'), /already finished/);
});

test('PAYOUT LINK: nobody but the service can touch it, a switched-off dealer cannot use it, and the operator list shows the state', async () => {
  const w = await world();
  await makeDealer(w);
  await w.raw('delete from public.stripe_accounts where user_id=$1', [S]);
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_payout_link($1,$2,10)', [S, await sha('payout-x')]);
  for (const role of ['anon', 'authenticated']) {
    await w.as(S, role);
    await assert.rejects(w.db.query('select public.use_dealer_payout_link($1)', [await sha('payout-x')]), /permission denied/);
    await assert.rejects(w.db.query('select public.issue_dealer_payout_link($1,$2,10)', [S, await sha('y')]), /permission denied/);
    await assert.rejects(w.db.query('select * from public.dealer_payout_links'), /permission denied/);
  }
  await w.as(OP);
  const listed = (await w.db.query('select public.admin_dealers() as r')).rows[0].r[0];
  assert.equal(listed.has_payout_link, true); assert.equal(listed.payouts_ready, false); assert.equal(listed.payouts_submitted, false);
  await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,false,1500,true)', [S, 'Sam', null, '']);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_payout_link($1) as r', [await sha('payout-x')])).rows[0].r, null);
});

test('CLEANED PHOTOS: only the server role records one, it must be in that dealer\'s own folder, and the operator list shows it', async () => {
  const w = await world();
  await makeDealer(w);
  await w.as(S, 'service_role');
  const id = (await w.raw("insert into public.dealer_uploads(dealer_id,storage_path,file_name,mime_type,size_bytes) values($1,$2,'a.jpg','image/jpeg',10) returning id", [S, S + '/link/original-a.jpg'])).rows[0].id;
  await w.as(S, 'service_role');
  await assert.rejects(w.db.query('select public.record_dealer_cleanup($1,$2)', [id, S + '/not-a-uuid.png']), /not a cleaned-photo path/);
  await assert.rejects(w.db.query('select public.record_dealer_cleanup($1,$2)', [id, B1 + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png']), /not a cleaned-photo path/);
  const good = S + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.png';
  await w.db.query('select public.record_dealer_cleanup($1,$2)', [id, good]);
  for (const role of ['anon', 'authenticated']) { await w.as(S, role); await assert.rejects(w.db.query('select public.record_dealer_cleanup($1,$2)', [id, good]), /permission denied/); }
  await w.as(OP);
  const files = (await w.db.query('select public.admin_dealer_uploads($1) as r', [S])).rows[0].r;
  assert.equal(files[0].cleaned_path, good);
});

async function draftItem(w, title, price = 100) {
  const id = (await w.raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,$2,'A fictional signed jersey used only for testing.','Sports',$3,'draft') returning id", [S, title, price])).rows[0].id;
  await w.raw("insert into public.listing_media(path,listing_id,kind,position) values($1,$2,'item',0)", [S + '/' + id + '.png', id]);
  return id;
}

test('PRICE LINK: needs draft items, lasts 7 days, one live link, the dealer sees only their own drafts, a price puts the item live, not-for-sale archives it', async () => {
  const w = await world();
  await makeDealer(w);
  await w.as(S, 'service_role');
  const issue = async token => (await w.db.query('select public.issue_dealer_price_link($1,$2,7) as r', [S, await sha(token)])).rows[0].r;
  const open = async token => (await w.db.query('select public.use_dealer_price_link($1) as r', [await sha(token)])).rows[0].r;
  const answer = async (token, listing, action, cents = null) => (await w.db.query('select public.dealer_price_item($1,$2,$3,$4) as r', [await sha(token), listing, action, cents])).rows[0].r;
  await assert.rejects(issue('p0'), /Nothing is waiting/);
  const a = await draftItem(w, 'Signed jersey A'), b = await draftItem(w, 'Signed jersey B', 150000), c = await draftItem(w, 'Signed jersey C');
  await w.as(S, 'service_role');
  const made = await issue('p1');
  assert.equal(made.waiting, 3);
  const seen = await open('p1');
  assert.equal(seen.items.length, 3); assert.equal(seen.fee_bps, 1500);
  assert.equal(seen.items.find(i => i.id === b).suggested_cents, 150000, 'a price above the $1 placeholder is a suggestion');
  assert.equal(seen.items.find(i => i.id === a).suggested_cents, null);
  assert.equal(seen.items[0].photo_path, S + '/' + seen.items[0].id + '.png');
  assert.equal(await open('nope'), null);
  await issue('p2');
  assert.equal(await open('p1'), null, 'a newer link cancels the older one');
  await assert.rejects(answer('p2', a, 'price', 499), /between \$5/);
  await assert.rejects(answer('p2', a, 'price', null), /between \$5/);
  await assert.rejects(answer('p2', a, 'maybe', 5000), /Unknown answer/);
  assert.deepEqual(await answer('p2', a, 'price', 250000), {ok: true, remaining: 2});
  assert.deepEqual(await answer('p2', c, 'pass'), {ok: true, remaining: 1});
  const rows = Object.fromEntries((await w.raw('select id,status,price_cents from public.listings where seller_id=$1', [S])).rows.map(r => [r.id, r]));
  assert.equal(rows[a].status, 'active'); assert.equal(Number(rows[a].price_cents), 250000);
  assert.equal(rows[c].status, 'archived'); assert.equal(rows[b].status, 'draft');
  await assert.rejects(answer('p2', a, 'price', 300000), /no longer waiting/, 'a live item cannot be repriced through the link');
  // someone else's item, and the other dealer's link, change nothing
  const other = (await w.raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,'Other draft','A fictional signed jersey used only for testing.','Sports',100,'draft') returning id", [B1])).rows[0].id;
  await w.as(S, 'service_role');
  await assert.rejects(answer('p2', other, 'price', 90000), /no longer waiting/);
  // expiry and switching the dealer off
  await w.raw("update public.dealer_price_links set expires_at=now()-interval '1 minute'");
  await w.as(S, 'service_role');
  assert.equal(await open('p2'), null); await assert.rejects(answer('p2', b, 'pass'), /expired/);
});

test('PRICE LINK: only the server role can use it, and the operator list shows the drafts and the link', async () => {
  const w = await world();
  await makeDealer(w);
  await draftItem(w, 'Signed jersey A');
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_price_link($1,$2,7)', [S, await sha('px')]);
  for (const role of ['anon', 'authenticated']) {
    await w.as(S, role);
    await assert.rejects(w.db.query('select public.use_dealer_price_link($1)', [await sha('px')]), /permission denied/);
    await assert.rejects(w.db.query('select public.dealer_price_item($1,$2,$3,$4)', [await sha('px'), S, 'pass', null]), /permission denied/);
    await assert.rejects(w.db.query('select * from public.dealer_price_links'), /permission denied/);
  }
  await w.as(OP);
  const listed = (await w.db.query('select public.admin_dealers() as r')).rows[0].r[0];
  assert.equal(Number(listed.draft_listings), 1); assert.equal(listed.has_price_link, true);
  await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,false,1500,true)', [S, 'Sam', null, '']);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_price_link($1) as r', [await sha('px')])).rows[0].r, null, 'a switched-off dealer cannot use it');
});

async function liveItem(w, seller = S, title = 'Signed jersey', cents = 150000) {
  const id = (await w.raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,$2,'A fictional signed jersey used only for testing.','Sports',$3,'active') returning id", [seller, title, cents])).rows[0].id;
  await w.raw("insert into public.listing_media(path,listing_id,kind,position) values($1,$2,'item',0)", [seller + '/' + id + '.png', id]);
  return id;
}
const sentEvents = async w => (await w.raw('select body from net._http_calls')).rows.map(r => JSON.stringify(r.body));
const countEvent = async (w, name) => (await sentEvents(w)).filter(b => b.includes(name)).length;
async function askToBuy(w, listing, buyer = B1) { await w.as(buyer); return (await w.db.query('select public.request_to_buy($1) as r', [listing])).rows[0].r; }
async function answerToken(w, request) { return (await w.raw('select token from public.dealer_answer_links where request_id=$1', [request])).rows[0]?.token; }

test('DEALER BUY REQUEST: the dealer gets one Yes/No email, an ordinary seller still gets the usual one, and an answer reaches the buyer', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  const ordinary = await liveItem(w, S, 'Before they were a dealer');
  await askToBuy(w, ordinary, B2);
  assert.equal(await countEvent(w, 'Buy Request Received'), 1, 'an ordinary seller gets the usual email');
  await w.raw("update public.availability_requests set status='expired'"); // nothing left open when the account is switched
  await makeDealer(w);
  const mine = await liveItem(w);
  const req = await askToBuy(w, mine);
  const token = await answerToken(w, req.id);
  assert.match(token, /^[0-9a-f]{64}$/);
  const events = await sentEvents(w);
  assert.equal(events.filter(b => b.includes('Dealer Buy Request') && !b.includes('Reminder') && !b.includes('Admin Alert')).length, 1);
  assert.ok(events.some(b => b.includes('/dealer/answer/' + token + '?a=yes')) && events.some(b => b.includes('/dealer/answer/' + token + '?a=no')));
  assert.equal(await countEvent(w, 'Admin Alert: Dealer Buy Request'), 1);
  assert.equal(await countEvent(w, 'Buy Request Received'), 1, 'a dealer is not also sent the general email');
  assert.equal((await w.raw('select count(*)::int n from public.dealer_answer_links')).rows[0].n, 1, 'no answer link for the ordinary request');

  await w.as(S, 'service_role');
  const look = async (tok, a = null) => (await w.db.query('select public.use_dealer_answer_link($1,$2) as r', [tok, a])).rows[0].r;
  assert.equal(await look('f'.repeat(64)), null);
  const opened = await look(token);
  assert.equal(opened.state, 'open'); assert.equal(opened.title, 'Signed jersey'); assert.equal(opened.photo_path, S + '/' + mine + '.png');
  assert.equal((await w.raw('select status from public.availability_requests where id=$1', [req.id])).rows[0].status, 'pending', 'looking answers nothing');
  await w.as(S, 'service_role');
  assert.equal((await look(token, true)).state, 'yes');
  assert.equal((await w.raw('select status from public.availability_requests where id=$1', [req.id])).rows[0].status, 'confirmed');
  assert.equal(await countEvent(w, 'Request Confirmed'), 1, 'the buyer is emailed like for any seller');
  assert.equal((await w.raw('select used_at is not null u from public.dealer_answer_links where request_id=$1', [req.id])).rows[0].u, true);
  await w.as(S, 'service_role');
  assert.equal((await look(token, false)).state, 'yes', 'a second tap cannot flip an answered request');
  assert.equal((await w.raw('select status from public.listings where id=$1', [mine])).rows[0].status, 'pending');
  for (const role of ['anon', 'authenticated']) { await w.as(S, role); await assert.rejects(w.db.query('select public.use_dealer_answer_link($1,$2)', [token, true]), /permission denied/); }
  await w.as(B1); await assert.rejects(w.db.query('select * from public.dealer_answer_links'), /permission denied/);
});

test('DEALER BUY REQUEST: a No archives the item (it sold elsewhere) and tells the buyer; a switched-off dealer link does nothing', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  await makeDealer(w);
  const item = await liveItem(w);
  const req = await askToBuy(w, item);
  const token = await answerToken(w, req.id);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_answer_link($1,false) as r', [token])).rows[0].r.state, 'no');
  assert.equal((await w.raw('select status from public.listings where id=$1', [item])).rows[0].status, 'archived');
  assert.equal((await w.raw('select status from public.availability_requests where id=$1', [req.id])).rows[0].status, 'declined');
  assert.equal(await countEvent(w, 'Request Declined'), 1);
  const second = await liveItem(w, S, 'Second item');
  const req2 = await askToBuy(w, second, B2);
  const token2 = await answerToken(w, req2.id);
  await w.as(OP); await w.db.query('select public.admin_update_dealer($1,$2,$3,$4,false,1500,true)', [S, 'Sam', null, '']);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_answer_link($1,true) as r', [token2])).rows[0].r, null);
});

test('DEALER BUY REQUEST: the operator sees waiting buyers and can answer for the dealer; nobody else can', async () => {
  const w = await world();
  await makeDealer(w);
  const item = await liveItem(w);
  const req = await askToBuy(w, item);
  await w.as(B1); assert.equal((await w.db.query('select public.admin_dealer_requests() as r')).rows[0].r, null);
  await assert.rejects(w.db.query('select public.admin_answer_dealer_request($1,true)', [req.id]), /Only an operator/);
  await w.as(OP);
  const waiting = (await w.db.query('select public.admin_dealer_requests() as r')).rows[0].r;
  assert.equal(waiting.length, 1); assert.equal(waiting[0].title, 'Signed jersey'); assert.equal(waiting[0].business_name, "Sam's Sports Cards");
  await w.as(B2); await w.db.query('select public.save_shipping_address($1)', [{...ADDRESS, name: 'Bea Seller'}]); await w.db.query("select public.save_stripe_account('acct_test_b2')");
  await w.as(B2, 'service_role'); await w.db.query("select public.update_stripe_account_status('acct_test_b2',true,true)");
  const ordinary = await liveItem(w, B2, 'Ordinary');
  const ordinaryReq = await askToBuy(w, ordinary, B1); await w.as(OP);
  await assert.rejects(w.db.query('select public.admin_answer_dealer_request($1,true)', [ordinaryReq.id]), /not a dealer request/);
  assert.deepEqual((await w.db.query('select public.admin_answer_dealer_request($1,true) as r', [req.id])).rows[0].r, {ok: true, status: 'confirmed'});
  assert.equal((await w.raw('select status from public.availability_requests where id=$1', [req.id])).rows[0].status, 'confirmed');
  await w.as(OP); assert.equal((await w.db.query('select public.admin_dealer_requests() as r')).rows[0].r.length, 0);
  assert.equal((await w.raw("select nullif(current_setting('request.jwt.claim.sub',true),'') s")).rows[0].s, OP, 'the operator is still the operator afterwards');
});

test('DEALER BUY REQUEST: the operator is alerted at 6 hours, the dealer reminded at 12, each once, nothing after an answer', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  await makeDealer(w);
  const item = await liveItem(w), item2 = await liveItem(w, S, 'Second');
  const req = await askToBuy(w, item), req2 = await askToBuy(w, item2, B2);
  const run = async () => { await w.raw('select public.send_dealer_request_reminders()'); };
  await run();
  assert.equal(await countEvent(w, 'Dealer Not Answering'), 0); assert.equal(await countEvent(w, 'Dealer Buy Request Reminder'), 0);
  await w.raw("update public.availability_requests set created_at=now()-interval '7 hours' where id=$1", [req.id]);
  await run(); await run();
  assert.equal(await countEvent(w, 'Dealer Not Answering'), 1, 'once');
  assert.equal(await countEvent(w, 'Dealer Buy Request Reminder'), 0);
  await w.raw("update public.availability_requests set created_at=now()-interval '13 hours' where id=$1", [req.id]);
  await run(); await run();
  assert.equal(await countEvent(w, 'Dealer Buy Request Reminder'), 1, 'once');
  const reqToken = await answerToken(w, req.id);
  assert.ok((await sentEvents(w)).some(b => b.includes('Reminder') && b.includes('/dealer/answer/' + reqToken + '?a=yes')), 'the reminder carries the same links');
  // an answered request is never chased
  await w.raw("update public.availability_requests set created_at=now()-interval '13 hours' where id=$1", [req2.id]);
  await w.as(S, 'service_role'); await w.db.query('select public.use_dealer_answer_link($1,true)', [await answerToken(w, req2.id)]);
  await run();
  assert.equal(await countEvent(w, 'Dealer Not Answering'), 1); assert.equal(await countEvent(w, 'Dealer Buy Request Reminder'), 1);
  assert.equal((await w.raw("select count(*)::int n from cron.job where jobname='dealer-request-reminders'")).rows[0].n, 1);
});

const ADDR = {name: '', street1: '12 Card Lane', street2: '', city: 'Reno', state: 'nv', zip: '89501', phone: ''};

test('SHIP-FROM: a dealer without an address cannot put an item live; the price link, the Yes link and the operator can all save one', async () => {
  const w = await world();
  await makeDealer(w, B1);
  await w.raw('update public.profiles set shipping_address=null where id=$1', [B1]);
  const draft = await draftItem(w, 'Jersey', 100); // seller is S in this helper, so make one for B1
  await w.raw('update public.listings set seller_id=$1 where id=$2', [B1, draft]);
  await w.as(B1, 'service_role');
  await w.db.query('select public.issue_dealer_price_link($1,$2,7)', [B1, await sha('sp1')]);
  const price = async cents => (await w.db.query('select public.dealer_price_item($1,$2,$3,$4) as r', [await sha('sp1'), draft, 'price', cents])).rows[0].r;
  assert.equal((await w.db.query('select public.use_dealer_price_link($1) as r', [await sha('sp1')])).rows[0].r.ship_from, null);
  await assert.rejects(price(50000), /Add the address you ship from first/);
  await assert.rejects(w.db.query('select public.dealer_set_ship_from_via_price_link($1,$2)', [await sha('sp1'), {...ADDR, street1: ''}]), /required address/);
  await w.db.query('select public.dealer_set_ship_from_via_price_link($1,$2)', [await sha('sp1'), ADDR]);
  const saved = (await w.raw('select shipping_address a from public.profiles where id=$1', [B1])).rows[0].a;
  assert.equal(saved.state, 'NV'); assert.equal(saved.country, 'US'); assert.equal(saved.name, "Sam's Sports Cards", 'the name defaults to the business'); assert.equal(saved.phone, '555-0100', 'the phone defaults to the dealer contact');
  await w.as(B1, 'service_role');
  assert.deepEqual(await price(50000), {ok: true, remaining: 0});
  // the operator can replace it; nobody else can
  await w.as(OP); await w.db.query('select public.admin_set_dealer_ship_from($1,$2)', [B1, {...ADDR, city: 'Sparks'}]);
  assert.equal((await w.raw('select shipping_address->>\'city\' c from public.profiles where id=$1', [B1])).rows[0].c, 'Sparks');
  await w.as(B2); await assert.rejects(w.db.query('select public.admin_set_dealer_ship_from($1,$2)', [B1, ADDR]), /Only an operator/);
  for (const role of ['anon', 'authenticated']) { await w.as(B1, role); await assert.rejects(w.db.query('select public.save_dealer_ship_from($1,$2)', [B1, ADDR]), /permission denied/); await assert.rejects(w.db.query('select public.dealer_set_ship_from_via_price_link($1,$2)', [await sha('sp1'), ADDR]), /permission denied/); }
  await w.as(B2); await assert.rejects(w.db.query('select public.save_dealer_ship_from($1,$2)', [S, ADDR]), /permission denied/);
});

test('SHIP-FROM: the Yes page reports a missing address and the Yes link can save it', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  await makeDealer(w);
  const item = await liveItem(w);
  const req = await askToBuy(w, item);
  const token = await answerToken(w, req.id);
  await w.as(S, 'service_role');
  await w.db.query('select public.use_dealer_answer_link($1,true)', [token]);
  await w.raw('update public.profiles set shipping_address=null where id=$1', [S]);
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_answer_link($1) as r', [token])).rows[0].r.needs_ship_from, true);
  await w.db.query('select public.dealer_set_ship_from_via_answer_link($1,$2)', [token, ADDR]);
  assert.equal((await w.db.query('select public.use_dealer_answer_link($1) as r', [token])).rows[0].r.needs_ship_from, false);
  await assert.rejects(w.db.query('select public.dealer_set_ship_from_via_answer_link($1,$2)', ['e'.repeat(64), ADDR]), /not valid/);
});

test('LABEL LINK: needs a bought label, is the same link every time, opens one order, expires after 30 days, and is server-only', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  await makeDealer(w);
  const sale = await w.sale(B1);
  const purchaseId = (await w.raw('select id from public.purchases where seller_id=$1 order by created_at desc limit 1', [S])).rows[0].id;
  await w.as(S, 'service_role');
  await assert.rejects(w.db.query('select public.issue_dealer_label_link($1)', [purchaseId]), /Buy the label first/);
  await w.db.query("select public.record_shipment($1,$2,'tx1','TRK1','https://track.test/TRK1','https://shippo.test/l.pdf')", [purchaseId, S]);
  const first = (await w.db.query('select public.issue_dealer_label_link($1) as r', [purchaseId])).rows[0].r;
  const second = (await w.db.query('select public.issue_dealer_label_link($1,false) as r', [purchaseId])).rows[0].r;
  assert.equal(first.token, second.token); assert.match(first.token, /^[0-9a-f]{64}$/);
  assert.equal(await countEvent(w, 'Dealer Label Ready'), 1, 'the email event goes out once, not for a copy-only call');
  assert.ok((await sentEvents(w)).some(b => b.includes('/dealer/label/' + first.token)));
  const page = (await w.db.query('select public.use_dealer_label_link($1) as r', [first.token])).rows[0].r;
  assert.equal(page.label_url, 'https://shippo.test/l.pdf'); assert.equal(page.tracking_number, 'TRK1'); assert.equal(page.title, 'Signed helmet');
  assert.equal((await w.db.query('select public.use_dealer_label_link($1) as r', ['f'.repeat(64)])).rows[0].r, null);
  for (const role of ['anon', 'authenticated']) { await w.as(S, role); await assert.rejects(w.db.query('select public.use_dealer_label_link($1)', [first.token]), /permission denied/); await assert.rejects(w.db.query('select * from public.dealer_label_links'), /permission denied/); }
  await w.raw("update public.dealer_label_links set expires_at=now()-interval '1 minute'");
  await w.as(S, 'service_role');
  assert.equal((await w.db.query('select public.use_dealer_label_link($1) as r', [first.token])).rows[0].r, null);
  // a sale from an ordinary seller can never get a dealer label link
  await w.raw('delete from public.dealer_profiles where user_id=$1', [S]);
  await w.as(S, 'service_role');
  await assert.rejects(w.db.query('select public.issue_dealer_label_link($1)', [purchaseId]), /not from a managed account/);
});

test('DEALER PAYOUT: paid when tracking says delivered, 3 days over $1,000 or sooner if accepted, and everything that stops a payout still stops it', async () => {
  const w = await world();
  const CHECKS = JSON.stringify({certificate_matches: true, matches_photos: true, signature_ok: true});
  const tier = async (cents, pickup = false) => (await w.raw('select public.seller_payout_tier($1,$2,$3) as t', [S, cents, pickup])).rows[0].t;
  const due = async () => (await w.raw('select id from public.due_releases()')).rows.map(r => r.id);
  let n = 0;
  const deliver = async cents => {
    await w.sale(B1, {cents});
    const id = (await w.raw('select id from public.purchases where seller_id=$1 order by created_at desc limit 1', [S])).rows[0].id, track = 'FAST' + (++n);
    await w.as(S, 'service_role');
    await w.db.query('select public.record_shipment($1,$2,$3,$4,$5,$6)', [id, S, 'tx' + n, track, 'https://track.test/' + n, 'https://shippo.test/l.pdf']);
    await w.db.query("select public.update_tracking_status($1,'TRANSIT')", [track]);
    assert.equal((await due()).includes(id), false, 'never before delivery');
    await w.as(S, 'service_role');
    await w.db.query("select public.update_tracking_status($1,'DELIVERED')", [track]);
    return id;
  };
  // the same seller before joining waits like anyone else
  assert.equal((await tier(80000)).hold_hours, 168); assert.equal((await tier(80000)).managed, false);
  const before = await deliver(80000);
  assert.equal((await due()).includes(before), false);
  await w.raw("update public.purchases set escrow_status='refunded' where id=$1", [before]);
  await makeDealer(w);
  assert.deepEqual(await tier(100000), {tier: 'new', hold_hours: 0, early_release: true, managed: true}, 'the tier still says new, so the checkout risk score does not change');
  assert.equal((await tier(100001)).hold_hours, 72); assert.equal((await tier(250000, true)).hold_hours, 0, 'an inspected pickup is not held');
  const small = await deliver(80000);
  assert.deepEqual(await due(), [small], 'due at once');
  await w.as(B1); await w.db.query("select public.request_refund($1,'Not as described')", [small]);
  assert.deepEqual(await due(), [], 'an open refund request still pauses it');
  await w.raw("update public.refund_requests set status='denied' where purchase_id=$1", [small]);
  await w.raw('update public.profiles set payout_review=true where id=$1', [S]);
  assert.deepEqual(await due(), []); assert.equal((await tier(5000)).tier, 'flagged');
  await w.raw('update public.profiles set payout_review=false where id=$1', [S]);
  await w.raw('update public.purchases set review_hold=true where id=$1', [small]);
  assert.deepEqual(await due(), []);
  await w.raw("update public.purchases set review_hold=false, escrow_status='released' where id=$1", [small]);
  const large = await deliver(150000);
  assert.deepEqual(await due(), [], 'a large sale waits');
  await w.as(B1);
  assert.equal((await w.db.query('select public.accept_delivery($1,$2) as r', [large, CHECKS])).rows[0].r.released_early, true);
  assert.deepEqual(await due(), [large], 'unless the buyer accepts it');
  // leaving the program goes back to the ordinary wait
  await w.raw('update public.dealer_profiles set active=false where user_id=$1', [S]);
  assert.equal((await tier(80000)).managed, false); assert.ok((await tier(80000)).hold_hours >= 72);
  for (const role of ['anon', 'authenticated']) { await w.as(S, role); await assert.rejects(w.db.query('select public.seller_payout_tier($1,100)', [S]), /permission denied/); }
});

test('DEALER SALES: the operator list shows paid dealer orders, ship-from state and label link, and nobody else can read it', async () => {
  const w = await world();
  await makeDealer(w);
  await w.sale(B1);
  const purchaseId = (await w.raw('select id from public.purchases where seller_id=$1 order by created_at desc limit 1', [S])).rows[0].id;
  await w.as(B1); assert.equal((await w.db.query('select public.admin_dealer_sales() as r')).rows[0].r, null);
  await w.as(OP);
  let list = (await w.db.query('select public.admin_dealer_sales() as r')).rows[0].r;
  assert.equal(list.length, 1); assert.equal(list[0].purchase_id, purchaseId); assert.equal(list[0].has_ship_from, true); assert.equal(list[0].has_label_link, false); assert.equal(list[0].shipped_at, null);
  await w.raw('update public.profiles set shipping_address=null where id=$1', [S]);
  await w.as(OP); list = (await w.db.query('select public.admin_dealer_sales() as r')).rows[0].r;
  assert.equal(list[0].has_ship_from, false);
  assert.ok((await w.db.query('select public.admin_dealers() as r')).rows[0].r[0].ship_from === null);
  // the number for "Text label to dealer": their contact phone, or else the one on their account
  await w.raw("update public.dealer_profiles set contact_phone=null where user_id=$1", [S]);
  await w.raw("update public.profiles set phone_number='+17025550177' where id=$1", [S]);
  await w.as(OP); assert.equal((await w.db.query('select public.admin_dealer_sales() as r')).rows[0].r[0].contact_phone, '+17025550177');
});

test('DEALER ORDER ALERTS: a paid dealer order pushes and texts the operator and sits in their bell until the label is bought; ordinary sales and test orders do not', async () => {
  const w = await world();
  await w.raw("insert into vault.secrets(name,secret) values('push_trigger_secret','push-secret'),('sms_trigger_secret','sms-secret') on conflict (name) do update set secret=excluded.secret");
  await w.raw("insert into public.push_devices(user_id,platform,token) values($1,'ios','operator-device-token-0123456789abcdef0123')", [OP]);
  await w.raw("update public.profiles set sms_opt_in=true, phone_number='+15555550100' where id=$1", [OP]);
  const calls = async fn => (await w.raw('select url,body from net._http_calls where url like $1', ['%' + fn])).rows;
  const bell = async who => { await w.as(who); return (await w.db.query('select public.my_dealer_alerts() as r')).rows[0].r; };

  await w.sale(B1); // an ordinary seller: nothing for the operator
  assert.equal((await calls('send-push')).filter(c => c.body.user_id === OP).length, 0);
  assert.equal((await calls('send-sms')).filter(c => c.body.user_id === OP).length, 0);
  assert.deepEqual(await bell(OP), []);

  await w.raw("update public.purchases set shipped_at=now(), escrow_status='released'"); // the earlier ordinary order is complete
  await makeDealer(w);
  await w.sale(B2);
  const pushes = (await calls('send-push')).filter(c => c.body.user_id === OP), texts = (await calls('send-sms')).filter(c => c.body.user_id === OP);
  assert.equal(pushes.length, 1); assert.match(pushes[0].body.title, /buy the label/i); assert.equal(pushes[0].body.url, '/account/admin');
  assert.equal(texts.length, 1); assert.match(texts[0].body.body, /Buy the label: https:\/\/credabilia\.com\/account\/admin/); assert.match(texts[0].body.body, /Reply STOP/);

  let items = await bell(OP);
  assert.equal(items.length, 1); assert.equal(items[0].kind, 'admin_dealer_orders'); assert.equal(items[0].role, 'operator'); assert.equal(items[0].count, 1); assert.match(items[0].message, /^1 dealer order waiting for a label$/);
  assert.deepEqual(await bell(B1), [], 'only the operator sees it');

  const purchaseId = (await w.raw('select id from public.purchases where seller_id=$1 order by created_at desc limit 1', [S])).rows[0].id;
  await w.raw("update public.purchases set shipped_at=now() where id=$1", [purchaseId]);
  assert.deepEqual(await bell(OP), [], 'gone once the label is bought');

  await w.raw("update public.purchases set shipped_at=null, test_order=true where id=$1", [purchaseId]);
  assert.deepEqual(await bell(OP), [], 'a test order never shows');
});

test('DEALER HOME: the dealer summary lists what they must do and what sold, and never includes a buyer\'s details or test orders', async () => {
  const w = await world();
  await makeDealer(w);
  const draft = (await w.raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,'Draft jersey','A fictional signed jersey used only for testing.','Sports',100,'draft') returning id", [S])).rows[0].id;
  const live = await liveItem(w, S, 'Live helmet', 90000);
  const req = await askToBuy(w, live, B1);
  const home = async () => (await w.raw('select public.dealer_home($1) as r', [S])).rows[0].r;
  let h = await home();
  assert.equal(h.waiting_prices, 1); assert.equal(h.requests.length, 1); assert.equal(h.requests[0].token, await answerToken(w, req.id)); assert.equal(h.requests[0].title, 'Live helmet');
  assert.equal(h.live.length, 1); assert.equal(h.live[0].status, 'pending');
  assert.equal(h.sold.length, 0);
  await w.sale(B2);
  h = await home();
  assert.equal(h.sold.length, 1); assert.equal(h.sold[0].paid_out, false); assert.equal(h.sold[0].label_token, null);
  assert.equal(h.sold[0].you_receive_cents, h.sold[0].price_cents - (await w.raw('select platform_fee_cents f from public.purchases where seller_id=$1', [S])).rows[0].f);
  const json = JSON.stringify(h);
  assert.ok(!json.includes('Springfield') && !json.includes('Jamie Buyer') && !json.includes('buyer1@'), 'no buyer details');
  await w.raw('update public.purchases set test_order=true');
  assert.equal((await home()).sold.length, 0, 'test orders are left out');
  // only the service role can call it
  await w.as(S); await assert.rejects(w.db.query('select public.dealer_home($1)', [S]), /permission denied/);
  void draft;
});

test('STORE PAGE BADGE: get_storefront says whether the store belongs to a Trusted dealer, and the store page shows the badge', async () => {
  const w = await world();
  await w.raw("update public.profiles set slug='sam-cards' where id=$1", [S]);
  const store = async () => (await w.raw("select public.get_storefront('sam-cards') as r")).rows[0].r;
  assert.equal((await store()).trusted_dealer, false);
  await makeDealer(w);
  assert.equal((await store()).trusted_dealer, true);
  const page = await readFile(new URL('../src/Storefront.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('store.trusted_dealer && <DealerBadge'));
});

test('DEALER MESSAGE RELAY: a buyer\'s message to a dealer alerts the operator (not the dealer), sits in the bell until answered, and the operator\'s answer goes out on the dealer\'s side', async () => {
  const w = await world();
  await w.raw("insert into vault.secrets(name,secret) values('push_trigger_secret','push-secret'),('sms_trigger_secret','sms-secret'),('klaviyo_private_api_key','k') on conflict (name) do update set secret=excluded.secret");
  await w.raw("insert into public.push_devices(user_id,platform,token) values($1,'ios','operator-device-token-0123456789abcdef0123'),($2,'ios','dealer-device-token-0123456789abcdef01234'),($3,'ios','buyer-device-token-0123456789abcdef0123456')", [OP, S, B1]);
  await makeDealer(w);
  const item = await liveItem(w, S, 'Signed helmet', 90000);
  const conv = (await w.raw('insert into public.conversations(listing_id,buyer_id,seller_id) values($1,$2,$3) returning id', [item, B1, S])).rows[0].id;
  const calls = async () => (await w.raw('select url,body from net._http_calls')).rows;
  await w.as(B1);
  await w.db.query('select public.send_message($1,$2)', [conv, 'Is the signature on the front or the back?']);
  const after = await calls();
  assert.ok(after.some(c => JSON.stringify(c.body).includes('Admin Alert: Dealer Message')), 'operator email alert');
  assert.ok(after.some(c => c.url.endsWith('send-push') && c.body.user_id === OP && /Dealer message/.test(c.body.title)), 'operator push');
  assert.ok(!after.some(c => c.url.endsWith('send-push') && c.body.user_id === S), 'the dealer is not pushed');
  assert.ok(!after.some(c => JSON.stringify(c.body).includes('"New Message"') && JSON.stringify(c.body).includes('Signed helmet')), 'the dealer gets no New Message email');
  // bell + list
  await w.as(OP);
  const bell = (await w.db.query('select public.my_dealer_alerts() as r')).rows[0].r;
  assert.ok(bell.some(b => b.kind === 'admin_dealer_messages' && b.count === 1 && /1 dealer message waiting for an answer/.test(b.message)));
  const list = (await w.db.query('select public.admin_dealer_messages() as r')).rows[0].r;
  assert.equal(list.length, 1); assert.equal(list[0].title, 'Signed helmet'); assert.equal(list[0].dealer, "Sam's Sports Cards"); assert.equal(list[0].last_message, 'Is the signature on the front or the back?');
  await w.as(B1); await assert.rejects(w.db.query('select public.admin_dealer_messages()'), /Only an operator/);
  await assert.rejects(w.db.query('select public.admin_dealer_reply($1,$2)', [conv, 'hi']), /Only an operator/);
  // reply
  await w.as(OP);
  const reply = (await w.db.query('select public.admin_dealer_reply($1,$2) as r', [conv, 'The front, under the number.'])).rows[0].r;
  assert.equal(reply.body, "Credabilia, on behalf of Sam's Sports Cards: The front, under the number.");
  const last = (await w.raw('select sender_id, body from public.messages where conversation_id=$1 order by created_at desc, id limit 1', [conv])).rows[0];
  assert.equal(last.sender_id, S);
  assert.ok((await calls()).some(c => c.url.endsWith('send-push') && c.body.user_id === B1), 'the buyer is notified');
  await w.as(OP);
  assert.deepEqual((await w.db.query('select public.admin_dealer_messages() as r')).rows[0].r, [], 'answered, so it leaves the list');
  assert.ok(!(await w.db.query('select public.my_dealer_alerts() as r')).rows[0].r.some(b => b.kind === 'admin_dealer_messages'));
  // an ordinary seller's conversation is untouched by all of this
  await w.raw("delete from public.dealer_profiles where user_id=$1", [S]);
  await w.as(B1);
  await w.db.query('select public.send_message($1,$2)', [conv, 'Still there?']);
  await w.as(OP);
  assert.deepEqual((await w.db.query('select public.admin_dealer_messages() as r')).rows[0].r, []);
});

test('DEALER SELF-SERVICE: signed-in dealer summary, agreement, own price link, leaving the program, and the emailed payout link', async () => {
  const w = await world();
  await w.raw("insert into vault.secrets(name,secret) values('klaviyo_private_api_key','k') on conflict (name) do update set secret=excluded.secret");
  await makeDealer(w);
  await w.raw("update public.dealer_profiles set contact_email='sam@example.test' where user_id=$1", [S]);
  // everyone else gets nothing
  await w.as(B1); assert.equal((await w.db.query('select public.my_dealer_home() as r')).rows[0].r, null);
  await assert.rejects(w.db.query('select public.my_dealer_price_link($1)', ['a'.repeat(64)]), /Only a managed account/);
  await assert.rejects(w.db.query('select public.my_dealer_leave()'), /Only a managed account/);
  // the dealer
  await w.as(S);
  let home = (await w.db.query('select public.my_dealer_home() as r')).rows[0].r;
  assert.equal(home.business_name, "Sam's Sports Cards"); assert.equal(home.fee_bps, 1500); assert.equal(home.agreement_accepted, false); assert.ok(Array.isArray(home.sold));
  await w.db.query('select public.my_accept_dealer_agreement()');
  home = (await w.db.query('select public.my_dealer_home() as r')).rows[0].r; assert.equal(home.agreement_accepted, true);
  await assert.rejects(w.db.query('select public.my_dealer_price_link($1)', ['not-a-hash']), /Invalid request/);
  await w.raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,'Draft','A fictional signed jersey used only for testing.','Sports',100,'draft')", [S]);
  await w.as(S);
  await w.db.query('select public.my_dealer_price_link($1)', ['b'.repeat(64)]);
  // not callable by anyone but the service role
  await assert.rejects(w.db.query('select public.email_dealer_payout_link($1,$2)', [S, 'https://credabilia.com/dealer/payouts/x']), /permission denied/);
  await assert.rejects(w.db.query('select public.accept_dealer_agreement($1)', [S]), /permission denied/);
  // emailed payout link (service role)
  await w.as(OP, 'service_role');
  await w.db.query('select public.email_dealer_payout_link($1,$2)', [S, 'https://credabilia.com/dealer/payouts/TESTTOKEN']);
  const sent = (await w.raw('select body from net._http_calls')).rows.map(r => JSON.stringify(r.body));
  assert.ok(sent.some(b => b.includes('Dealer Payout Link') && b.includes('/dealer/payouts/TESTTOKEN') && b.includes('sam@example.test')));
  // leaving
  await w.as(S);
  await w.db.query('select public.my_dealer_leave()');
  assert.equal((await w.db.query('select public.my_dealer_home() as r')).rows[0].r, null);
  assert.equal((await w.raw('select active from public.dealer_profiles where user_id=$1', [S])).rows[0].active, false);
});

test('OPEN ORDERS: an account is not switched either way, or deleted, while an order is open', async () => {
  const w = await world();
  await w.sale(B1);
  await assert.rejects(makeDealer(w), /has open orders/);
  await w.as(S);
  await assert.rejects(w.db.query('select public.delete_my_account()'), /open orders|active listings/);
  await w.raw("update public.purchases set escrow_status='released'");
  await makeDealer(w);
  await w.sale(B2);
  await w.as(S);
  await assert.rejects(w.db.query('select public.my_dealer_leave()'), /open orders are complete/);
  await w.raw("update public.purchases set escrow_status='released'");
  await w.as(S);
  await w.db.query('select public.my_dealer_leave()');
  assert.equal((await w.raw('select active from public.dealer_profiles where user_id=$1', [S])).rows[0].active, false);
});

test('HANDLED REQUEST: needs an account, uses the account email, keeps one open request, and only an operator can read or close it', async () => {
  const w = await world();
  const send = (name, items = 'Signed baseballs') => w.db.query('select public.submit_handled_request($1,$2,$3,$4,$5)', [name, '555-0100', '', items, '11-50']);
  await w.as('', 'anon');
  await assert.rejects(send('Stranger'), /permission denied/);
  await w.as(B1);
  await assert.rejects(send('Jamie', ' '), /what you want to sell/);
  await send('Jamie');
  await send('Jamie', 'Signed jerseys'); // sending again updates the waiting request
  await assert.rejects(w.db.query('select * from public.handled_requests'), /permission denied/);
  await assert.rejects(w.db.query('select public.admin_handled_requests()'), /Only an operator/);
  await w.as(OP);
  const list = (await w.db.query('select public.admin_handled_requests() as r')).rows[0].r;
  assert.equal(list.length, 1);
  assert.equal(list[0].email, 'buyer1@example.test');
  assert.equal(list[0].items, 'Signed jerseys');
  await w.db.query('select public.admin_close_handled_request($1,$2)', [list[0].id, 'declined']);
  assert.deepEqual((await w.db.query('select public.admin_handled_requests() as r')).rows[0].r, []);
});

test('HANDLED UPLOAD: a member can only upload into their own intake folder; the first recorded file opens the request, the operator sees the files, and approving moves them into the new managed account', async () => {
  const w = await world();
  await w.raw("select vault.create_secret('test-key','klaviyo_private_api_key')");
  const mine = `intake/${B1}/abc-ball.jpg`, theirs = `intake/${B2}/x-ball.jpg`;
  const put = name => w.db.query("insert into storage.objects(bucket_id,name) values('dealer-uploads',$1)", [name]);
  const record = (path, name = 'ball.jpg', mime = 'image/jpeg') => w.db.query('select public.record_handled_intake_file($1,$2,$3,$4) as r', [path, name, mime, 1234]);
  await w.as('', 'anon');
  await assert.rejects(put(mine), /row-level security/);
  await w.as(B1);
  await assert.rejects(put(theirs), /row-level security/);                       // someone else's folder
  await assert.rejects(put(`${B1}/op/evil.jpg`), /row-level security/);           // a dealer's own folder
  await assert.rejects(record(mine), /did not arrive/);                           // recorded before it was uploaded
  await put(mine);
  await assert.rejects(record(theirs), /Invalid request/);
  await assert.rejects(record(mine, 'ball.exe', 'application/x-msdownload'), /Photos, PDFs and spreadsheets only/);
  const first = (await record(mine)).rows[0].r;
  assert.equal(first.files, 1);
  await put(`intake/${B1}/def-notes.txt`);
  const second = (await record(`intake/${B1}/def-notes.txt`, 'notes.txt', 'text/plain')).rows[0].r;
  assert.equal(second.request_id, first.request_id); assert.equal(second.files, 2);
  const mine2 = (await w.db.query('select public.my_handled_request() as r')).rows[0].r;
  assert.equal(mine2.status, 'new'); assert.equal(mine2.files, 2);
  await assert.rejects(w.db.query('select * from public.handled_intake_files'), /permission denied/);
  // The operator sees the files and cannot approve before the managed account exists.
  await w.as(OP);
  const list = (await w.db.query('select public.admin_handled_requests() as r')).rows[0].r;
  assert.equal(list.length, 1); assert.equal(list[0].email, 'buyer1@example.test'); assert.equal(list[0].files.length, 2); assert.equal(list[0].files[0].storage_path, mine);
  await assert.rejects(w.db.query('select public.admin_close_handled_request($1,$2)', [list[0].id, 'approved']), /Make the managed account first/);
  await w.as(OP, 'service_role');
  await w.db.query("select public.create_dealer($1,'Jamie Cards','buyer1@example.test',null,1500)", [B1]);
  await w.as(OP);
  await w.db.query('select public.admin_close_handled_request($1,$2)', [list[0].id, 'approved']);
  const adopted = (await w.raw('select storage_path,file_name,mime_type,size_bytes,link_id from public.dealer_uploads where dealer_id=$1 order by created_at', [B1])).rows;
  assert.deepEqual(adopted.map(r => r.storage_path), [mine, `intake/${B1}/def-notes.txt`]);
  assert.equal(Number(adopted[0].size_bytes), 1234); assert.equal(adopted[0].link_id, null);
  assert.deepEqual((await w.db.query('select public.admin_handled_requests() as r')).rows[0].r, []);
  assert.ok((await sentEvents(w)).some(e => e.includes('Managed Approved') && e.includes('buyer1@example.test')));
  // Now a managed account: the public uploader sends them to their own page instead.
  await w.as(B1);
  assert.equal((await w.db.query('select public.my_handled_request() as r')).rows[0].r.status, 'approved');
  await put(`intake/${B1}/ghi-more.jpg`);
  await assert.rejects(record(`intake/${B1}/ghi-more.jpg`), /already Managed/);
  // The price link email goes to the dealer with the link, and is only for the server.
  await assert.rejects(w.db.query("select public.email_dealer_price_link($1,'https://credabilia.com/dealer/prices/tok')", [B1]), /permission denied/);
  await w.as(OP, 'service_role');
  await w.db.query("select public.email_dealer_price_link($1,'https://credabilia.com/dealer/prices/tok')", [B1]);
  assert.ok((await sentEvents(w)).some(e => e.includes('Dealer Price Link') && e.includes('/dealer/prices/tok')));
});


test('DEALER ITEMS: the sorter saves groups of a dealer\'s own photos with their certificates, the operator fixes them and makes a draft, the price page shows the certificate, and a wrong certificate goes back to the operator', async () => {
  const w = await world();
  await w.raw("insert into vault.secrets(name,secret) values('push_trigger_secret','push-secret') on conflict (name) do update set secret=excluded.secret");
  await w.raw("insert into public.push_devices(user_id,platform,token) values($1,'ios','operator-device-token-0123456789abcdef0123')", [OP]);
  await makeDealer(w);
  await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [S, await sha('t-items-' + 'x'.repeat(40))]);
  const link = (await w.db.query('select public.use_dealer_link($1) as r', [await sha('t-items-' + 'x'.repeat(40))])).rows[0].r;
  const up = async (name, mime = 'image/jpeg') => { await w.db.query('select public.record_dealer_upload($1,$2,$3,$4,$5)', [link.link_id, `${S}/${link.link_id}/${name}`, name, mime, 1000]); return (await w.raw('select id from public.dealer_uploads where file_name=$1', [name])).rows[0].id; };
  const ball1 = await up('1-ball.jpg'), ball2 = await up('2-ball-back.jpg'), coa = await up('3-coa.jpg'), bat = await up('4-bat.jpg'), sheet = await up('5-list.csv', 'text/csv');
  // someone else's upload can never be claimed into this dealer's item
  await makeDealer(w, B1); await w.as(S, 'service_role');
  await w.db.query('select public.issue_dealer_link($1,$2,365)', [B1, await sha('t-other-' + 'x'.repeat(40))]);
  const otherLink = (await w.db.query('select public.use_dealer_link($1) as r', [await sha('t-other-' + 'x'.repeat(40))])).rows[0].r;
  await w.db.query('select public.record_dealer_upload($1,$2,$3,$4,$5)', [otherLink.link_id, `${B1}/${otherLink.link_id}/x.jpg`, 'x.jpg', 'image/jpeg', 1000]);
  const foreign = (await w.raw("select id from public.dealer_uploads where file_name='x.jpg'")).rows[0].id;

  await w.as(S, 'service_role');
  const forSort = (await w.db.query('select public.admin_dealer_items_for_sort($1) as r', [S])).rows[0].r;
  assert.deepEqual(forSort.map(u => u.file_name), ['1-ball.jpg', '2-ball-back.jpg', '3-coa.jpg', '4-bat.jpg'], 'photos only, in order');
  const saved = (await w.db.query('select public.save_dealer_items($1,$2) as r', [S, JSON.stringify([
    {title: 'Signed baseball', description: 'A fictional signed baseball used only for testing.', category: 'Sports', signer: 'Test Player', issuer: 'psa', certificate_number: '0012345', photo_ids: [ball1, ball2, foreign, sheet], certificate_id: coa},
    {title: 'Bat', photo_ids: [bat], certificate_id: null, category: 'Nope'},
    {title: 'Nothing real', photo_ids: [foreign], certificate_id: foreign},
  ])])).rows[0].r;
  assert.deepEqual(saved, {saved: 2}, 'a group made only of someone else\'s photos is dropped');
  await w.as(OP);
  let view = (await w.db.query('select public.admin_dealer_items($1) as r', [S])).rows[0].r;
  assert.equal(view.items.length, 2); assert.deepEqual(view.unassigned, []);
  const first = view.items[0];
  assert.deepEqual(first.photos.map(p => p.id), [ball1, ball2], 'the foreign photo and the spreadsheet were dropped');
  assert.equal(first.certificate.id, coa); assert.equal(first.certificate_number, '0012345'); assert.equal(first.issuer, 'psa');
  assert.equal(view.items[1].category, null, 'an unknown category is left blank');
  assert.equal((await w.raw('select count(*)::int as n from public.dealer_items where dealer_id=$1', [B1])).rows[0].n, 0);
  // a member can see nothing and change nothing
  await w.as(B2);
  await assert.rejects(w.db.query('select public.admin_dealer_items($1)', [S]), /operator/);
  await assert.rejects(w.db.query('select public.admin_update_dealer_item($1,$2)', [first.id, '{"title":"hacked"}']), /operator/);
  await assert.rejects(w.db.query('select public.save_dealer_items($1,$2)', [S, '[]']), /permission denied/);
  // the operator moves the certificate, removes a photo, builds a group from a leftover, and skips one
  await w.as(OP);
  await w.db.query('select public.admin_update_dealer_item($1,$2)', [first.id, JSON.stringify({certificate_id: ball2, title: 'Signed baseball, corrected'})]);
  view = (await w.db.query('select public.admin_dealer_items($1) as r', [S])).rows[0].r;
  assert.deepEqual(view.items[0].photos.map(p => p.id), [ball1]); assert.equal(view.items[0].certificate.id, ball2); assert.equal(view.items[0].title, 'Signed baseball, corrected');
  assert.deepEqual(view.unassigned.map(u => u.id), [coa], 'the old certificate photo is loose again');
  await w.db.query('select public.admin_update_dealer_item($1,$2)', [view.items[1].id, '{"status":"skipped"}']);
  view = (await w.db.query('select public.admin_dealer_items($1) as r', [S])).rows[0].r;
  assert.deepEqual(view.unassigned.map(u => u.id).sort(), [coa, bat].sort(), 'a skipped group frees its photos');
  const added = (await w.db.query('select public.admin_add_dealer_item($1,$2) as id', [S, JSON.stringify([bat, foreign])])).rows[0].id;
  await assert.rejects(w.db.query('select public.admin_add_dealer_item($1,$2)', [S, JSON.stringify([foreign])]), /at least one photo/);
  await w.db.query('select public.admin_update_dealer_item($1,$2)', [first.id, JSON.stringify({certificate_id: coa, photo_ids: [ball1, ball2]})]);
  // only the service makes the draft, and the certificate must be complete
  await assert.rejects(w.db.query("select public.admin_create_dealer_draft($1,'Signed baseball','A fictional signed baseball used only for testing.','Sports','psa','0012345',null,$2)", [first.id, JSON.stringify([{path: S + '/a.jpg', kind: 'item'}])]), /permission denied/);
  await w.as(S, 'service_role');
  const draft = (a, b) => w.db.query('select public.admin_create_dealer_draft($1,$2,$3,$4,$5,$6,$7,$8) as r', [first.id, 'Signed baseball', 'A fictional signed baseball used only for testing.', 'Sports', ...a, JSON.stringify(b)]);
  await assert.rejects(draft(['psa', null, null], [{path: S + '/a.jpg', kind: 'item'}]), /certificate number/);
  await assert.rejects(draft(['other', '77', null], [{path: S + '/a.jpg', kind: 'item'}]), /company/);
  await assert.rejects(draft(['psa', '0012345', null], [{path: B1 + '/a.jpg', kind: 'item'}]), /folder/);
  await assert.rejects(draft(['psa', '0012345', null], []), /at least one photo/);
  const made = (await draft(['psa', '0012345', null], [{path: S + '/a.jpg', kind: 'item'}, {path: S + '/b.jpg', kind: 'item'}, {path: S + '/c.jpg', kind: 'certificate'}])).rows[0].r;
  const listing = (await w.raw('select status,price_cents,certificate_issuer,certificate_number,seller_id from public.listings where id=$1', [made.listing_id])).rows[0];
  assert.equal(listing.status, 'draft'); assert.equal(Number(listing.price_cents), 100); assert.equal(listing.certificate_issuer, 'psa'); assert.equal(listing.certificate_number, '0012345'); assert.equal(listing.seller_id, S);
  assert.deepEqual((await w.raw('select kind,position from public.listing_media where listing_id=$1 order by position', [made.listing_id])).rows.map(r => [r.kind, r.position]), [['item', 0], ['item', 1], ['certificate', 2]]);
  assert.deepEqual((await w.raw('select file_name,status from public.dealer_uploads where id = any($1) order by file_name', [[ball1, ball2, coa]])).rows.map(r => r.status), ['imported', 'imported', 'imported']);
  await assert.rejects(draft(['psa', '0012345', null], [{path: S + '/a.jpg', kind: 'item'}]), /already has a listing/);
  // a brand-name issuer we do not know becomes "other" with the name as the company; "none" means no certificate
  await assert.rejects(w.db.query("select public.admin_create_dealer_draft($1,'Signed bat','A fictional signed bat used only for testing.','Sports','Some Local Shop',null,null,$2)", [added, JSON.stringify([{path: S + '/d.jpg', kind: 'item'}])]), /certificate number/);
  await w.db.query("select public.admin_create_dealer_draft($1,'Signed bat','A fictional signed bat used only for testing.','Sports','Some Local Shop','LS-9',null,$2)", [added, JSON.stringify([{path: S + '/d.jpg', kind: 'item'}])]);
  const batRow = (await w.raw('select certificate_issuer,certificate_number,certificate_company from public.listings where seller_id=$1 and title=$2', [S, 'Signed bat'])).rows[0];
  assert.deepEqual(batRow, {certificate_issuer: 'other', certificate_number: 'LS-9', certificate_company: 'Some Local Shop'});
  await w.as(OP);
  const plain = (await w.db.query('select public.admin_add_dealer_item($1,$2) as id', [S, JSON.stringify([coa])])).rows[0].id;
  await w.as(S, 'service_role');
  await w.db.query("select public.admin_create_dealer_draft($1,'Plain photo','A fictional unsigned photo used only for testing.','Sports','none',null,null,$2)", [plain, JSON.stringify([{path: S + '/e.jpg', kind: 'item'}])]);
  assert.deepEqual((await w.raw('select certificate_issuer,certificate_number from public.listings where seller_id=$1 and title=$2', [S, 'Plain photo'])).rows[0], {certificate_issuer: null, certificate_number: null});
  // the price page shows the certificate, and a flag takes the item off it and tells the operators
  await w.db.query('select public.issue_dealer_price_link($1,$2,7)', [S, await sha('pl')]);
  let page = (await w.db.query('select public.use_dealer_price_link($1) as r', [await sha('pl')])).rows[0].r;
  const shown = page.items.find(i => i.id === made.listing_id);
  assert.equal(shown.certificate_path, S + '/c.jpg'); assert.equal(shown.certificate_issuer, 'psa'); assert.equal(shown.certificate_number, '0012345');
  await w.db.query('select public.dealer_flag_item($1,$2,$3)', [await sha('pl'), made.listing_id, 'That COA belongs to the bat.']);
  page = (await w.db.query('select public.use_dealer_price_link($1) as r', [await sha('pl')])).rows[0].r;
  assert.ok(!page.items.some(i => i.id === made.listing_id), 'a flagged item leaves the price page');
  await assert.rejects(w.db.query('select public.dealer_flag_item($1,$2,$3)', [await sha('nope'), made.listing_id, 'x']), /expired/);
  await w.as(OP);
  view = (await w.db.query('select public.admin_dealer_items($1) as r', [S])).rows[0].r;
  const flagged = view.items.find(i => i.id === first.id);
  assert.equal(flagged.status, 'drafted'); assert.ok(flagged.flagged_at); assert.equal(flagged.flag_note, 'That COA belongs to the bat.');
  assert.ok((await w.raw("select 1 from net._http_calls where url like '%send-push' and body->>'user_id'=$1 and body->>'title' like 'Wrong certificate%'", [OP])).rows.length, 'the operator is told');
  await w.db.query('select public.admin_update_dealer_item($1,$2)', [first.id, '{"clear_flag":true}']);
  await w.as(S, 'service_role');
  page = (await w.db.query('select public.use_dealer_price_link($1) as r', [await sha('pl')])).rows[0].r;
  assert.ok(page.items.some(i => i.id === made.listing_id), 'cleared, it is back on the price page');
});
