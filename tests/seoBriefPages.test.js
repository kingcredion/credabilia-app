import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enrichPages } from '../supabase/functions/seo-daily-brief/pages.js';
import { signerPage } from '../api/autograph.js';
import { SIGNERS } from '../src/signerGuides.js';

const site = 'https://credabilia.com';
const rows = paths => paths.map(path => ({ page: site + path }));
const html = (body, headers = {}) => new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });

test('the actual autograph template supplies existing metadata and preserves the search evidence', async () => {
  const ali = SIGNERS.find(s => s.slug === 'muhammad-ali');
  const page = site + '/autograph/' + ali.slug;
  const row = { page, clicks: 0, impressions: 74, avg_position: 10.9, queries: [{ query: 'signed gloves', impressions: 10 }] };
  const calls = [];
  const [result] = await enrichPages([row], async (url, opts) => {
    calls.push([url, opts]);
    return html(signerPage(ali));
  });
  const [[url, opts]] = calls;
  assert.equal(url, page);
  assert.equal(opts.redirect, 'error');
  assert.equal(opts.credentials, 'omit');
  assert.ok(opts.signal instanceof AbortSignal);
  assert.match(opts.headers['User-Agent'], /Credabilia.*Crawler/);
  assert.deepEqual(Object.keys(opts.headers).sort(), ['Accept', 'User-Agent']);
  const { title, description, headings, excerpt, links, ...evidence } = result;
  assert.deepEqual(evidence, row);
  assert.equal(title, ali.title + ' | Credabilia');
  assert.equal(description, ali.description);
  assert.match(headings[0], /Muhammad Ali autographs/);
  assert.ok(excerpt.includes('Muhammad Ali') && excerpt.length <= 700);
  assert.ok(links.includes(site + '/autograph'));
  assert.ok(links.every(link => link.startsWith(site + '/')));
});

test('only exact public site addresses are fetched, once each, with limited concurrency and six pages maximum', async () => {
  const trusted = rows(['/', '/kingdom/carton', '/certificate/guides', '/item/3a337507-6428-47b4-b50d-400fdf075590', '/category/sports', '/podcast/the-king']);
  const reject = rows(['/account/admin', '/user', '/api/kingdom', '/auth', '/item/private', '/category/other', '/sell?token=x', '/sell#section',
    '/kingdom/../api', '/autograph/%2e%2e', '/sell/', '/category/sports\\admin', '.example.org/sell', '@example.org/sell', ':9999/help', '//sell']);
  reject.push({ page: '/sell' }, { page: 'http://credabilia.com/sell' }, { page: 'https://elsewhere.test/kingdom' }, { page: null });
  const calls = [];
  let active = 0, max = 0;
  const result = await enrichPages([...reject, trusted[0], ...trusted, { page: site + '/help' }], async url => {
    calls.push(url);
    max = Math.max(max, ++active);
    await new Promise(resolve => setTimeout(resolve, 5));
    --active;
    return html('<main><h1>One</h1></main>');
  });
  assert.ok(max <= 3);
  assert.deepEqual(calls, trusted.map(r => r.page));
  assert.deepEqual(result.map(r => r.page), calls);
  assert.equal(result[0].description, '');
  assert.equal(result[0].title, '');
});

test('extracts text and safe editorial links while omitting script, styling, navigation and duplicates', async () => {
  const [result] = await enrichPages(rows(['/kingdom']), async () => html(
    '<head><title>A &amp; B</title><meta content="&#x41; &quot;card&quot;" name="description"></head><main>' +
    '<script><h1>script text</h1></script><!-- <h1>comment</h1> --><style>CSS</style><nav>Navigation</nav>' +
    '<h1>Test&nbsp;story</h1><h2>Price &#38; details</h2><p>Text</p><a data-href="/sell" href="/certificate/psa">Check</a>' +
    '<a href="/certificate/psa">Duplicate</a><a href="https://credabilia.com/autograph">View</a><a href="/admin">Admin</a>' +
    '<a href="/kingdom">Self</a><a href="//off.test/sell">Off-site</a><a href="/sell?ref=x">Tracking</a><a href="javascript:x">Other</a></main>'));
  assert.equal(result.title, 'A & B');
  assert.equal(result.description, 'A "card"');
  assert.deepEqual(result.headings, ['Test story', 'Price & details']);
  assert.deepEqual(result.links, [site + '/certificate/psa', site + '/autograph']);
  assert.doesNotMatch(result.excerpt, /script text|comment|CSS|Navigation/);
});

test('a missing, redirected, unreachable, empty or non-HTML page does not suppress the rest', async () => {
  const pages = rows(['/sell', '/certificate', '/help', '/autograph', '/kingdom', '/podcast']);
  const responses = [
    () => new Response('Missing', { status: 404 }),
    () => Response.redirect('https://elsewhere.test/'),
    () => { throw new DOMException('timed out', 'TimeoutError'); },
    () => html('<body><div id="root"></div></body>'),
    () => Response.json({ error: 'missing' }),
    () => html('<main>Only remaining page</main>')
  ];
  const results = await enrichPages(pages, async () => responses.shift()());
  assert.deepEqual(results.map(r => r.page), [site + '/podcast']);
});

test('skips excluded pages, conflicting canonicals and oversized declared or streamed bodies', async () => {
  const pages = rows(['/sell', '/certificate', '/help', '/autograph', '/kingdom', '/podcast']);
  const responses = [
    () => html('<meta name="robots" content="noindex,follow"><main>Hidden</main>'),
    () => html('<main>Hidden</main>', { 'x-robots-tag': 'noindex' }),
    () => html('<link rel="canonical" href="https://credabilia.com/"><main>Fallback</main>'),
    () => html('<main>Too long</main>', { 'content-length': '900000' }),
    () => html('<main>' + 'x'.repeat(300000) + '</main>'),
    () => html('<main>Correct size</main>')
  ];
  const results = await enrichPages(pages, async () => responses.shift()());
  assert.deepEqual(results.map(r => r.page), [site + '/podcast']);
});
