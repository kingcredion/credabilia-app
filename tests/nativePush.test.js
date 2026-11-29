import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createNativePush, nativePushPlatform, pushLinkTarget} from '../src/nativePush.js';
import {createHandler} from '../supabase/functions/send-push/handler.js';
import {createApnsSender} from '../supabase/functions/send-push/apns.js';
import {createFcmSender} from '../supabase/functions/send-push/fcm.js';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const ALICE = '11111111-1111-4111-8111-111111111111', BOB = '22222222-2222-4222-8222-222222222222', ITEM = '33333333-3333-4333-8333-333333333333';
const IOS_TOKEN = 'ab'.repeat(32);

test('only a phone app that can really receive them offers notifications (an Android build without the Firebase file would crash)', () => {
  const phone = (platform, plugin = true) => ({isNativePlatform: () => true, getPlatform: () => platform, isPluginAvailable: () => plugin});
  assert.equal(nativePushPlatform({capacitor: phone('ios'), androidReady: false}), 'ios');
  assert.equal(nativePushPlatform({capacitor: phone('android'), androidReady: false}), null);
  assert.equal(nativePushPlatform({capacitor: phone('android'), androidReady: true}), 'android');
  assert.equal(nativePushPlatform({capacitor: phone('ios', false), androidReady: true}), null, 'an older app build without the plugin');
  assert.equal(nativePushPlatform({capacitor: undefined, androidReady: true}), null, 'the website');
});

test('a tapped alert only follows Credabilia\'s own item and conversation links', () => {
  assert.deepEqual(pushLinkTarget('/?item=' + ITEM), {kind: 'item', id: ITEM});
  assert.deepEqual(pushLinkTarget('/item/' + ITEM), {kind: 'item', id: ITEM});
  assert.deepEqual(pushLinkTarget('/?conversation=' + ITEM), {kind: 'conversation', id: ITEM});
  for (const bad of ['', '/', 'https://evil.example/?item=' + ITEM, '//evil.example', '/?item=1%27', '/?item=' + ITEM + '&next=x', null, undefined, 42]) assert.equal(pushLinkTarget(bad), null, String(bad));
});

function fakePhone({permission = 'prompt', answer = 'granted', token = IOS_TOKEN, fails = false} = {}) {
  const log = [], listeners = {};
  const state = {permission, token};
  const plugin = {
    async checkPermissions() { return {receive: state.permission}; },
    async requestPermissions() { log.push('asked'); state.permission = answer; return {receive: answer}; },
    async addListener(name, fn) { listeners[name] = fn; return {remove: async () => { delete listeners[name]; }}; },
    async register() { log.push('register'); setTimeout(() => fails ? listeners.registrationError?.({error: 'no'}) : listeners.registration?.({value: state.token}), 0); },
    async unregister() { log.push('unregister'); },
  };
  const memory = new Map();
  const saved = [], removed = [];
  const push = createNativePush({
    platform: 'ios', loadPlugin: async () => ({plugin}),
    storage: {getItem: k => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v), removeItem: k => memory.delete(k)},
    saveDevice: async (platform, value) => saved.push([platform, value]), removeDevice: async value => removed.push(value), timeoutMs: 200,
  });
  return {push, plugin, state, listeners, log, saved, removed};
}

test('the phone only asks for permission when the member turns notifications on, then saves the phone', async () => {
  const phone = fakePhone();
  assert.deepEqual(await phone.push.status(ALICE), {supported: true, native: true, blocked: false, subscribed: false});
  assert.equal(await phone.push.refresh(ALICE), false);
  assert.deepEqual(phone.log, [], 'checking and opening the app never prompt or register');
  await phone.push.enable(ALICE);
  assert.deepEqual(phone.log, ['asked', 'register']);
  assert.deepEqual(phone.saved, [['ios', IOS_TOKEN]]);
  assert.equal((await phone.push.status(ALICE)).subscribed, true);
  assert.equal((await phone.push.status(BOB)).subscribed, false, 'it is Alice\'s phone, not whoever signs in next');
  assert.deepEqual(Object.keys(phone.listeners), [], 'no listeners are left behind');
});

test('saying no, or a phone that cannot connect, saves nothing and says why', async () => {
  const refused = fakePhone({answer: 'denied'});
  await assert.rejects(refused.push.enable(ALICE), /turned off for Credabilia/);
  assert.equal((await refused.push.status(ALICE)).blocked, true);
  assert.deepEqual(refused.saved, []);
  const offline = fakePhone({fails: true});
  await assert.rejects(offline.push.enable(ALICE), /could not connect/);
  assert.deepEqual(offline.saved, []);
});

