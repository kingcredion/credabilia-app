import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/seo-daily-brief/handler.js';

const day = '2026-12-12';
const page = 'https://credabilia.com/autograph/muhammad-ali';
const ai = 'https://api.openai.com/v1/responses';
const query = { query: 'muhammad ali signed gloves worth', impressions: 10, clicks: 0, avg_position: 14.2 };
const candidate = { page, clicks: 0, impressions: 74, avg_position: 10.9, queries: [query] };
const snapshot = { newest_day: day, last_7_days: { clicks: 5, impressions: 380, position: 14.3 },
  previous_7_days: { clicks: 1, impressions: 41, position: 16 }, pages: [candidate], top_queries: [query] };
const action = {
  page, query: query.query, reason: 'People want help comparing signed gloves.',
  title: 'Muhammad Ali signed gloves and autographs | Credabilia',
  description: 'Explore Muhammad Ali autographs and learn how to compare signed gloves.',
  content: 'Add a short comparison of signature placement and glove style.', link_from: '', anchor: ''
};
const draft = { actions: [action], articles: [] };
const html = '<html><head><link rel="canonical" href="' + page + '"><title>Ali &amp; gloves</title>' +
  '<meta name="description" content="A guide to gloves."></head><body><main><h1>Gloves</h1>' +
  '<script>private-script</script><p>Glove sizes vary.</p><a href="https://outside.example/">Related</a></main></body></html>';
const htmlResponse = () => new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } });
const aiResponse = value => Response.json({ status: 'completed', output: [
  { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }
] });
const role = 'test-worker-credential', token = 'test-model-credential';
const secretMessage = 'private upstream message';

async function run({
  method = 'POST', authorization = 'Bearer ' + role, config = {}, claim = snapshot, claimFailure = false,
  save = { data: true }, getPage = htmlResponse, getDraft = () => aiResponse(draft)
} = {}) {
  const calls = [], clients = [], fetches = [];
  const env = name => ({ SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'public-test-key',
    OPENAI_API_KEY: token, ...config })[name];
  const handler = createHandler({ env,
    createClient(...args) {
      clients.push(args);
      return { async rpc(name, params) {
        calls.push({ name, params });
        if (args[2].global.headers.Authorization !== 'Bearer ' + role) return { error: { code: '42501' } };
        if (name === 'seo_claim_brief') return claimFailure ? { error: new Error(secretMessage) } : { data: claim };
        if (name === 'seo_finish_brief') return save;
        throw new Error('Unexpected RPC');
      } };
    },
    async fetchFn(url, init) {
      fetches.push({ url, init });
      return url === ai ? getDraft() : getPage(url);
    }
  });
  const response = await handler(new Request('https://db.example/functions/v1/seo-daily-brief', {
    method, headers: authorization ? { authorization } : {},
    body: method === 'POST' ? JSON.stringify({ pages: ['https://outside.example/'], model: 'untrusted-model' }) : undefined
  }));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  const saved = calls.find(c => c.name === 'seo_finish_brief')?.params;
  // The response is a small status only. Never echo a failure body or persist raw HTML or prompts.
  assert.doesNotMatch(JSON.stringify([body, saved]), /private upstream message|test-worker-credential|test-model-credential|private-script|<html>|<h1>|outside\.example|untrusted-model/);
  return { status: response.status, body, calls, saved, clients, fetches };
}

test('only a service POST can claim a day or initiate a paid review', async () => {
  for (const [options, status] of [
    [{ method: 'GET' }, 405], [{ authorization: '' }, 401], [{ authorization: 'Basic member' }, 401],
    [{ config: { SUPABASE_ANON_KEY: undefined } }, 401]
  ]) {
    const r = await run(options);
    assert.equal(r.status, status);
    assert.deepEqual([r.clients, r.calls, r.fetches], [[], [], []]);
  }
  const member = await run({ authorization: 'Bearer member' });
  assert.equal(member.status, 403);
  assert.equal(member.clients[0][1], 'public-test-key');
  assert.equal(member.clients[0][2].global.headers.Authorization, 'Bearer member');
  assert.deepEqual(member.calls.map(c => c.name), ['seo_claim_brief']);
  assert.deepEqual(member.fetches, []);
});

