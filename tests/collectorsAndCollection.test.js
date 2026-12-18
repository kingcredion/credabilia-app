import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {createHandler as checkHandler} from '../supabase/functions/check-collection-item/handler.js';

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
  for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(text)) continue; await db.exec(text); }
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now())', [SELLER, 'seller@example.test', BUYER, 'buyer@example.test', ADMIN, 'admin@example.test']);
  await db.query('insert into public.operators(user_id) values($1)', [ADMIN]);
  const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); };
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  return {db, as, raw};
}


const photo = id => SELLER + '/' + id + '.jpg';
const PHOTO = '99999999-9999-4999-8999-999999999999';
const ids = {a:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', b:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'};

test('SEARCH: finds members by name or link, shows only public details, leaves out hidden, blocked, banned and yourself, and needs 2+ characters', async () => {
  const {db, as, raw} = await setup();
  try {
    await raw("update public.profiles set display_name='Alice Cards', slug='alice-cards' where id=$1", [SELLER]);
    await raw("update public.profiles set display_name='Bob Collector', slug='bobs-bin' where id=$1", [BUYER]);
    await raw("update public.profiles set display_name='Alicia Hidden', slug='alicia-h', hide_from_search=true where id=$1", [ADMIN]);
    await as(BUYER);
    const find = async q => (await db.query('select public.search_collectors($1) as r', [q])).rows[0].r;
    assert.deepEqual((await find('alic')).map(r => r.slug), ['alice-cards'], 'hidden member is not found');
    assert.deepEqual((await find('BINS')).map(r => r.slug), [], 'yourself is never listed');
    assert.deepEqual(await find('a'), [], 'one character is not enough');
    assert.deepEqual(Object.keys((await find('alice'))[0]).sort(), ['avatar_path','display_name','id','rating_avg','rating_count','slug','trusted_dealer']);
    assert.deepEqual(await find('%'), [], 'a wildcard is just text');
    // a block in either direction hides the member
    await raw('insert into public.blocks(blocker_id,blocked_id) values($1,$2)', [SELLER, BUYER]);
    assert.deepEqual(await find('alice'), []);
    await raw('delete from public.blocks');
    // banned and deleted accounts are gone
    await raw("update public.profiles set banned_at=now() where id=$1", [SELLER]);
    assert.deepEqual(await find('alice'), []);
    await raw("update public.profiles set banned_at=null where id=$1", [SELLER]);
    // the owner can hide themselves
    await as(SELLER); await db.query('select public.set_hide_from_search(true)');
    await as(BUYER); assert.deepEqual(await find('alice'), []);
    // signed-out visitors can search too
    await as(null, 'anon'); await raw("update public.profiles set hide_from_search=false where id=$1", [SELLER]); await as(null, 'anon');
    assert.deepEqual((await find('alice')).map(r => r.slug), ['alice-cards']);
    await assert.rejects(db.query('select public.set_hide_from_search(true)'), /permission denied/);
  } finally { await db.close(); }
});