test('signing out unhooks the phone; the same member signing back in is reconnected, anyone else is not', async () => {
  const phone = fakePhone();
  await phone.push.enable(ALICE);
  await phone.push.signedOut();
  assert.deepEqual(phone.removed, [IOS_TOKEN]);
  assert.equal(phone.log.at(-1), 'unregister');
  assert.equal(await phone.push.refresh(BOB), false);
  assert.equal(phone.saved.length, 1, 'Bob does not inherit Alice\'s alerts');
  assert.equal(await phone.push.refresh(ALICE), true);
  assert.equal(phone.saved.length, 2);
  await phone.push.forget();
  assert.equal(phone.log.at(-1), 'unregister', 'a session that ended by itself also unhooks the phone');
  await phone.push.disable();
  assert.equal(await phone.push.refresh(ALICE), false, 'turning it off is remembered');
});

test('a changed token replaces the old one', async () => {
  const phone = fakePhone();
  await phone.push.enable(ALICE);
  phone.state.token = 'cd'.repeat(32);
  await phone.push.refresh(ALICE);
  assert.deepEqual(phone.saved.at(-1), ['ios', 'cd'.repeat(32)]);
  assert.deepEqual(phone.removed, [IOS_TOKEN]);
});

test('a tap is handed to the app with its link', async () => {
  const phone = fakePhone(), seen = [];
  const stop = phone.push.onTap(url => seen.push(url));
  await new Promise(done => setTimeout(done, 5));
  phone.listeners.pushNotificationActionPerformed({actionId: 'tap', notification: {data: {url: '/?item=' + ITEM}}});
  assert.deepEqual(seen, ['/?item=' + ITEM]);
  stop();
});

