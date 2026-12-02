import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {bioProblem, BIO_MAX, routeFromPath, accountPath, profilePath, avatarPublicUrl, avatarInitial, ACCOUNT_PAGES} from '../src/profileRules.js';

const SELLER = '11111111-1111-4111-8111-1111111111aa', BUYER = '22222222-2222-4222-8222-2222222222bb', ADMIN = '33333333-3333-4333-8333-3333333333cc';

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
  for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule/.test(text)) continue; await db.exec(text); }
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now())', [SELLER, 'seller@example.test', BUYER, 'buyer@example.test', ADMIN, 'admin@example.test']);
  await db.query('insert into public.operators(user_id) values($1)', [ADMIN]);
  const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); };
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  return {db, as, raw};
}

const SAMPLES = ['I sell cars and love 90s baseball cards.', 'Collecting since 1986. Jerseys and signed balls.', 'Find me at www.example.com', 'mycards.shop is my store', 'email me bob@example.org', 'follow @bobcards',
  'call 702 555 0123 now', 'DM me on Instagram', 'pay by venmo', 'Whatsapp me', 'Cards from 1986-1991 mostly', 'I love the hunt. Ask me about vintage pennants!', 'x'.repeat(301)];

test('every account gets a profile link of its own, automatically', async () => {
  const {db, as, raw} = await setup();
  try {
    const rows = (await raw('select id,slug from public.profiles order by created_at')).rows;
    assert.equal(rows.length, 3);
    for (const row of rows) assert.match(row.slug, /^member-[0-9a-f]{6}$/);
    assert.equal(new Set(rows.map(r => r.slug)).size, 3, 'no two members share a link');
    // a seller can still choose a store name, but the page names of the app are never available
    await as(SELLER);
    await assert.rejects(db.query("select public.update_store_slug('account')"), /reserved/);
    await assert.rejects(db.query("select public.update_store_slug('profile')"), /reserved/);
    await assert.rejects(db.query("select public.update_store_slug('settings')"), /reserved/);
    await db.query("select public.update_store_slug('kings-cards')");
    assert.equal((await raw('select slug from public.profiles where id=$1', [SELLER])).rows[0].slug, 'kings-cards');
    // an account that already existed without a link is given one when the migration runs again on old data
    await raw('update public.profiles set slug=null where id=$1', [BUYER]);
    await raw('update public.profiles set slug=public.next_member_slug() where slug is null');
    assert.match((await raw('select slug from public.profiles where id=$1', [BUYER])).rows[0].slug, /^member-/);
  } finally { await db.close(); }
});

test('the bio rules are the same in the database and in the app', async () => {
  const {db, raw} = await setup();
  try {
    for (const text of SAMPLES) {
      const sql = (await raw('select public.profile_bio_problem($1) as p', [text])).rows[0].p;
      assert.equal(sql === null, bioProblem(text) === null, `database and app agree about: ${text.slice(0, 40)}`);
    }
    assert.equal(bioProblem(SAMPLES[0]), null);
    assert.equal(bioProblem(SAMPLES[1]), null, 'a year is not a phone number');
    assert.equal(bioProblem(SAMPLES[10]), null, 'a range of years is not a phone number');
    assert.equal(bioProblem(SAMPLES[11]), null);
    for (const index of [2, 3, 4, 5, 6, 7, 8, 9, 12]) assert.notEqual(bioProblem(SAMPLES[index]), null, SAMPLES[index].slice(0, 30));
    assert.equal(BIO_MAX, 300);
  } finally { await db.close(); }
});