test('COLLECTORS TAB: lists only members who set up a profile, sell or show a collection, with who you follow, and respects hidden, blocked and banned', async () => {
  const {db, as, raw} = await setup();
  try {
    await raw("update public.profiles set display_name='Alice Cards', slug='alice-cards' where id=$1", [SELLER]);
    await raw("update public.profiles set display_name='Bob Collector', slug='bobs-bin' where id=$1", [BUYER]);
    const list = async () => (await db.query('select public.browse_collectors() as r')).rows[0].r;
    const slugs = async () => (await list()).map(r => r.slug);
    await as(null, 'anon');
    assert.deepEqual(await list(), [], 'members who made nothing public are never listed');
    await raw("insert into public.collection_items(id,owner_id,title,photo_path,show_on_profile,check_status) values($1,$2,'Signed ball',$3,false,'ok')", [ids.a, SELLER, photo(PHOTO)]);
    assert.deepEqual(await slugs(), [], 'a private shelf does not count');
    await raw('update public.collection_items set show_on_profile=true, check_status=\'pending\'');
    assert.deepEqual(await slugs(), [], 'nor one that is still being checked');
    await raw("update public.collection_items set check_status='ok'");
    await as(null, 'anon');
    const [alice] = await list();
    assert.deepEqual(Object.keys(alice).sort(), ['avatar_path', 'bio', 'display_name', 'followers', 'id', 'is_following', 'items', 'push', 'rating_avg', 'rating_count', 'shown', 'slug', 'trusted_dealer'], 'public details only');
    assert.equal(alice.shown, 1); assert.equal(alice.items, 0); assert.equal(alice.is_following, false);
    await as(BUYER); await db.query('select public.follow_member($1)', [SELLER]);
    assert.equal((await list())[0].is_following, true); assert.equal((await list())[0].followers, 1);
    // a photo or a bio is enough, with nothing for sale; a blank bio is not
    await raw("update public.profiles set bio='  ' where id=$1", [BUYER]);
    await as(null, 'anon'); assert.deepEqual(await slugs(), ['alice-cards']);
    await raw("update public.profiles set bio='Baseball first' where id=$1", [BUYER]);
    await as(null, 'anon'); assert.deepEqual(await slugs(), ['alice-cards', 'bobs-bin']);
    await raw('update public.profiles set bio=null, avatar_path=$2 where id=$1', [BUYER, BUYER + '/p.jpg']);
    await as(null, 'anon'); assert.deepEqual(await slugs(), ['bobs-bin', 'alice-cards'], 'faces first');
    await raw('update public.profiles set avatar_path=null where id=$1', [BUYER]);
    await as(ADMIN); assert.equal((await list())[0].is_following, false, 'someone else\'s follow is not shown as yours');
    await as(SELLER); assert.deepEqual(await slugs(), [], 'yourself is not listed');
    await raw('insert into public.blocks(blocker_id,blocked_id) values($1,$2)', [SELLER, BUYER]);
    await as(BUYER); assert.deepEqual(await slugs(), []);
    await raw('delete from public.blocks'); await raw('update public.profiles set hide_from_search=true where id=$1', [SELLER]);
    await as(BUYER); assert.deepEqual(await slugs(), []);
    await raw('update public.profiles set hide_from_search=false, banned_at=now() where id=$1', [SELLER]);
    await as(BUYER); assert.deepEqual(await slugs(), []);
  } finally { await db.close(); }
});

test('COLLECTORS TAB: Discover has it for everyone, says what following does, and swaps out the item grid and filters', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8'), tab = await readFile(new URL('../src/Collectors.jsx', import.meta.url), 'utf8');
  assert.match(app, /<UsersRound size=\{14\}\/> Collectors<\/button>\{session && <button aria-pressed=\{collectionFilter === 'saved'\}/, 'only Saved needs an account');
  assert.match(app, /: showCollectors \? null : <>/);
  assert.match(tab, /Follow someone and we will let you know when they list something new\./);
});