async function pemKey(algorithm) {
  const pair = await crypto.subtle.generateKey(algorithm, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64');
  return {pair, pem: `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`};
}
const decode = part => JSON.parse(Buffer.from(part, 'base64url').toString());
async function verified(jwt, publicKey, algorithm) {
  const [head, claims, signature] = jwt.split('.');
  return crypto.subtle.verify(algorithm, publicKey, Buffer.from(signature, 'base64url'), new TextEncoder().encode(head + '.' + claims));
}

test('the Apple sender signs a token Apple can check, sends the alert, reuses the token, and spots a dead phone', async () => {
  const {pair, pem} = await pemKey({name: 'ECDSA', namedCurve: 'P-256'});
  const calls = [];
  let answer = new Response(null, {status: 200});
  let clock = 1_800_000_000_000;
  const send = createApnsSender({fetcher: async (url, options) => { calls.push({url, options}); return answer; }, now: () => clock});
  const config = {keyP8: pem.replace(/\n/g, '\\n'), keyId: 'KEY1234567', teamId: 'TEAM123456'}; // pasted with written-out line breaks
  await send(IOS_TOKEN, {title: 'You sold "Card"', body: 'Open Credabilia to ship it.', url: '/?item=' + ITEM}, config);
  const [first] = calls;
  assert.equal(first.url, 'https://api.push.apple.com/3/device/' + IOS_TOKEN);
  assert.equal(first.options.headers['apns-topic'], 'com.credabilia.app');
  assert.equal(first.options.headers['apns-push-type'], 'alert');
  assert.deepEqual(JSON.parse(first.options.body), {aps: {alert: {title: 'You sold "Card"', body: 'Open Credabilia to ship it.'}, sound: 'default'}, url: '/?item=' + ITEM});
  const jwt = first.options.headers.authorization.replace('bearer ', '');
  assert.deepEqual(decode(jwt.split('.')[0]), {alg: 'ES256', typ: 'JWT', kid: 'KEY1234567'});
  assert.deepEqual(decode(jwt.split('.')[1]), {iss: 'TEAM123456', iat: 1_800_000_000});
  assert.ok(await verified(jwt, pair.publicKey, {name: 'ECDSA', hash: 'SHA-256'}));
  clock += 10 * 60 * 1000;
  await send(IOS_TOKEN, {title: 't', body: 'b', url: '/'}, config);
  assert.equal(calls[1].options.headers.authorization, first.options.headers.authorization);
  clock += 40 * 60 * 1000;
  await send(IOS_TOKEN, {title: 't', body: 'b', url: '/'}, config);
  assert.notEqual(calls[2].options.headers.authorization, first.options.headers.authorization);
  answer = Response.json({reason: 'Unregistered'}, {status: 410});
  await assert.rejects(send(IOS_TOKEN, {title: 't'}, config), err => err.gone === true && err.message === 'ios 410 Unregistered');
  answer = Response.json({reason: 'InvalidProviderToken'}, {status: 403});
  await assert.rejects(send(IOS_TOKEN, {title: 't'}, config), err => err.gone === false, 'a wrong key must never delete members\' phones');
  await assert.rejects(send('../../x', {title: 't'}, config), err => err.gone === true);
});

test('the Android sender signs in to Google with the service account and sends the alert', async () => {
  const {pair, pem} = await pemKey({name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'});
  const serviceAccount = JSON.stringify({project_id: 'credabilia-test', client_email: 'push@credabilia-test.iam.gserviceaccount.com', private_key: pem, token_uri: 'https://evil.example/token'});
  const calls = [];
  let answer = () => Response.json({name: 'ok'});
  const send = createFcmSender({fetcher: async (url, options) => { calls.push({url, options}); return url.includes('oauth2') ? Response.json({access_token: 'at-1'}) : answer(); }});
  await send('fcm-token', {title: 'T', body: 'B', url: '/?item=' + ITEM}, {serviceAccount});
  assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token', 'the key file cannot redirect the sign-in');
  const jwt = new URLSearchParams(calls[0].options.body).get('assertion');
  assert.equal(decode(jwt.split('.')[1]).scope, 'https://www.googleapis.com/auth/firebase.messaging');
  assert.ok(await verified(jwt, pair.publicKey, {name: 'RSASSA-PKCS1-v1_5'}));
  assert.equal(calls[1].url, 'https://fcm.googleapis.com/v1/projects/credabilia-test/messages:send');
  assert.equal(calls[1].options.headers.authorization, 'Bearer at-1');
  assert.deepEqual(JSON.parse(calls[1].options.body).message, {token: 'fcm-token', notification: {title: 'T', body: 'B'}, data: {url: '/?item=' + ITEM}, android: {priority: 'HIGH'}});
  await send('fcm-token', {title: 'T', body: 'B', url: '/'}, {serviceAccount});
  assert.equal(calls.filter(c => c.url.includes('oauth2')).length, 1, 'the Google sign-in is reused');
  answer = () => Response.json({error: {status: 'NOT_FOUND', details: [{errorCode: 'UNREGISTERED'}]}}, {status: 404});
  await assert.rejects(send('fcm-token', {title: 'T'}, {serviceAccount}), err => err.gone === true);
  answer = () => Response.json({error: {status: 'PERMISSION_DENIED'}}, {status: 403});
  await assert.rejects(send('fcm-token', {title: 'T'}, {serviceAccount}), err => err.gone === false);
});

test('the server sends to phones, removes dead ones, reports why others failed, and works with only the Apple key set', async () => {
  const deleted = [], devices = [{platform: 'ios', token: 'tok-good'}, {platform: 'ios', token: 'tok-dead'}, {platform: 'ios', token: 'tok-badkey'}, {platform: 'android', token: 'tok-droid'}];
  const createClient = () => ({from: table => {
    assert.equal(table, 'push_devices', 'browsers are skipped while the web keys are missing');
    return {select: () => ({eq: async () => ({data: devices, error: null})}), delete: () => ({eq: async (_column, value) => { deleted.push(value); return {error: null}; }})};
  }});
  const env = key => ({PUSH_TRIGGER_SECRET: 's', APNS_KEY_P8: 'pem', APNS_KEY_ID: 'kid', APNS_TEAM_ID: 'team', SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 'k'}[key]);
  const sendApns = async token => {
    if (token === 'tok-dead') throw Object.assign(new Error('ios 410 Unregistered'), {gone: true});
    if (token === 'tok-badkey') throw Object.assign(new Error('ios 403 InvalidProviderToken'), {gone: false});
  };
  const handler = createHandler({createClient, env, sendPush: async () => assert.fail('no web push'), sendApns, sendFcm: async () => assert.fail('Firebase is not set up')});
  const response = await handler(new Request('https://x.test', {method: 'POST', headers: {'x-push-secret': 's'}, body: JSON.stringify({user_id: ALICE, title: 'Hi', body: 'there', url: '/'})}));
  const result = await response.json();
  assert.deepEqual({sent: result.sent, removed: result.removed, failed: result.failed}, {sent: 1, removed: 1, failed: 1});
  assert.deepEqual(deleted, ['tok-dead']);
  assert.deepEqual(result.problems.sort(), ['android not connected yet', 'ios 403 InvalidProviderToken', 'ios 410 Unregistered']);
  assert.doesNotMatch(JSON.stringify(result), /tok-/, 'no device tokens in the reply');
});

test('database: phones belong to the signed-in member, count for alerts, are dropped on account deletion, and sold/shipped/delivered alerts never block the order', async () => {
  const db = new PGlite();
  const seller = ALICE, buyer = BOB;
  const ADDRESS = {name: 'Jamie Buyer', street1: '123 Main St', city: 'Springfield', state: 'IL', zip: '62704', country: 'US'};
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb default '{}');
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
      -- A stand-in for pg_net that writes down what would have been sent.
      create schema net;create table net.calls(n serial,body jsonb);
      create function net.http_post(url text,body jsonb,headers jsonb,timeout_milliseconds integer) returns bigint language sql as $$insert into net.calls(body) values($2);select 1::bigint$$;`);
    for (const file of ['202609100001_foundation.sql', '202609100002_certificates.sql', '202609100003_credibility.sql', '202609100004_media.sql', '202609110006_listing_edits.sql', '202609150007_listing_details.sql', '202609180010_collection_and_settings.sql', '202609190011_listing_history.sql', '202609200012_stripe_connect_payments.sql', '202609210013_storefronts_and_dashboard.sql', '202609220014_shipping.sql', '202609230015_messaging.sql', '202609240016_fees_shipping_rewards.sql', '202609250018_escrow_and_insurance.sql', '202609270022_refund_requests.sql', '202609280024_refund_partial_and_return.sql', '202609300032_push_notifications.sql'])
      await db.exec(await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'));
    // Columns the order alerts read, added by later migrations that are not needed here.
    await db.exec(`alter table public.profiles add column if not exists deleted_at timestamptz;
      alter table public.purchases add column if not exists fulfillment_method text not null default 'ship';
      alter table public.purchases add column if not exists conversation_id uuid;
      alter table public.purchases add column if not exists delivered_at timestamptz;`);
    await db.exec(await readFile(new URL('../supabase/migrations/202611280181_app_push_notifications.sql', import.meta.url), 'utf8'));
    await db.query('insert into auth.users(id) values($1),($2)', [seller, buyer]);
    const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]); await db.exec('set role ' + role); };
    const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
    const sentTo = async () => (await raw('select body from net.calls order by n')).rows.map(r => [r.body.user_id, r.body.title, r.body.url]);

    // The sender can read and clear both lists, and nothing else with them.
    await as('', 'service_role');
    for (const table of ['push_devices', 'push_subscriptions']) {
      await db.query(`select * from public.${table}`);
      await db.query(`delete from public.${table} where false`);
      await assert.rejects(db.query(`update public.${table} set user_id=user_id`), /permission denied/);
    }

    await as('', 'anon');
    await assert.rejects(db.query("select public.save_push_device('ios',$1)", [IOS_TOKEN]), /permission denied/);
    await as(seller);
    await assert.rejects(db.query('select * from public.push_devices'), /permission denied/);
    await assert.rejects(db.query("select public.save_push_device('windows',$1)", [IOS_TOKEN]), /Invalid device/);
    await assert.rejects(db.query("select public.save_push_device('ios','x y')"), /Invalid device/);
    await db.query("select public.save_push_device('ios',$1)", [IOS_TOKEN]);
    // Another member signs in on the same phone: it becomes theirs, never both.
    await as(buyer);
    await db.query("select public.save_push_device('ios',$1)", [IOS_TOKEN]);
    assert.deepEqual((await raw('select user_id from public.push_devices')).rows, [{user_id: buyer}]);
    await as(seller);
    await db.query('select public.remove_push_device($1)', [IOS_TOKEN]);
    assert.equal((await raw('select 1 from public.push_devices')).rows.length, 1, 'only its owner can remove it');
    for (let n = 0; n < 12; n++) { await as(seller); await db.query("select public.save_push_device('android',$1)", [String(n).padStart(2, '0') + 'z'.repeat(40)]); }
    assert.equal((await raw('select count(*)::int as n from public.push_devices where user_id=$1', [seller])).rows[0].n, 10);

    // A sale, then shipped, then delivered.
    await as(seller);
    const listing = (await db.query("select public.create_listing_with_details('Fictional item','A fictional description for testing.','Sports',5000,'',null,null,null,'[]','{}','[]',8,8,6,4,false) as id")).rows[0].id;
    await db.query('select public.save_shipping_address($1)', [{...ADDRESS, name: 'Sam Seller'}]);
    await db.query("select public.save_stripe_account('acct_test_seller')");
    await as(seller, 'service_role');
    await db.query("select public.update_stripe_account_status('acct_test_seller',true,true)");
    await as(buyer);
    const reservation = (await db.query('select public.reserve_listing_checkout($1,$2) as r', [listing, ADDRESS])).rows[0].r;
    await db.query("select public.attach_stripe_checkout_session($1,'cs_push',0,0)", [reservation.checkout_session_id]);
    await raw('delete from net.calls');
    await as(buyer, 'service_role');
    const purchase = (await db.query("select public.finalize_checkout_session('cs_push','pi_push') as id")).rows[0].id;
    const link = '/?item=' + listing;
    assert.deepEqual(await sentTo(), [[seller, 'You sold "Fictional item"', link]]);
    await raw('delete from net.calls');
    await raw('update public.purchases set shipped_at=now() where id=$1', [purchase]);
    await raw('update public.purchases set shipped_at=now() where id=$1', [purchase]);
    await raw('update public.purchases set delivered_at=now() where id=$1', [purchase]);
    await raw('update public.purchases set delivered_at=now() where id=$1', [purchase]);
    assert.deepEqual(await sentTo(), [[buyer, '"Fictional item" has shipped', link], [buyer, '"Fictional item" was delivered', link]], 'once each');

    // If sending ever breaks, the order still saves.
    await raw('update public.purchases set shipped_at=null,delivered_at=null where id=$1', [purchase]);
    await db.exec("create or replace function public.notify_push(p_user_id uuid,p_title text,p_body text,p_url text) returns void language plpgsql as $$begin raise exception 'push is broken';end;$$;");
    await raw('update public.purchases set shipped_at=now() where id=$1', [purchase]);
    assert.ok((await raw('select shipped_at from public.purchases where id=$1', [purchase])).rows[0].shipped_at);

    // Deleting an account disconnects its phones and browsers.
    await as(seller);
    await db.query("select public.save_push_subscription('https://push.example/a','p','a')");
    await raw('update public.profiles set deleted_at=now() where id=$1', [seller]);
    assert.equal((await raw('select (select count(*) from public.push_devices where user_id=$1)+(select count(*) from public.push_subscriptions where user_id=$1) as n', [seller])).rows[0].n, 0);
    await as(seller);
    await assert.rejects(db.query("select public.save_push_device('ios',$1)", ['ef'.repeat(32)]), /deleted/);
  } finally { await db.close(); }
});

test('both app projects are set up, and signing out or the Android safety switch cannot be dropped by accident', async () => {
  assert.match(await read('ios/App/App/App.entitlements'), /<key>aps-environment<\/key>\s*<string>production<\/string>/);
  assert.match(await read('ios/App/App/App.entitlements'), /com\.apple\.developer\.applesignin/);
  assert.match(await read('ios/App/App/AppDelegate.swift'), /capacitorDidRegisterForRemoteNotifications[\s\S]*capacitorDidFailToRegisterForRemoteNotifications/);
  assert.match(await read('ios/App/CapApp-SPM/Package.swift'), /CapacitorPushNotifications/);
  assert.match(await read('android/capacitor.settings.gradle'), /capacitor-push-notifications/);
  assert.match(await read('vite.config.js'), /__ANDROID_PUSH__: JSON\.stringify\(existsSync\(new URL\('\.\/android\/app\/google-services\.json'/);
  const presentation = JSON.parse(await read('capacitor.config.json')).plugins.PushNotifications.presentationOptions;
  assert.deepEqual(presentation, ['banner', 'list', 'sound'], 'no app icon badge, so no count can get stuck');
  assert.match(await read('src/service.js'), /async signOut\(\) \{ await leaveThisDevice\(\); const \{ error \} = await client\.auth\.signOut/);
  assert.doesNotMatch(await read('src/service.js'), /client\.rpc\([^\n]*\)\.catch\(/, 'a Supabase request has no .catch()');
});

test('the app\'s notification code runs before the pages that finish early, as React requires', async () => {
  const app = await read('src/App.jsx');
  const early = app.indexOf("if (service.mode === 'unconfigured') return <main");
  for (const hook of ['service.onPushTap?.(', 'service.refreshPushDevice?.()', 'const target = pushLinkTarget(pushTap.url);']) assert.ok(app.indexOf(hook) > 0 && app.indexOf(hook) < early, hook);
});

test("Google's Firebase file stays out of the code and reaches the Android build before the web app is built", async () => {
  const yaml = await read('codemagic.yaml'), android = yaml.slice(yaml.indexOf('  android-play:'));
  assert.match(await read('android/.gitignore'), /^app\/google-services\.json$/m);
  assert.ok(android.indexOf('base64 --decode > android/app/google-services.json') > 0);
  assert.ok(android.indexOf('base64 --decode > android/app/google-services.json') < android.indexOf('npm run build'));
  assert.ok(android.includes(`grep -q '"com.credabilia.app"' android/app/google-services.json`), 'a file for another app stops the build');
});