test('no new day or a failed claim makes no network request and does not overwrite a prior review', async () => {
  for (const options of [{ claim: null }, { claim: {} }, { claimFailure: true }]) {
    const r = await run(options);
    assert.equal(r.status, options.claimFailure ? 503 : 200);
    assert.deepEqual(r.body, options.claimFailure ? { error: 'Could not start SEO review.' } : { skipped: true });
    assert.deepEqual(r.calls.map(c => c.name), ['seo_claim_brief']);
    assert.equal(r.fetches.length, 0);
  }
});

test('daily worker saves the draft next to real page and query figures without forwarding credentials or arbitrary URLs', async () => {
  const invalid = ['https://outside.example/', 'https://credabilia.com/account/admin', page + '?token=private',
    'http://credabilia.com/', 'https://credabilia.com.example/', 'https://credabilia.com/api/seo'];
  const r = await run({ claim: { ...snapshot, pages: [...invalid.map(page => ({ page })), candidate, candidate] } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { ready: true, data_day: day });
  assert.deepEqual(r.calls.map(c => c.name), ['seo_claim_brief', 'seo_finish_brief']);
  assert.deepEqual(r.fetches.map(f => f.url), [page, ai]);
  const [{ init: crawl }, { init: model }] = r.fetches;
  assert.equal(crawl.method, 'GET');
  assert.equal(crawl.credentials, 'omit');
  assert.equal(crawl.redirect, 'error');
  assert.doesNotMatch(JSON.stringify(crawl), /test-worker-credential|test-model-credential|authorization/i);
  assert.equal(model.headers.Authorization, 'Bearer ' + token);
  assert.doesNotMatch(model.body, /private-script|test-worker-credential|test-model-credential|outside\.example|<html>|<h1>|untrusted-model/);
  assert.ok(JSON.parse(JSON.parse(model.body).input).pages[0].excerpt.includes('Glove sizes vary.'));
  assert.deepEqual(r.saved, { p_day: day, p_issue: null, p_document: {
    ...draft, model: 'gpt-6.3-astra', evidence: [{ ...candidate, title: 'Ali & gloves', description: 'A guide to gloves.' }],
    top_queries: [query]
  } });
});

test('missing key, rejected pages and upstream failures record only a safe reason and never a partial draft', async () => {
  for (const [options, code, urls] of [
    [{ config: { OPENAI_API_KEY: '' } }, 'SEO_NO_KEY', []],
    [{ claim: { ...snapshot, pages: [{ page: 'https://outside.example/' }] } }, 'SEO_NO_INPUT', []],
    [{ getPage: () => new Response(secretMessage, { status: 503 }) }, 'SEO_NO_INPUT', [page]],
    [{ getDraft: () => { throw new Error(secretMessage); } }, 'SEO_UNAVAILABLE', [page, ai]],
    [{ getDraft: () => aiResponse({ ...draft, actions: [{ ...action, link_from: 'https://outside.example/', anchor: 'link' }] }) }, 'SEO_INVALID_OUTPUT', [page, ai]]
  ]) {
    const r = await run(options);
    assert.equal(r.status, 502);
    assert.deepEqual(r.body, { error: code });
    assert.deepEqual(r.saved, { p_day: day, p_document: null, p_issue: code });
    assert.deepEqual(r.fetches.map(f => f.url), urls);
  }
});

test('a rejected or failed save does not report success or make a second model request', async () => {
  for (const save of [{ data: false }, { data: null, error: { message: secretMessage } }]) {
    const r = await run({ save });
    assert.equal(r.status, 503);
    assert.deepEqual(r.body, { error: 'Could not save SEO review.' });
    assert.deepEqual(r.fetches.map(f => f.url), [page, ai]);
    assert.deepEqual(r.calls.map(c => c.name), ['seo_claim_brief', 'seo_finish_brief']);
  }
});