test('COLLECTION: private by default, shown only when the owner shows it and the check has passed, notes follow the bio rules, owners only', async () => {
  const {db, as, raw} = await setup();
  try {
    await raw("update public.profiles set slug='alice-cards' where id=$1", [SELLER]);
    await as(SELLER);
    const add = (title, note, path = photo(PHOTO), purchase = null) => db.query('select public.add_collection_item($1,$2,$3,$4) as id', [title, note, path, purchase]);
    await assert.rejects(add('', null), /name of 1 to 100/);
    await assert.rejects(add('Ball', 'email me at bob@example.org'), /note/);
    await assert.rejects(add('Ball', null, BUYER + '/' + PHOTO + '.jpg'), /cannot be used/);
    await assert.rejects(add('Ball', null, photo(PHOTO), ids.a), /not one of your purchases/);
    const id = (await add('1989 Upper Deck Griffey', 'Pulled it myself.')).rows[0].id;
    let mine = (await db.query('select public.my_collection_items() as r')).rows[0].r;
    assert.equal(mine.length, 1); assert.equal(mine[0].show_on_profile, false); assert.equal(mine[0].check_status, 'pending'); assert.equal(mine[0].bought_here, false);
    const store = async () => (await raw("select public.get_storefront('alice-cards') as r")).rows[0].r;
    assert.deepEqual((await store()).collection, [], 'private by default');
    await db.query('select public.update_collection_item($1,$2,$3,true)', [id, '1989 Upper Deck Griffey', 'Pulled it myself.']);
    assert.deepEqual((await store()).collection, [], 'shown, but not yet checked');
    // the content check passes it
    const job = (await raw('select public.claim_collection_check($1) as j', [id])).rows[0].j;
    assert.equal(job.title, '1989 Upper Deck Griffey');
    await assert.rejects(as(BUYER).then(() => db.query('select public.claim_collection_check($1)', [id])), /permission denied/);
    await as('', 'service_role'); await db.query('select public.finish_collection_check($1,$2,true)', [id, job.requested_at]);
    const shown = (await store()).collection;
    assert.equal(shown.length, 1); assert.equal(shown[0].title, '1989 Upper Deck Griffey'); assert.equal(shown[0].bought_here, false);
    assert.deepEqual(Object.keys(shown[0]).sort(), ['bought_here','id','note','photo_path','title']);
    // changing the words puts it back through the check, hidden meanwhile
    await as(SELLER); await db.query('select public.update_collection_item($1,$2,$3,true)', [id, '1989 Upper Deck Griffey Jr', 'Pulled it myself.']);
    assert.deepEqual((await store()).collection, []);
    // nobody else can edit or remove it
    await as(BUYER);
    await assert.rejects(db.query('select public.update_collection_item($1,$2,$3,true)', [id, 'x', null]), /not found/);
    assert.equal((await db.query('select public.remove_collection_item($1) as r', [id])).rows[0].r, null);
    assert.equal((await db.query('select public.my_collection_items() as r')).rows[0].r.length, 0);
    await assert.rejects(db.query('select * from public.collection_items'), /permission denied/);
    // the owner can remove it and gets the photo path to delete
    await as(SELLER);
    assert.equal((await db.query('select public.remove_collection_item($1) as r', [id])).rows[0].r, photo(PHOTO));
  } finally { await db.close(); }
});

test('COLLECTION: a flagged item is hidden for good, its photo is removed and the admin is told; Credabilia\'s own shelf is trusted; the daily limit holds', async () => {
  const {db, as, raw} = await setup();
  try {
    await raw("update public.profiles set slug='alice-cards' where id=$1", [SELLER]);
    await raw("insert into vault.secrets(name,secret) values('klaviyo_private_api_key','k') on conflict (name) do update set secret=excluded.secret");
    await as(SELLER);
    const id = (await db.query('select public.add_collection_item($1,$2,$3) as id', ['Mystery thing', null, photo(PHOTO)])).rows[0].id;
    await db.query('select public.update_collection_item($1,$2,$3,true)', [id, 'Mystery thing', null]);
    const job = (await raw('select public.claim_collection_check($1) as j', [id])).rows[0].j;
    assert.equal((await raw('select count(*)::int c from net._http_calls where url like $1', ['%check-collection-item'])).rows[0].c >= 1, true, 'the check was queued from the change itself');
    await as('', 'service_role');
    const out = (await db.query('select public.finish_collection_check($1,$2,false) as r', [id, job.requested_at])).rows[0].r;
    assert.equal(out.removed_photo_path, photo(PHOTO));
    const row = (await raw('select check_status, show_on_profile from public.collection_items where id=$1', [id])).rows[0];
    assert.equal(row.check_status, 'removed'); assert.equal(row.show_on_profile, false);
    assert.equal((await raw("select count(*)::int c from net._http_calls where body::text like '%Profile Content Removed%'")).rows[0].c >= 1, true);
    // a stale answer is ignored
    const again = (await db.query('select public.finish_collection_check($1,$2,true) as r', [id, job.requested_at])).rows[0].r;
    assert.equal(again.stale, true);
    // operators' own shelf passes automatically
    await as(ADMIN);
    const adminPhoto = ADMIN + '/' + PHOTO + '.jpg';
    const own = (await db.query('select public.add_collection_item($1,$2,$3) as id', ['Crown ring', null, adminPhoto])).rows[0].id;
    assert.equal((await raw('select check_status from public.collection_items where id=$1', [own])).rows[0].check_status, 'ok');
    // 30 a day
    await as(BUYER);
    for (let i = 0; i < 30; i++) await db.query('select public.add_collection_item($1,$2,$3)', ['Item ' + i, null, BUYER + '/' + PHOTO + '.jpg']);
    await assert.rejects(db.query('select public.add_collection_item($1,$2,$3)', ['One more', null, BUYER + '/' + PHOTO + '.jpg']), /a lot today/);
  } finally { await db.close(); }
});

