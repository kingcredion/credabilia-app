import test from 'node:test';
import { GUIDE_ONLY_ISSUERS } from '../src/guideOnlyIssuers.js';
import assert from 'node:assert/strict';
import { GUIDES, guidePage, guidesIndexPage, createHandler } from '../api/certificate-guide.js';
import { GUIDE_LIST, guideFor } from '../src/certificateGuides.js';
import { ISSUERS } from '../src/certificates.js';
import { sitemapUrls } from '../middleware.js';
import vercel from '../vercel.json' with { type: 'json' };

const run = async (handler, issuer) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
  await handler({ query: issuer === undefined ? {} : { issuer } }, res);
  return res;
};

test('every named issuer except Other has a guide, each with a unique address', () => {
  assert.deepEqual(GUIDES.map(g => g.id).sort(), [...ISSUERS.filter(i => i.id !== 'other'), ...GUIDE_ONLY_ISSUERS].map(i => i.id).sort());
  assert.equal(new Set(GUIDE_LIST.map(g => g.slug)).size, GUIDE_LIST.length);
  assert.equal(guideFor('psa'), '/certificate/psa-dna');
  assert.equal(guideFor('other'), null);
});

test('a lookup issuer guide: title, steps with the official lookup, profile text, rating, listings and structured data', () => {
  const psa = GUIDES.find(g => g.id === 'psa');
  const html = guidePage(psa, [{ id: '11111111-2222-3333-4444-555555555555', title: 'Signed <b>ball</b>' }, { id: 'bad', title: 'x' }]);
  assert.match(html, /<title>PSA\/DNA Certificate Lookup: How to Verify a PSA\/DNA COA \| Credabilia<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/credabilia.com\/certificate\/psa-dna">/);
  assert.match(html, /href="https:\/\/www.psacard.com\/cert"/);
  assert.ok(html.includes(psa.issuer.profile.summary.slice(0, 40)));
  assert.match(html, /95 out of 100\./);
  assert.match(html, /href="\/item\/11111111-2222-3333-4444-555555555555">Signed &lt;b&gt;ball&lt;\/b&gt;/);
  assert.ok(!html.includes('/item/bad'));
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.match(html, /does not authenticate items/);
});

test('no-lookup and no-number issuers say so and never invent a lookup', () => {
  const mears = guidePage(GUIDES.find(g => g.id === 'mears'));
  assert.match(mears, /<title>How to Verify a MEARS Certificate or Letter/);
  assert.match(mears, /MEARS has no public online lookup/);
  assert.ok(!mears.includes("MEARS's official lookup"));
  const fiterman = guidePage(GUIDES.find(g => g.id === 'fiterman'));
  assert.match(fiterman, /do not carry a number that can be looked up/);
});

test('the overview lists every guide; the handler serves guides, 404s unknown ones and survives a failed listing read', async () => {
  const index = guidesIndexPage();
  for (const g of GUIDES) assert.ok(index.includes(`href="/certificate/${g.slug}"`), g.slug);
  const handler = createHandler({ env: () => 'x', fetcher: async () => { throw new Error('down'); } });
  const overview = await run(handler, 'guides');
  assert.equal(overview.statusCode, 200);
  assert.match(overview.body, /How to verify a memorabilia certificate/);
  const jsa = await run(handler, 'jsa');
  assert.equal(jsa.statusCode, 200);
  assert.match(jsa.body, /How to verify a JSA certificate/);
  const missing = await run(handler, 'nobody');
  assert.equal(missing.statusCode, 404);
  assert.match(missing.body, /noindex/);
});

test('guides are routed before the app and listed in the sitemap', () => {
  const sources = vercel.rewrites.map(r => r.source);
  assert.ok(sources.indexOf('/certificate/:issuer([a-z0-9-]+)') < sources.indexOf('/(.*)'));
  const locs = sitemapUrls({}).map(u => u.loc);
  assert.ok(locs.includes('https://credabilia.com/certificate/guides'));
  assert.ok(locs.includes('https://credabilia.com/certificate/psa-dna'));
});