test('name, bio and photo: who may change what', async () => {
  const {db, as, raw} = await setup();
  try {
    await as(BUYER);
    await db.query("select public.update_profile_details('  Blair B.  ', '  Nurse by day. I love vintage pennants.  ')");
    let mine = (await raw('select display_name,bio from public.profiles where id=$1', [BUYER])).rows[0];
    assert.deepEqual(mine, {display_name: 'Blair B.', bio: 'Nurse by day. I love vintage pennants.'});
    await assert.rejects(db.query("select public.update_profile_details('Blair', 'visit www.example.com')"), /out of your bio/);
    await assert.rejects(db.query("select public.update_profile_details('', 'hello')"), /display name/);
    await db.query("select public.update_profile_details('Blair B.', '   ')");
    assert.equal((await raw('select bio from public.profiles where id=$1', [BUYER])).rows[0].bio, null, 'a blank bio is stored as no bio');
    // anon can do nothing
    await as(null, 'anon');
    await assert.rejects(db.query("select public.update_profile_details('x','y')"), /permission denied/);

    // photos: only your own folder, only a jpeg path, and the app checks the bucket's rules too
    await as(BUYER);
    const mineJpg = BUYER + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
    await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [mineJpg]);
    await assert.rejects(db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [SELLER + '/aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb.jpg']), /row-level security/);
    await assert.rejects(db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [BUYER + '/photo.png']), /row-level security/);
    await db.query('select public.set_profile_avatar($1)', [mineJpg]);
    assert.equal((await raw('select avatar_path from public.profiles where id=$1', [BUYER])).rows[0].avatar_path, mineJpg);
    await assert.rejects(db.query('select public.set_profile_avatar($1)', [SELLER + '/aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb.jpg']), /cannot be used/);
    await assert.rejects(db.query("select public.set_profile_avatar('../../etc/passwd')"), /cannot be used/);
    assert.equal((await db.query('select public.clear_profile_avatar() as old')).rows[0].old, mineJpg, 'the app learns which file to remove');
    assert.equal((await raw('select avatar_path from public.profiles where id=$1', [BUYER])).rows[0].avatar_path, null);
    // the bucket is public and small
    const bucket = (await raw("select public,file_size_limit,allowed_mime_types from storage.buckets where id='avatars'")).rows[0];
    assert.deepEqual([bucket.public, Number(bucket.file_size_limit), bucket.allowed_mime_types], [true, 1048576, ['image/jpeg']]);
  } finally { await db.close(); }
});

test('the public page shows the profile, hides deleted and banned accounts, and the operator can take a photo and bio down', async () => {
  const {db, as, raw} = await setup();
  try {
    const slug = (await raw('select slug from public.profiles where id=$1', [BUYER])).rows[0].slug;
    await as(BUYER);
    await db.query("select public.update_profile_details('Blair B.', 'Nurse. I love vintage pennants.')");
    const photo = BUYER + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg';
    await db.query("insert into storage.objects(bucket_id,name) values('avatars',$1)", [photo]);
    await db.query('select public.set_profile_avatar($1)', [photo]);
    await as(null, 'anon');
    const page = (await db.query('select public.get_storefront($1) as s', [slug])).rows[0].s;
    assert.equal(page.display_name, 'Blair B.'); assert.equal(page.bio, 'Nurse. I love vintage pennants.'); assert.equal(page.avatar_path, photo);
    assert.equal(page.id, BUYER); assert.deepEqual(page.listings, []);
    for (const secret of ['email', 'shipping_address', 'phone_number', 'stripe_account_id']) assert.ok(!(secret in page), secret + ' is never public');
    // the operator can clear it; nobody else can
    await as(SELLER);
    await assert.rejects(db.query('select public.admin_clear_profile_content($1)', [BUYER]), /Not authorized/);
    await as(ADMIN);
    await db.query('select public.admin_clear_profile_content($1)', [BUYER]);
    await as(null, 'anon');
    const cleared = (await db.query('select public.get_storefront($1) as s', [slug])).rows[0].s;
    assert.equal(cleared.bio, null); assert.equal(cleared.avatar_path, null);
    // banned: the page is gone
    await raw('update public.profiles set banned_at=now() where id=$1', [BUYER]);
    await as(null, 'anon');
    assert.equal((await db.query('select public.get_storefront($1) as s', [slug])).rows[0].s, null);
    await raw('update public.profiles set banned_at=null where id=$1', [BUYER]);
    // deleted: bio and photo are wiped and the page is gone
    await as(BUYER);
    await db.query("select public.update_profile_details('Blair B.', 'Still here')");
    await raw("update public.profiles set deleted_at=now() where id=$1", [BUYER]);
    assert.equal((await raw('select bio from public.profiles where id=$1', [BUYER])).rows[0].bio, null);
    await as(null, 'anon');
    assert.equal((await db.query('select public.get_storefront($1) as s', [slug])).rows[0].s, null);
  } finally { await db.close(); }
});