test('COLLECTION CHECK FUNCTION: words and photo must both pass; nothing happens without a waiting request', async () => {
  const calls = []; let claimed = {requested_at: 't1', title: 'Ball', note: null, photo_path: 'u/p.jpg', owner_id: 'o'}; let finished = null; let removed = null;
  const client = {
    rpc: async (name, args) => { calls.push(name); if (name === 'claim_collection_check') return {data: claimed, error: null}; finished = args; return {data: {removed_photo_path: args.p_ok ? null : 'u/p.jpg'}, error: null}; },
    storage: {from: bucket => ({download: async () => ({data: new Blob([new Uint8Array(500)], {type: 'image/jpeg'})}), remove: async paths => { removed = paths; return {}; }})},
  };
  const make = flaggedOn => checkHandler({createClient: () => client, env: n => n === 'OPENAI_API_KEY' ? 'k' : 'x', fetcher: async (u, o) => { const body = JSON.parse(o.body); const isPhoto = Array.isArray(body.input); return Response.json({results: [{flagged: flaggedOn === (isPhoto ? 'photo' : 'words')}]}); }});
  const call = handler => handler(new Request('https://x.test/', {method: 'POST', body: JSON.stringify({item_id: ids.a})}));
  assert.deepEqual(await (await call(make('none'))).json(), {ok: true, stale: false});
  assert.equal(finished.p_ok, true);
  assert.deepEqual(await (await call(make('words'))).json(), {ok: false, stale: false});
  const bad = await call(make('photo')); assert.equal((await bad.json()).ok, false); assert.deepEqual(removed, ['u/p.jpg']);
  claimed = null; assert.deepEqual(await (await call(make('none'))).json(), {skipped: true});
  assert.equal((await checkHandler({createClient: () => client, env: () => ''})(new Request('https://x.test/', {method: 'POST', body: JSON.stringify({item_id: ids.a})}))).status, 503);
  assert.equal((await call(make('none'))).status, 200);
  assert.equal((await checkHandler({createClient: () => client, env: () => 'k'})(new Request('https://x.test/', {method: 'POST', body: '{"item_id":"nope"}'}))).status, 400);
});

