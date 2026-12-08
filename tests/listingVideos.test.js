import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {PLATFORM_STUBS, forPglite} from './support/platformStubs.js';
import {createHandler, judgeAsset, verifyMuxSignature, MAX_SECONDS} from '../supabase/functions/listing-video/handler.js';
import {needsShorterVideo, startVideoUpload, videoFileProblem, videoUploadFor, subscribeVideoUploads, posterUrl, streamUrl} from '../src/listingVideo.js';

const A = '11111111-1111-4111-8111-1111111111aa', B = '22222222-2222-4222-8222-2222222222bb', OP = '33333333-3333-4333-8333-3333333333cc';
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
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now())', [A, 'a@example.test', B, 'b@example.test', OP, 'op@example.test']);
  await db.query('insert into public.operators(user_id) values($1)', [OP]);
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  // The edge function calls these as the service role.
  const svc = async (sql, params) => { await db.exec('reset role'); await db.exec('set role service_role'); try { return (await db.query(sql, params)).rows[0]?.r; } finally { await db.exec('reset role'); } };
  const as = async (actor, sql, params) => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + (actor ? 'authenticated' : 'anon')); try { return (await db.query(sql, params)).rows[0]?.r; } finally { await db.exec('reset role'); } };
  const list = async (seller, status = 'active') => (await raw("insert into public.listings(seller_id,title,description,category,price_cents,status) values($1,'Test bat','A fictional listing for testing only, with enough text to count as a description.','Sports',12500,$2) returning id", [seller, status])).rows[0].id;
  const problem = (actor, listing) => svc('select public.listing_video_problem($1,$2) as r', [actor, listing]);
  const start = (actor, listing, upload) => svc('select public.listing_video_start($1,$2,$3) as r', [actor, listing, upload]);
  const update = (upload, asset, status, playback = null, duration = null, error = null) => svc('select public.listing_video_update($1,$2,$3,$4,$5,$6) as r', [upload, asset, status, playback, duration, error]);
  const trash = async () => (await raw('select asset_id from public.mux_asset_trash order by asset_id')).rows.map(r => r.asset_id);
  return {db, raw, svc, as, list, problem, start, update, trash};
}

test('listing videos: only the seller can add one, while the listing is up, and not when banned', async () => {
  const {db, raw, list, problem} = await setup();
  try {
    const mine = await list(A);
    assert.equal(await problem(A, mine), null);
    assert.equal(await problem(B, mine), 'Listing not found.');
    assert.equal(await problem(null, mine), 'Sign in required.');
    assert.equal(await problem(A, await list(A, 'draft')), null);
    assert.equal(await problem(A, await list(A, 'sold')), 'Videos can only be added while the listing is up.');
    await raw('update public.profiles set banned_at=now() where id=$1', [A]);
    assert.equal(await problem(A, mine), 'Your account cannot add videos.');
  } finally { await db.close(); }
});

test('listing videos: ten uploads a day at most', async () => {
  const {db, list, start, problem} = await setup();
  try {
    const listing = await list(A);
    for (let i = 0; i < 10; i++) await start(A, listing, 'up-' + i);
    assert.match(await problem(A, listing), /a lot of videos today/);
    await assert.rejects(start(A, listing, 'up-10'), /a lot of videos today/);
  } finally { await db.close(); }
});