test('messages and item lists carry the other person\'s page address', async () => {
  const {db, as, raw} = await setup();
  try {
    await as(SELLER);
    await db.query("select public.update_profile_details('Sam Seller', 'Sells cards')");
    const path = SELLER + '/aaaaaaaa-aaaa-4aaa-8aaa-000000000001.png';
    await raw("insert into storage.objects(bucket_id,name) values('listing-media',$1)", [path]);
    await as(SELLER);
    const listingId = (await db.query("select public.create_listing_with_details('Fictional signed card','A fictional description for testing.','Sports',5000,'',null,null,null,$1,'{}','[]',8,8,6,4,false,'fixed',null,null,null,false,null,false,null) as id", [JSON.stringify([{path, kind: 'item'}])])).rows[0].id;
    const sellerSlug = (await raw('select slug from public.profiles where id=$1', [SELLER])).rows[0].slug;
    const buyerSlug = (await raw('select slug from public.profiles where id=$1', [BUYER])).rows[0].slug;
    await as(BUYER);
    const conv = (await db.query('select public.get_or_create_conversation($1) as c', [listingId])).rows[0].c;
    const asBuyer = (await db.query('select public.list_conversations() as l')).rows[0].l.find(c => c.id === conv.id);
    assert.equal(asBuyer.counterparty_slug, sellerSlug); assert.equal(asBuyer.counterparty_name, 'Sam Seller'); assert.equal(asBuyer.counterparty_avatar_path, null);
    await db.query("select public.send_message($1,'hello')", [conv.id]);
    await as(SELLER);
    const asSeller = (await db.query('select public.list_conversations() as l')).rows[0].l.find(c => c.id === conv.id);
    assert.equal(asSeller.counterparty_slug, buyerSlug);
    await as(BUYER);
    const browse = (await db.query('select public.browse_listings_with_certificates() as l')).rows[0].l.find(item => item.id === listingId);
    assert.equal(browse.seller_slug, sellerSlug); assert.equal(browse.seller_avatar_path, null); assert.equal(browse.seller_name, 'Sam Seller');
  } finally { await db.close(); }
});

test('pages and addresses of the app', () => {
  assert.deepEqual(routeFromPath('/account'), {kind: 'account', page: 'dashboard'});
  assert.deepEqual(routeFromPath('/account/profile'), {kind: 'account', page: 'profile'});
  assert.deepEqual(routeFromPath('/account/admin'), {kind: 'account', page: 'admin'});
  assert.equal(routeFromPath('/account/nonsense'), null);
  assert.deepEqual(routeFromPath('/Kings-Cards'), {kind: 'profile', slug: 'kings-cards'});
  assert.deepEqual(routeFromPath('/member-a1b2c3/'), {kind: 'profile', slug: 'member-a1b2c3'});
  for (const path of ['/', '/item/abc', '/category/sports', '/terms', '/privacy', '/help', '/auth', '/podcast', '/podcast/some-episode', '/sell', '/kingdom']) assert.equal(routeFromPath(path), null, path);
  assert.equal(accountPath('payouts'), '/account/payouts'); assert.equal(accountPath('unknown'), '/account');
  assert.equal(profilePath('King'), '/king');
  assert.equal(avatarPublicUrl('https://x.supabase.co/', 'u/a.jpg'), 'https://x.supabase.co/storage/v1/object/public/avatars/u/a.jpg');
  assert.equal(avatarPublicUrl('https://x.supabase.co', null), null);
  assert.equal(avatarInitial('  blair'), 'B'); assert.equal(avatarInitial(''), 'C');
  assert.ok(ACCOUNT_PAGES.find(page => page.key === 'admin').operatorOnly);
});

test('the Account section\'s page tabs wrap instead of scrolling sideways, so Privacy and account (where Delete account is) is always visible on a phone', async () => {
  const {readFileSync} = await import('node:fs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.account-tabs\{[^}]*flex-wrap:wrap/);
  assert.doesNotMatch(css, /\.account-tabs\{[^}]*overflow-x:auto/);
});

test('on a phone the Account tabs are an even two-column grid', async () => {
  const {readFileSync} = await import('node:fs');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /@media\(max-width:600px\)\{\s*\.account-tabs\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.account-tabs a:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/);
});