test('COLLECTION WIRING: search under the search box, shelf on the dashboard and the profile, hide-from-search toggle, photos in the right bucket', async () => {
  const read = async f => readFile(new URL('../src/' + f, import.meta.url), 'utf8');
  const [app, dash, store, editor, service, demo, rules] = await Promise.all(['App.jsx', 'Dashboard.jsx', 'Storefront.jsx', 'ProfileEditor.jsx', 'service.js', 'demo.js', 'profileRules.js'].map(read));
  assert.ok(app.includes('<CollectorResults service={service} query={query}/>'));
  assert.ok(dash.includes('<CollectionShelf service={service} store={{}} isOwn/>'));
  assert.ok(store.includes('<CollectionShelf service={service} store={store} isOwn={isOwn}/>'));
  assert.ok(editor.includes("Don't show me in search") && editor.includes('setHideFromSearch'));
  for (const name of ['searchCollectors', 'setHideFromSearch', 'myCollection', 'addCollectionItem', 'updateCollectionItem', 'removeCollectionItem']) assert.ok(service.includes('async ' + name) && demo.includes('async ' + name), name);
  assert.ok(service.includes("from('collection-photos')") && rules.includes('/storage/v1/object/public/collection-photos/'));
  assert.ok(service.includes('hide_from_search'), 'the profile load includes the flag');
});

test('SELL FROM COLLECTION: each item has a Sell this button that opens the relist form, and the new listing goes to the seller workspace', async () => {
  const [shelf, app] = await Promise.all(['Collection.jsx', 'App.jsx'].map(f => readFile(new URL('../src/' + f, import.meta.url), 'utf8')));
  assert.ok(shelf.includes('Sell this') && shelf.includes("'credabilia:sell-from-collection'") && shelf.includes('purchase.purchase_id === item.purchase_id'));
  assert.ok(app.includes("addEventListener('credabilia:sell-from-collection'") && app.includes("modal === 'relist-collection'") && app.includes("openSellForm('relist-collection')"));
  assert.ok(/relist-collection[\s\S]{0,700}switchWorkspace\('seller'\)/.test(app), 'the new listing opens in the seller workspace');
});

test('ORDERS IN ACCOUNT: Orders is an Account page, the bottom tab is Hub, and Owned/Sold are gone from Discover and Sell', async () => {
  const read = async f => readFile(new URL('../src/' + f, import.meta.url), 'utf8');
  const [app, rules, orders] = await Promise.all(['App.jsx', 'profileRules.js', 'Orders.jsx'].map(read));
  assert.ok(rules.includes("{ key: 'orders', path: '/account/orders', label: 'Orders' }") && rules.includes("label: 'Overview'"));
  assert.ok(app.includes('<span>Hub</span>') && !app.includes('<span>Profile</span>') && !app.includes('<span>Account</span>'));
  assert.ok(!app.includes('>Owned</button>') && !/setSellerTab\('sold'\)/.test(app) && !app.includes("sellerTab === 'sold'"), 'no Owned or Sold tab any more');
  assert.ok(app.includes("navigate(accountPath('orders'))") && app.includes('<OrdersPage {...orders}/>') && app.includes('renderSale: sale => <SoldItemCard'));
  assert.ok(orders.includes('Selling') && orders.includes('Buying') && orders.includes(' a shipping label.'));
});

test('HUB: sale cards use a Message buyer button (no inline thread) and the overview has a Rewards summary that links to Rewards', async () => {
  const [app, dash] = await Promise.all(['App.jsx', 'Dashboard.jsx'].map(f => readFile(new URL('../src/' + f, import.meta.url), 'utf8')));
  assert.ok(app.includes('onClick={() => onOpenMessages(sale.conversation_id)}><MessageCircle size={16}/>Message buyer'));
  assert.ok(!app.includes('counterpartyLabel="buyer" messageCount={sale.message_count}'), 'no inline buyer thread on the sale card');
  assert.ok(dash.includes('aria-label="Rewards"') && dash.includes('Open Rewards') && dash.includes('ticketSummary'));
  assert.ok(app.includes("onOpenRewards={() => switchWorkspace('auditor')}"));
});

test('ORDERS: refunded sales sit in a collapsed Refunded section, not among live orders', async () => {
  const orders = await readFile(new URL('../src/Orders.jsx', import.meta.url), 'utf8');
  assert.ok(orders.includes("refundedSales = sales.filter(sale => sale.escrow_status === 'refunded')") && orders.includes('<details className="orders-refunded">') && orders.includes('liveSales.map(renderSale)'));
});