test('listing videos: buyers see it only once ready; a replaced or removed video goes to the trash for deleting from Mux', async () => {
  const {db, as, svc, list, start, update, trash} = await setup();
  try {
    const listing = await list(A), draft = await list(A, 'draft');
    const seen = async (actor, ids) => (await as(actor, 'select public.listing_videos($1) as r', [ids])) || [];
    await start(A, listing, 'up-1');
    assert.deepEqual(await seen(null, [listing]), [], 'nothing shows while it uploads');
    assert.equal(await update('up-1', 'asset-1', 'processing'), true);
    assert.equal(await update('up-1', null, 'ready', 'play-1', 12.5), true);
    assert.deepEqual(await seen(null, [listing]), [{listing_id: listing, playback_id: 'play-1', duration: 12.5}]);
    assert.equal((await svc('select public.listing_video_for($1,$2) as r', [B, listing])), null, 'another member cannot see the details');
    assert.equal((await svc('select public.listing_video_for($1,$2) as r', [A, listing])).status, 'ready');
    assert.equal((await svc('select public.listing_video_for($1,$2) as r', [OP, listing])).upload_id, 'up-1', 'operators can see it');

    // A draft's video shows only to its seller.
    await start(A, draft, 'up-d'); await update('up-d', 'asset-d', 'ready', 'play-d', 5);
    assert.deepEqual((await seen(null, [draft])), []);
    assert.equal((await seen(A, [draft])).length, 1);

    // Replacing: the old Mux video is trashed as soon as the new upload has its own.
    await start(A, listing, 'up-2');
    assert.deepEqual(await seen(null, [listing]), [], 'the old video stops showing while the new one uploads');
    await update('up-2', 'asset-2', 'processing');
    assert.deepEqual(await trash(), ['asset-1']);
    // A late report about the old upload finds nothing, so the function deletes that video from Mux.
    assert.equal(await update('up-1', 'asset-1', 'ready', 'play-1', 12), false);

    // Removing: only the seller or an operator.
    assert.equal(await svc('select public.listing_video_remove($1,$2) as r', [B, listing]), false);
    assert.equal(await svc('select public.listing_video_remove($1,$2) as r', [OP, listing]), true);
    assert.deepEqual(await trash(), ['asset-1', 'asset-2']);
    assert.deepEqual(await svc('select public.claim_mux_trash(5) as r'), ['asset-1', 'asset-2']);
    assert.deepEqual(await trash(), []);
  } finally { await db.close(); }
});

test('listing videos: members cannot reach the tables or the service-only functions', async () => {
  const {db, as, list} = await setup();
  try {
    const listing = await list(A);
    await assert.rejects(as(A, 'select count(*) as r from public.listing_videos'), /permission denied/);
    await assert.rejects(as(A, 'select public.listing_video_start($1,$2,$3) as r', [A, listing, 'x']), /permission denied/);
    await assert.rejects(as(A, 'select public.claim_mux_trash(5) as r'), /permission denied/);
  } finally { await db.close(); }
});

const sign = (body, secret, t) => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;

test('Mux webhook signature: right secret and fresh time only', async () => {
  const now = 1_800_000_000, body = '{"type":"video.asset.ready"}';
  assert.equal(await verifyMuxSignature(sign(body, 's3cret', now), body, 's3cret', now), true);
  assert.equal(await verifyMuxSignature(sign(body, 'wrong', now), body, 's3cret', now), false);
  assert.equal(await verifyMuxSignature(sign(body + ' ', 's3cret', now), body, 's3cret', now), false);
  assert.equal(await verifyMuxSignature(sign(body, 's3cret', now - 600), body, 's3cret', now), false, 'too old');
  assert.equal(await verifyMuxSignature(sign(body, 's3cret', now), body, '', now), false, 'no secret set');
  assert.equal(await verifyMuxSignature('', body, 's3cret', now), false);
});

test('judging a Mux video: ready with a public playback id, too long is rejected', () => {
  assert.deepEqual(judgeAsset(null), {status: 'processing'});
  assert.deepEqual(judgeAsset({status: 'preparing'}), {status: 'processing'});
  assert.equal(judgeAsset({status: 'errored', errors: {messages: ['bad file']}}).error, 'bad file');
  assert.deepEqual(judgeAsset({status: 'ready', duration: 20.2, playback_ids: [{id: 'p1', policy: 'public'}]}), {status: 'ready', playback_id: 'p1', duration: 20.2});
  assert.equal(judgeAsset({status: 'ready', duration: MAX_SECONDS + 5, playback_ids: [{id: 'p1', policy: 'public'}]}).status, 'rejected');
});

