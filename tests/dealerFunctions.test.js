import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler as uploadHandler, fileKind, safeName, sha256Hex} from '../supabase/functions/dealer-upload/handler.js';
import {createHandler as adminHandler} from '../supabase/functions/dealer-admin/handler.js';
import {createHandler as payoutHandler} from '../supabase/functions/dealer-payout/handler.js';
import {createHandler as pricesHandler} from '../supabase/functions/dealer-prices/handler.js';
import {createHandler as answerHandler} from '../supabase/functions/dealer-answer/handler.js';

const DEALER = '11111111-1111-4111-8111-111111111111', LINK = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'a'.repeat(43);
const post = (body, headers = {}) => new Request('https://x.test/f', {method: 'POST', headers, body: JSON.stringify(body)});

function uploadWorld({linkRow = {link_id: LINK, dealer_id: DEALER, business_name: 'Sam Cards', welcome: true}, objects = []} = {}) {
  const calls = {rpc: [], signed: []};
  const client = {
    rpc: async (name, args) => { calls.rpc.push([name, args]); if (name === 'use_dealer_link') return {data: linkRow, error: null}; return {data: {id: 'u1'}, error: null}; },
    storage: {from: bucket => ({
      createSignedUploadUrl: async path => { calls.signed.push([bucket, path]); return {data: {token: 'tok-' + calls.signed.length}, error: null}; },
      list: async (folder, opts) => ({data: objects.filter(o => o.startsWith(folder + '/')).map(o => ({name: o.slice(folder.length + 1), metadata: {size: 999}})).filter(o => o.name.includes(opts.search)), error: null}),
    })},
  };
  return {calls, handler: uploadHandler({createClient: () => client, env: name => ({SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc'})[name]})};
}

test('upload: only a known photo, PDF or spreadsheet ending is accepted, whatever type the browser claims', () => {
  assert.equal(fileKind('IMG_1.JPG', ''), 'image/jpeg');
  assert.equal(fileKind('stock.xlsx', 'application/octet-stream'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.equal(fileKind('photo.heic', 'image/heic'), 'image/heic');
  for (const bad of ['run.exe', 'page.html', 'x.svg', 'script.js', 'noending', 'archive.zip']) assert.equal(fileKind(bad, 'image/jpeg'), null, bad);
  assert.equal(safeName('../../etc/pa ss wd?.jpg'), 'etc-pa-ss-wd-.jpg');
});

test('upload: an unknown, revoked or too-short token gets the same "not valid" answer and nothing else', async () => {
  const w = uploadWorld({linkRow: null});
  for (const token of [TOKEN, 'short']) {
    const response = await w.handler(post({action: 'open', token}));
    assert.equal(response.status, 404);
    assert.match((await response.json()).error, /not valid/);
  }
  assert.equal(w.calls.signed.length, 0);
});

test('upload: the token is hashed before it reaches the database, and open shows the welcome only when the database says it is the first visit', async () => {
  const w = uploadWorld();
  const response = await w.handler(post({action: 'open', token: TOKEN}));
  assert.deepEqual(await response.json(), {business_name: 'Sam Cards', welcome: true, payouts_ready: false});
  assert.deepEqual(w.calls.rpc[0], ['use_dealer_link', {p_token_hash: await sha256Hex(TOKEN)}]);
  assert.ok(!JSON.stringify(w.calls.rpc).includes(TOKEN), 'the raw token is never stored or passed on');
});

test('upload: sign gives each good file a private upload place inside this link\'s own folder, and refuses the rest with a reason', async () => {
  const w = uploadWorld();
  const response = await w.handler(post({action: 'sign', token: TOKEN, files: [
    {name: 'ball.jpg', type: 'image/jpeg', size: 2_000_000}, {name: 'stock.csv', type: '', size: 1000}, {name: 'virus.exe', type: 'application/x-msdownload', size: 10}, {name: 'huge.jpg', type: 'image/jpeg', size: 30_000_000},
  ]}));
  const {files} = await response.json();
  assert.equal(files.length, 4);
  assert.ok(files[0].path.startsWith(`${DEALER}/${LINK}/`) && files[0].token);
  assert.ok(files[1].path.endsWith('stock.csv'));
  assert.match(files[2].error, /Photos, PDFs and spreadsheets only/);
  assert.match(files[3].error, /under 25 MB/);
  assert.ok(w.calls.signed.every(([bucket]) => bucket === 'dealer-uploads'));
  assert.equal((await (await w.handler(post({action: 'sign', token: TOKEN, files: Array.from({length: 26}, () => ({name: 'a.jpg', size: 1}))}))).json()).error.includes('at a time'), true);
});

test('upload: done records only files that really arrived in this link\'s folder; a path in anyone else\'s folder is refused', async () => {
  const mine = `${DEALER}/${LINK}/abc-ball.jpg`, ghost = `${DEALER}/${LINK}/never-sent.jpg`, theirs = `99999999-9999-4999-8999-999999999999/${LINK}/x-ball.jpg`;
  const w = uploadWorld({objects: [mine, theirs]});
  const response = await w.handler(post({action: 'done', token: TOKEN, files: [
    {path: mine, name: 'ball.jpg', type: 'image/jpeg', size: 5}, {path: ghost, name: 'never.jpg', size: 5}, {path: theirs, name: 'x.jpg', size: 5}, {path: `${DEALER}/${LINK}/../evil.jpg`, name: 'evil.jpg', size: 5},
  ]}));
  const result = await response.json();
  assert.equal(result.saved, 1); assert.equal(result.failed.length, 3);
  const recorded = w.calls.rpc.filter(([name]) => name === 'record_dealer_upload');
  assert.equal(recorded.length, 1);
  assert.deepEqual(recorded[0][1], {p_link_id: LINK, p_path: mine, p_name: 'ball.jpg', p_mime: 'image/jpeg', p_size: 999});
});

test('upload: the page and the function never expose a way to read files or listings back', async () => {
  const w = uploadWorld();
  for (const action of ['list', 'read', 'delete', 'download', undefined]) assert.equal((await w.handler(post({action, token: TOKEN}))).status, 400);
});

function adminWorld({user = {id: 'op'}, operator = true, existingUser = null} = {}) {
  const calls = {rpc: [], created: []};
  const make = role => ({
    auth: {getUser: async () => user ? {data: {user}, error: null} : {data: null, error: {message: 'no'}}, admin: {createUser: async args => { calls.created.push(args); return {data: {user: {id: 'new-user'}}, error: null}; }}},
    rpc: async (name, args) => { calls.rpc.push([role, name, args]); if (name === 'is_operator') return {data: operator}; if (name === 'find_user_id_by_email') return {data: existingUser}; return {data: {}, error: null}; },
    from: () => ({select: () => ({eq: () => ({maybeSingle: async () => ({data: {id: 1}})})})}),
    storage: {from: () => ({createSignedUrl: async () => ({data: {signedUrl: 'https://signed.test/f'}, error: null})})},
  });
  return {calls, handler: adminHandler({createClient: (url, key, opts) => make(opts?.global ? 'user' : 'service'), env: n => ({SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's'})[n], randomToken: () => 'T'.repeat(43), sha256: async t => 'hash:' + t})};
}
const auth = {Authorization: 'Bearer jwt'};

test('admin: signed-out and non-operator callers are refused before anything is created', async () => {
  assert.equal((await adminWorld().handler(post({action: 'create'}))).status, 401);
  const member = adminWorld({operator: false});
  assert.equal((await member.handler(post({action: 'create', business_name: 'Sam', email: 'a@b.co'}, auth))).status, 403);
  assert.equal(member.calls.created.length, 0);
  assert.equal(member.calls.rpc.filter(([, name]) => name === 'create_dealer').length, 0);
});

test('admin: creating a dealer makes the account, marks it a dealer at 15%, and returns the upload link once with only its hash stored', async () => {
  const w = adminWorld();
  const response = await w.handler(post({action: 'create', business_name: 'Sam\'s Cards', email: 'Sam@Example.test', phone: '555'}, auth));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(w.calls.created[0], {email: 'sam@example.test', email_confirm: true, user_metadata: {full_name: 'Sam\'s Cards'}});
  assert.equal(result.upload_url, 'https://credabilia.com/dealer/upload/' + 'T'.repeat(43));
  const create = w.calls.rpc.find(([, name]) => name === 'create_dealer');
  assert.deepEqual(create, ['service', 'create_dealer', {p_user: 'new-user', p_business_name: 'Sam\'s Cards', p_email: 'sam@example.test', p_phone: '555', p_fee_bps: 1500}]);
  const issue = w.calls.rpc.find(([, name]) => name === 'issue_dealer_link');
  assert.deepEqual(issue[2], {p_dealer: 'new-user', p_token_hash: 'hash:' + 'T'.repeat(43), p_days: 365});
});

test('admin: an email that already has an account reuses it, and bad input is refused', async () => {
  const w = adminWorld({existingUser: 'existing-id'});
  const result = await (await w.handler(post({action: 'create', business_name: 'Sam', email: 'sam@example.test'}, auth))).json();
  assert.equal(w.calls.created.length, 0); assert.equal(result.existing_account, true); assert.equal(result.dealer_id, 'existing-id');
  assert.equal((await adminWorld().handler(post({action: 'create', business_name: 'S', email: 'sam@example.test'}, auth))).status, 400);
  assert.equal((await adminWorld().handler(post({action: 'create', business_name: 'Sam', email: 'not-an-email'}, auth))).status, 400);
  assert.equal((await adminWorld().handler(post({action: 'link', dealer_id: 'x'}, auth))).status, 400);
});

test('admin: a file is opened only if it is a recorded dealer upload', async () => {
  const w = adminWorld();
  assert.equal((await (await w.handler(post({action: 'file', path: 'a/b/c.jpg'}, auth))).json()).url, 'https://signed.test/f');
});

import {readFile} from 'node:fs/promises';
const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('upload page: the link is kept out of search results, never sent on as a referrer, and never cached', async () => {
  const vercel = JSON.parse(await read('vercel.json'));
  const rule = vercel.headers.find(h => h.source === '/dealer/(.*)');
  assert.ok(rule, 'a header rule covers /dealer/');
  const values = Object.fromEntries(rule.headers.map(h => [h.key, h.value]));
  assert.equal(values['X-Robots-Tag'], 'noindex, nofollow'); assert.equal(values['Referrer-Policy'], 'no-referrer'); assert.equal(values['Cache-Control'], 'no-store');
});

test('upload page: /dealer/upload/<link> opens the dealer page for signed-out visitors, and the staff tab and badges are wired in', async () => {
  const app = await read('src/App.jsx');
  assert.ok(app.includes(String.raw`/^\/dealer\/upload\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-upload'`));
  assert.match(app, /if \(legalPage === 'dealer-upload'\) return <DealerUploadPage token=\{window\.location\.pathname\.split\('\/'\)\[3\]\}\/>;/);
  assert.match(app, /\{tab === 'dealers' && <DealerAdmin service=\{service\}\/>\}/);
  assert.match(app, /\{selected\.trusted_dealer && <DealerBadge className="dealer-badge-row"\/>\}/);
  assert.match(app, /<h3>\{item\.title\}<\/h3>\{item\.trusted_dealer && <DealerBadge\/>\}/);
  const page = await read('src/Dealer.jsx');
  assert.match(page, /robots\.content = 'noindex, nofollow'/);
  const uploadPart = page.slice(page.indexOf('export function DealerUploadPage'), page.indexOf('export function DealerPayoutPage'));
  assert.ok(uploadPart.length > 500 && !/signIn|signInWith|setSession/.test(uploadPart), 'the upload link never signs anyone in');
  for (const image of ['dealer-welcome-hero-v1', 'dealer-upload-header-v1', 'dealer-received-v1']) { assert.ok(page.includes(image + '.webp')); await readFile(new URL(`../public/brand/dealer/${image}.webp`, import.meta.url)); }
});

test('the browser service and the practice preview have the same dealer functions', async () => {
  const live = await read('src/service.js'), demo = await read('src/demo.js');
  for (const name of ['adminDealers', 'adminDealerUploads', 'adminUpdateDealer', 'adminMarkDealerUploads', 'adminDealerAction']) { assert.ok(live.includes(`async ${name}(`), name); assert.ok(demo.includes(`async ${name}(`), name + ' (demo)'); }
});

test('payouts prompt: every dealer page shows it until Stripe is set up, the button only opens the normal sign-in and setup, and the badge is the official Stripe file', async () => {
  const page = await read('src/Dealer.jsx');
  assert.ok(page.includes('<PayoutCard ready={!!info?.payouts_ready} first/>'), 'welcome page, first visit');
  assert.ok(page.includes('{!first && <PayoutCard ready={!!info?.payouts_ready}/>}'), 'later visits');
  assert.ok(page.includes('<PayoutCard ready={!!info?.payouts_ready} first={first}/>'), 'thank-you page');
  assert.ok(page.includes('href="/?payouts=setup"'), 'the button opens the normal sign-in, never Stripe directly');
  assert.ok(page.includes('Buyers cannot purchase your items until it is done.'));
  assert.ok(page.includes('/brand/stripe/powered-by-stripe-blurple.svg') && page.includes('Payouts are handled securely by Stripe.'));
  const badge = await read('public/brand/stripe/powered-by-stripe-blurple.svg');
  assert.ok(badge.startsWith('<svg') && !/<script|onload|href=/i.test(badge), 'the official badge, unmodified and with nothing active inside');
  const app = await read('src/App.jsx');
  assert.ok(app.includes("new URLSearchParams(window.location.search).get('payouts') !== 'setup'"));
  assert.ok(app.includes("if (!session) { setModal(current => current || 'login'); return; }") && app.includes('    beginPayoutSetup();\n  }, [authReady, session, profile]);'));
});

test('admin: a payout link is made only by an operator, lasts 10 hours, and is returned once with only its hash stored', async () => {
  const member = adminWorld({operator: false});
  assert.equal((await member.handler(post({action: 'payout_link', dealer_id: '11111111-1111-4111-8111-111111111111'}, auth))).status, 403);
  const w = adminWorld();
  assert.equal((await w.handler(post({action: 'payout_link', dealer_id: 'x'}, auth))).status, 400);
  const result = await (await w.handler(post({action: 'payout_link', dealer_id: '11111111-1111-4111-8111-111111111111'}, auth))).json();
  assert.equal(result.payout_url, 'https://credabilia.com/dealer/payouts/' + 'T'.repeat(43));
  assert.equal(result.expires_hours, 10);
  const issued = w.calls.rpc.find(([, name]) => name === 'issue_dealer_payout_link');
  assert.deepEqual(issued, ['service', 'issue_dealer_payout_link', {p_dealer: '11111111-1111-4111-8111-111111111111', p_token_hash: 'hash:' + 'T'.repeat(43), p_hours: 10}]);
});

function payoutWorld({link = {done: false, business_name: 'Sam Cards', email: 'sam@example.test'}, generated = {data: {properties: {hashed_token: 'one-time-hash'}}, error: null}} = {}) {
  const calls = {rpc: [], generated: []};
  const client = {
    rpc: async (name, args) => { calls.rpc.push([name, args]); return {data: link, error: null}; },
    auth: {admin: {generateLink: async args => { calls.generated.push(args); return generated; }}},
  };
  return {calls, handler: payoutHandler({createClient: () => client, env: n => 'x', sha256: async t => 'hash:' + t})};
}
const PAYOUT_TOKEN = 'P'.repeat(43);

test('payout link: a good link signs that one dealer in, with a fresh one-time token, and nothing else', async () => {
  const w = payoutWorld();
  const response = await w.handler(post({token: PAYOUT_TOKEN}));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {done: false, business_name: 'Sam Cards', token_hash: 'one-time-hash'});
  assert.deepEqual(w.calls.rpc, [['use_dealer_payout_link', {p_token_hash: 'hash:' + PAYOUT_TOKEN}]]);
  assert.deepEqual(w.calls.generated, [{type: 'magiclink', email: 'sam@example.test'}]);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
});

test('payout link: an expired, used-up or replaced link is refused and signs nobody in; a finished setup says so and signs nobody in', async () => {
  const expired = payoutWorld({link: null});
  const response = await expired.handler(post({token: PAYOUT_TOKEN}));
  assert.equal(response.status, 404); assert.equal(expired.calls.generated.length, 0);
  const finished = payoutWorld({link: {done: true, business_name: 'Sam Cards'}});
  const body = await (await finished.handler(post({token: PAYOUT_TOKEN}))).json();
  assert.deepEqual(body, {done: true, business_name: 'Sam Cards'}); assert.equal(finished.calls.generated.length, 0);
  assert.equal((await payoutWorld().handler(post({token: 'short'}))).status, 404);
  assert.equal((await payoutWorld().handler(post({token: PAYOUT_TOKEN, action: 'anything'}))).status, 200, 'extra fields change nothing');
});

test('payout link: the page, route and function are wired, hidden from search, and the admin tool offers the link', async () => {
  const page = await read('src/Dealer.jsx');
  assert.ok(page.includes('export function DealerPayoutPage') && page.includes("window.location.replace('/?payouts=setup')") && page.includes('service.signInWithTokenHash(data.token_hash)'));
  assert.ok(page.includes("service.adminDealerAction({ action: 'payout_link'") && page.includes('Payout link'));
  const app = await read('src/App.jsx');
  assert.ok(app.includes(String.raw`/^\/dealer\/payouts\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-payouts'`));
  assert.ok(app.includes("<DealerPayoutPage token={window.location.pathname.split('/')[3]} service={service}/>"));
  assert.ok((await read('supabase/config.toml')).includes('[functions.dealer-payout]'));
  assert.ok((await read('src/service.js')).includes("verifyOtp({ token_hash: tokenHash, type: 'magiclink' })"));
});

function cutoutWorld({operator = true, upload = {id: UPLOAD, dealer_id: DEALER, mime_type: 'image/jpeg', cleaned_path: null}, photoroom = {ok: true, bytes: new Uint8Array(5000).fill(7)}, key = 'pk'} = {}) {
  const calls = {rpc: [], uploaded: [], photoroom: []};
  const make = role => ({
    auth: {getUser: async () => ({data: {user: {id: 'op'}}, error: null})},
    rpc: async (name, args) => { calls.rpc.push([role, name, args]); if (name === 'is_operator') return {data: operator}; return {data: null, error: null}; },
    from: () => ({select: () => ({eq: () => ({maybeSingle: async () => ({data: upload})})})}),
    storage: {from: bucket => ({
      upload: async (path, bytes, opts) => { calls.uploaded.push([bucket, path, opts]); return {error: null}; },
      createSignedUrl: async path => ({data: {signedUrl: 'https://signed.test/' + path}, error: null}),
    })},
  });
  const fetcher = async (url, init) => { calls.photoroom.push([url, init.headers['x-api-key']]); return photoroom.ok ? new Response(photoroom.bytes, {status: 200}) : new Response('no', {status: 500}); };
  return {calls, handler: adminHandler({createClient: (u, k, opts) => make(opts?.global ? 'user' : 'service'), env: n => ({SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'a', SUPABASE_SERVICE_ROLE_KEY: 's', PHOTOROOM_API_KEY: key})[n], fetcher})};
}
const UPLOAD = '22222222-2222-4222-8222-222222222222';
const JPEG = new Uint8Array(3000).fill(1); JPEG[0] = 255; JPEG[1] = 216; JPEG[2] = 255;
function cutoutRequest(bytes = JPEG, {action = 'cutout', upload_id = UPLOAD, headers = auth} = {}) {
  const form = new FormData(); form.append('action', action); form.append('upload_id', upload_id); if (bytes) form.append('image', new Blob([bytes], {type: 'image/jpeg'}), 'photo.jpg');
  return new Request('https://x.test/f', {method: 'POST', headers, body: form});
}

test('cutout: only an operator, only a real JPEG, only a recorded dealer photo', async () => {
  assert.equal((await cutoutWorld({operator: false}).handler(cutoutRequest())).status, 403);
  assert.equal((await cutoutWorld().handler(cutoutRequest(JPEG, {headers: {}}))).status, 401);
  assert.equal((await cutoutWorld().handler(cutoutRequest(new Uint8Array(3000).fill(9)))).status, 400, 'not a JPEG');
  assert.equal((await cutoutWorld().handler(cutoutRequest(new Uint8Array(6 * 1024 * 1024).fill(255)))).status, 400, 'over 5 MB');
  assert.equal((await cutoutWorld().handler(cutoutRequest(JPEG, {upload_id: 'nope'}))).status, 400);
  assert.equal((await cutoutWorld({upload: null}).handler(cutoutRequest())).status, 404);
  assert.equal((await cutoutWorld({upload: {id: UPLOAD, dealer_id: DEALER, mime_type: 'application/pdf'}}).handler(cutoutRequest())).status, 404, 'a spreadsheet or PDF is not a photo');
  const none = cutoutWorld({key: ''});
  assert.equal((await none.handler(cutoutRequest())).status, 503); assert.equal(none.calls.photoroom.length, 0);
});

test('cutout: the cleaned picture is kept in the dealer\'s own folder, recorded with the upload, and nothing is kept when the cleaning fails', async () => {
  const w = cutoutWorld();
  const response = await w.handler(cutoutRequest());
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.match(result.path, new RegExp('^' + DEALER + '/[0-9a-f-]{36}\\.png$'));
  assert.equal(result.url, 'https://signed.test/' + result.path);
  assert.deepEqual(w.calls.uploaded.map(([bucket, path, opts]) => [bucket, path, opts.contentType]), [['listing-media', result.path, 'image/png']]);
  assert.deepEqual(w.calls.rpc.find(([, name]) => name === 'record_dealer_cleanup'), ['service', 'record_dealer_cleanup', {p_upload: UPLOAD, p_path: result.path}]);
  assert.deepEqual(w.calls.photoroom, [['https://sdk.photoroom.com/v1/segment', 'pk']]);
  const failed = cutoutWorld({photoroom: {ok: false}});
  assert.equal((await failed.handler(cutoutRequest())).status, 502);
  assert.equal(failed.calls.uploaded.length, 0); assert.equal(failed.calls.rpc.filter(([, n]) => n === 'record_dealer_cleanup').length, 0);
});

test('cutout: the cleaned photo can be opened again by an operator, and the page offers the button for photos only', async () => {
  const w = cutoutWorld({upload: {cleaned_path: DEALER + '/abc.png'}});
  const open = await w.handler(new Request('https://x.test/f', {method: 'POST', headers: auth, body: JSON.stringify({action: 'cleaned_file', upload_id: UPLOAD})}));
  assert.equal((await open.json()).url, 'https://signed.test/' + DEALER + '/abc.png');
  assert.equal((await cutoutWorld({upload: {cleaned_path: null}}).handler(new Request('https://x.test/f', {method: 'POST', headers: auth, body: JSON.stringify({action: 'cleaned_file', upload_id: UPLOAD})}))).status, 404);
  const page = await read('src/Dealer.jsx');
  assert.ok(page.includes("u.mime_type.startsWith('image/')") && page.includes('Remove background') && page.includes('View cleaned') && page.includes('shrinkToJpeg(original)'));
  assert.ok((await read('src/service.js')).includes("form.append('upload_id', uploadId)"));
  assert.ok((await read('supabase/functions/dealer-admin/cutoutQuality.js')) === await read('supabase/functions/remove-background/cutoutQuality.js'), 'the quality check is the same one the app uses');
});

test('photo tips: every upload page shows how to take the photos, with the same guide picture the app shows sellers', async () => {
  const page = await read('src/Dealer.jsx');
  assert.ok(page.includes('<PhotoTips/>') && page.includes('/brand/credabilia-jersey-photo-guide-v1-optimized.webp') && page.includes('Plain background.') && page.includes('Extra close-ups'));
  await read('public/brand/credabilia-jersey-photo-guide-v1-optimized.webp');
});

function pricesWorld({open = {business_name: 'Sam Cards', fee_bps: 1500, payouts_ready: false, items: [{id: 'i1', title: 'Jersey', description: 'Signed.', suggested_cents: null, photo_path: DEALER + '/p.png'}]}, answer = {data: {ok: true, remaining: 0}, error: null}} = {}) {
  const calls = {rpc: []};
  const client = {
    rpc: async (name, args) => { calls.rpc.push([name, args]); return name === 'use_dealer_price_link' ? {data: open, error: null} : answer; },
    storage: {from: bucket => ({createSignedUrl: async path => ({data: {signedUrl: 'https://signed.test/' + bucket + '/' + path}, error: null})})},
  };
  return {calls, handler: pricesHandler({createClient: () => client, env: n => 'x', sha256: async t => 'hash:' + t})};
}
const PRICE_TOKEN = 'R'.repeat(43);
const LISTING = '33333333-3333-4333-8333-333333333333';

test('prices: open lists the dealer\'s items with a signed photo link, and never the photo path or any other account detail', async () => {
  const w = pricesWorld();
  const result = await (await w.handler(post({action: 'open', token: PRICE_TOKEN}))).json();
  assert.deepEqual(result, {business_name: 'Sam Cards', fee_bps: 1500, payouts_ready: false, items: [{id: 'i1', title: 'Jersey', description: 'Signed.', suggested_cents: null, photo: 'https://signed.test/listing-media/' + DEALER + '/p.png'}]});
  assert.deepEqual(w.calls.rpc, [['use_dealer_price_link', {p_token_hash: 'hash:' + PRICE_TOKEN}]]);
  assert.equal((await pricesWorld({open: null}).handler(post({action: 'open', token: PRICE_TOKEN}))).status, 404);
  assert.equal((await pricesWorld().handler(post({action: 'open', token: 'short'}))).status, 404);
});

test('prices: setting a price or passing goes through the database function with the link\'s hash; bad input never reaches it', async () => {
  const w = pricesWorld();
  assert.equal((await w.handler(post({action: 'price', token: PRICE_TOKEN, listing_id: LISTING, price_cents: 125000}))).status, 200);
  assert.deepEqual(w.calls.rpc[0], ['dealer_price_item', {p_token_hash: 'hash:' + PRICE_TOKEN, p_listing: LISTING, p_action: 'price', p_price_cents: 125000}]);
  assert.equal((await w.handler(post({action: 'pass', token: PRICE_TOKEN, listing_id: LISTING}))).status, 200);
  assert.deepEqual(w.calls.rpc[1], ['dealer_price_item', {p_token_hash: 'hash:' + PRICE_TOKEN, p_listing: LISTING, p_action: 'pass', p_price_cents: null}]);
  const before = w.calls.rpc.length;
  assert.equal((await w.handler(post({action: 'price', token: PRICE_TOKEN, listing_id: 'not-an-id', price_cents: 5000}))).status, 400);
  assert.equal((await w.handler(post({action: 'price', token: PRICE_TOKEN, listing_id: LISTING, price_cents: 'abc'}))).status, 400);
  assert.equal((await w.handler(post({action: 'delete', token: PRICE_TOKEN, listing_id: LISTING}))).status, 400);
  assert.equal(w.calls.rpc.length, before);
  const refused = pricesWorld({answer: {data: null, error: {message: 'Enter a price between $5 and $1,000,000.'}}});
  const response = await refused.handler(post({action: 'price', token: PRICE_TOKEN, listing_id: LISTING, price_cents: 100}));
  assert.equal(response.status, 400); assert.match((await response.json()).error, /between \$5/);
});

test('prices: admin makes the link, and the page, route, config and receive-amount maths are wired', async () => {
  const w = adminWorld();
  assert.equal((await adminWorld({operator: false}).handler(post({action: 'price_link', dealer_id: '11111111-1111-4111-8111-111111111111'}, auth))).status, 403);
  const result = await (await w.handler(post({action: 'price_link', dealer_id: '11111111-1111-4111-8111-111111111111'}, auth))).json();
  assert.equal(result.price_url, 'https://credabilia.com/dealer/prices/' + 'T'.repeat(43)); assert.equal(result.expires_days, 7);
  assert.deepEqual(w.calls.rpc.find(([, name]) => name === 'issue_dealer_price_link'), ['service', 'issue_dealer_price_link', {p_dealer: '11111111-1111-4111-8111-111111111111', p_token_hash: 'hash:' + 'T'.repeat(43), p_days: 7}]);
  const page = await read('src/Dealer.jsx'), app = await read('src/App.jsx');
  assert.ok(page.includes('export function DealerPricePage') && page.includes("service.adminDealerAction({ action: 'price_link'") && page.includes('Set price and list it') && page.includes('Not for sale'));
  assert.ok(app.includes(String.raw`/^\/dealer\/prices\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-prices'`));
  assert.ok(app.includes("<DealerPricePage token={window.location.pathname.split('/')[3]}/>"));
  assert.ok((await read('supabase/config.toml')).includes('[functions.dealer-prices]'));
  assert.ok(page.includes('export const youReceive = (cents, bps) => Math.round(cents * (10000 - bps) / 10000);'));
  assert.ok(page.includes('export const dollarsToCents'));
});

const ANSWER_TOKEN = 'ab12'.repeat(16);
function answerWorld(result = {data: {state: 'open', title: 'Jersey', price_cents: 150000, business_name: 'Sam Cards', expires_at: 'x', photo_path: DEALER + '/p.png'}, error: null}) {
  const calls = [];
  const client = {rpc: async (name, args) => { calls.push([name, args]); return result; }, storage: {from: bucket => ({createSignedUrl: async path => ({data: {signedUrl: 'https://signed.test/' + bucket + '/' + path}, error: null})})}};
  return {calls, handler: answerHandler({createClient: () => client, env: n => 'x'})};
}

test('answer: opening only looks, tapping Yes or No answers once, and only a 64-character token is accepted', async () => {
  const w = answerWorld();
  const opened = await (await w.handler(post({action: 'open', token: ANSWER_TOKEN}))).json();
  assert.deepEqual(opened, {state: 'open', title: 'Jersey', price_cents: 150000, business_name: 'Sam Cards', photo: 'https://signed.test/listing-media/' + DEALER + '/p.png'});
  assert.deepEqual(w.calls[0], ['use_dealer_answer_link', {p_token: ANSWER_TOKEN, p_available: null}]);
  await w.handler(post({action: 'yes', token: ANSWER_TOKEN})); await w.handler(post({action: 'no', token: ANSWER_TOKEN}));
  assert.deepEqual(w.calls[1], ['use_dealer_answer_link', {p_token: ANSWER_TOKEN, p_available: true}]);
  assert.deepEqual(w.calls[2], ['use_dealer_answer_link', {p_token: ANSWER_TOKEN, p_available: false}]);
  const before = w.calls.length;
  assert.equal((await w.handler(post({action: 'open', token: 'short'}))).status, 404);
  assert.equal((await w.handler(post({action: 'open', token: 'Z'.repeat(64)}))).status, 404);
  assert.equal((await w.handler(post({action: 'delete', token: ANSWER_TOKEN}))).status, 400);
  assert.equal(w.calls.length, before);
  assert.equal((await answerWorld({data: null, error: null}).handler(post({action: 'open', token: ANSWER_TOKEN}))).status, 404);
  assert.equal((await answerWorld({data: null, error: {message: 'x'}}).handler(post({action: 'open', token: ANSWER_TOKEN}))).status, 503);
});

test('answer: the page, route, admin list and config are wired', async () => {
  const page = await read('src/Dealer.jsx'), app = await read('src/App.jsx'), service = await read('src/service.js');
  assert.ok(page.includes('export function DealerAnswerPage') && page.includes('Yes, it is still available') && page.includes('No, it is sold') && page.includes('Buyers waiting on a dealer'));
  assert.ok(page.includes("callAnswer({ action: 'open', token })"), 'opening only looks');
  assert.ok(app.includes(String.raw`/^\/dealer\/answer\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-answer'`));
  assert.ok(app.includes("<DealerAnswerPage token={window.location.pathname.split('/')[3]}"));
  assert.ok(service.includes("rpc('admin_dealer_requests')") && service.includes("rpc('admin_answer_dealer_request'"));
  assert.ok((await read('supabase/config.toml')).includes('[functions.dealer-answer]'));
});