function fakeFunction({user = A, rpc = {}, mux = {}} = {}) {
  const calls = [], muxCalls = [];
  const client = {
    auth: {getUser: async () => user ? {data: {user: {id: user}}, error: null} : {data: null, error: new Error('no')}},
    rpc: async (name, args) => { calls.push([name, args]); const fn = rpc[name]; return {data: typeof fn === 'function' ? fn(args) : fn ?? null, error: null}; },
  };
  const fetcher = async (url, init = {}) => {
    const path = url.replace('https://api.mux.com/video/v1', '');
    muxCalls.push([init.method || 'GET', path, init.body ? JSON.parse(init.body) : null]);
    const reply = mux[`${init.method || 'GET'} ${path}`];
    return reply === undefined ? new Response('{}', {status: 404}) : Response.json({data: reply});
  };
  const env = key => ({MUX_TOKEN_ID: 'id', MUX_TOKEN_SECRET: 'secret', MUX_WEBHOOK_SECRET: 'whsec', SUPABASE_URL: 'https://x', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's'})[key];
  return {handler: createHandler({createClient: () => client, env, fetcher}), calls, muxCalls};
}
const LISTING = '44444444-4444-4444-8444-444444444444';
const appRequest = body => new Request('https://x/functions/v1/listing-video', {method: 'POST', headers: {Authorization: 'Bearer t'}, body: JSON.stringify(body)});

test('listing-video function: create starts a 1080p-max Mux upload tied to the listing', async () => {
  const {handler, calls, muxCalls} = fakeFunction({rpc: {claim_mux_trash: []}, mux: {'POST /uploads': {id: 'up-1', url: 'https://storage.mux.test/put'}}});
  const res = await handler(appRequest({action: 'create', listing_id: LISTING}));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {url: 'https://storage.mux.test/put', max_seconds: 30});
  const upload = muxCalls.find(c => c[1] === '/uploads')[2];
  assert.equal(upload.new_asset_settings.max_resolution_tier, '1080p');
  assert.deepEqual(upload.new_asset_settings.playback_policies, ['public']);
  assert.deepEqual(calls.find(c => c[0] === 'listing_video_start')[1], {p_actor: A, p_listing: LISTING, p_upload_id: 'up-1'});
});

test('listing-video function: refuses when not allowed, signed out, or badly asked', async () => {
  const refused = fakeFunction({rpc: {listing_video_problem: 'Listing not found.'}});
  const res = await refused.handler(appRequest({action: 'create', listing_id: LISTING}));
  assert.equal(res.status, 403);
  assert.equal(refused.muxCalls.length, 0, 'no Mux upload is made');
  assert.equal((await fakeFunction({user: null}).handler(appRequest({action: 'create', listing_id: LISTING}))).status, 401);
  assert.equal((await fakeFunction().handler(appRequest({action: 'create', listing_id: 'nope'}))).status, 400);
  assert.equal((await fakeFunction().handler(new Request('https://x', {method: 'POST', body: '{}'}))).status, 401);
});

test('listing-video function: a signed Mux "ready" event records the playback id; a forged one is refused', async () => {
  const {handler, calls} = fakeFunction({rpc: {listing_video_update: true}});
  const body = JSON.stringify({type: 'video.asset.ready', data: {id: 'asset-1', upload_id: 'up-1', status: 'ready', duration: 9, playback_ids: [{id: 'play-1', policy: 'public'}]}});
  const now = Math.floor(Date.now() / 1000);
  const forged = await handler(new Request('https://x', {method: 'POST', headers: {'mux-signature': sign(body, 'nope', now)}, body}));
  assert.equal(forged.status, 401);
  const ok = await handler(new Request('https://x', {method: 'POST', headers: {'mux-signature': sign(body, 'whsec', now)}, body}));
  assert.equal(ok.status, 200);
  assert.deepEqual(calls.find(c => c[0] === 'listing_video_update')[1], {p_upload_id: 'up-1', p_asset_id: 'asset-1', p_status: 'ready', p_playback_id: 'play-1', p_duration: 9, p_error: null});
});

test('listing-video function: a too-long video is rejected and deleted from Mux', async () => {
  const {handler, muxCalls} = fakeFunction({rpc: {listing_video_for: {upload_id: 'up-1', asset_id: 'asset-1', status: 'processing'}, listing_video_update: true},
    mux: {'GET /assets/asset-1': {id: 'asset-1', status: 'ready', duration: 95, playback_ids: [{id: 'p', policy: 'public'}]}, 'DELETE /assets/asset-1': {}}});
  const res = await handler(appRequest({action: 'status', listing_id: LISTING}));
  const {video} = await res.json();
  assert.equal(video.status, 'rejected');
  assert.match(video.error, /up to 30 seconds/);
  assert.ok(muxCalls.some(c => c[0] === 'DELETE' && c[1] === '/assets/asset-1'));
});

test('picked video files: must be a video, 30 seconds at most', () => {
  assert.equal(videoFileProblem({type: 'video/quicktime', size: 1e7, name: 'a.mov'}, 22), null);
  assert.equal(videoFileProblem({type: 'video/mp4', size: 1e7, name: 'a.mp4'}, NaN), null, 'unknown length is checked again by Mux');
  assert.match(videoFileProblem({type: 'image/jpeg', size: 1e5, name: 'a.jpg'}, NaN), /not a video/);
  assert.match(videoFileProblem({type: 'video/mp4', size: 1e7, name: 'a.mp4'}, 45), /45 seconds; the limit is 30/);
  assert.equal(needsShorterVideo({size: 1e7}, 45), true);
  assert.equal(needsShorterVideo({size: 1e7}, 20), false);
  assert.equal(needsShorterVideo({size: 600 * 1024 * 1024}, NaN), true);
  assert.equal(needsShorterVideo({size: 1e7}, NaN), false);
  assert.match(videoFileProblem({type: 'video/mp4', size: 600 * 1024 * 1024, name: 'a.mp4'}, 20), /too large/);
  assert.equal(posterUrl('abc').startsWith('https://image.mux.com/abc/thumbnail.webp'), true);
  assert.equal(streamUrl('abc'), 'https://stream.mux.com/abc.m3u8');
});

test('background upload: progress, then processing, then ready, visible to any screen that subscribes', async () => {
  const seen = [];
  const stop = subscribeVideoUploads((id, state) => { if (id === 'L1') seen.push(state.phase); });
  let polls = 0;
  const service = {
    createVideoUpload: async () => ({url: 'https://put'}),
    videoStatus: async () => ({video: ++polls < 2 ? {status: 'processing'} : {status: 'ready', playback_id: 'p'}}),
  };
  await startVideoUpload(service, 'L1', {}, {send: async (url, file, progress) => { progress(0.5); progress(1); }, wait: async () => {}});
  stop();
  assert.deepEqual(seen, ['uploading', 'uploading', 'uploading', 'processing', 'ready']);
  assert.equal(videoUploadFor('L1').video.playback_id, 'p');

  await startVideoUpload({createVideoUpload: async () => { throw new Error('Listing not found.'); }}, 'L2', {}, {wait: async () => {}});
  assert.deepEqual(videoUploadFor('L2'), {phase: 'errored', error: 'Listing not found.'});
});

test('playback: Safari and the iPhone/iPad apps stream natively; Chrome, Edge, Firefox and Android use hls.js', async () => {
  const {playsStreamsNatively} = await import('../src/listingVideo.js');
  const iphoneApp = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  const macSafari = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
  const iosChrome = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  const macChrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const androidApp = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36';
  assert.equal(playsStreamsNatively(iphoneApp, 'maybe'), true);
  assert.equal(playsStreamsNatively(macSafari, 'maybe'), true);
  assert.equal(playsStreamsNatively(iosChrome, 'maybe'), true, 'Chrome on iPhone is Safari underneath');
  assert.equal(playsStreamsNatively(macChrome, 'maybe'), false);
  assert.equal(playsStreamsNatively(androidApp, 'maybe'), false, "Android's app browser says maybe but can fail");
  assert.equal(playsStreamsNatively(macSafari, ''), false);
});

test('after publishing, a Yes/No pop-up offers an evidence video; it waits for the first-listing celebration and the Sell form has no video step', async () => {
  const app = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const jsx = await readFile(new URL('../src/ListingVideo.jsx', import.meta.url), 'utf8');
  assert.match(app, /title="Would you like to add video evidence\?"/);
  assert.match(app, /setModal\(celebrate \? 'first-listing-celebrate' : service\.videoSupported \? 'evidence-video' : null\)/);
  assert.match(app, /title="Your first listing is live!" onClose=\{\(\) => setModal\(afterPublishPrompt\(\)\)\}/);
  assert.doesNotMatch(app, /VideoPicker|videoFile/, 'the Sell form stays as it was');
  assert.match(jsx, /Yes, add video evidence/);
  assert.match(jsx, /No thanks/);
  assert.match(jsx, /king-credion-filming-baseball-pov-v1-480\.webp/);
});
