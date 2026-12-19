import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_PAGES, itemValuePage, kindOf, salesOf, dollars, allSalesSummary } from '../src/itemValues.js';
import { ARTICLES, articlePage } from '../src/autographArticles.js';
import { SIGNERS } from './signers.js';
import { EXTRA_PAGES, signersIndexPage } from '../api/autograph.js';
import { sitemapUrls } from '../middleware.js';

test('a sale counts as the first object its description names, and only when it was signed', () => {
  assert.equal(kindOf('Single-signed ball, PSA/DNA 9', 'babe-ruth'), 'baseball');
  assert.equal(kindOf('Titleist ball marked with a signature', 'tiger-woods'), 'other', 'a golf ball is not a baseball');
  assert.equal(kindOf('Single-signed Spalding NBA ball in silver marker', 'wilt-chamberlain'), 'other');
  assert.equal(kindOf('Rawlings baseball signed on the sweet spot', 'lebron-james'), 'baseball');
  assert.equal(kindOf('Match-worn, photo-matched and signed Manchester United shirt', 'cristiano-ronaldo'), 'jersey');
  assert.equal(kindOf('Ball signed on the sweet spot, with photos of the signing', 'pete-rose'), 'baseball');
  assert.equal(kindOf('1997-98 Upper Deck Game Jersey card with an on-card autograph', 'michael-jordan'), 'card');
  assert.equal(kindOf('1939 Baseball Centennial first-day cover signed in fountain pen', 'honus-wagner'), 'other');
  assert.equal(kindOf('Signed helmet worn in his 1991 title season', 'ayrton-senna'), 'other', 'a racing helmet is not a football helmet');
  assert.equal(kindOf('Game-worn jersey (the reports we read do not describe it as signed)', 'michael-jordan'), null);
  assert.equal(kindOf('Lot of twelve baseballs, each signed', 'stan-musial'), null, 'bundles say nothing about one item');
  assert.equal(dollars('$1,234'), 1234);
  assert.equal(dollars('about $500'), null);
});

test('every item page is a complete, indexable page with real numbers', () => {
  for (const p of ITEM_PAGES) {
    const html = itemValuePage(p, SIGNERS);
    assert.ok(salesOf(p.kind, SIGNERS).length >= 20, p.slug);
    assert.ok(html.includes(`<link rel="canonical" href="https://credabilia.com/autograph/${p.slug}">`));
    assert.ok(!/noindex|undefined|NaN|\[object/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), p.slug);
    assert.match(html, /"@type":"FAQPage"/);
  }
});

test('the extra pages never clash with a signer, and all are in the sitemap', () => {
  const signerSlugs = new Set(SIGNERS.map(s => s.slug));
  for (const e of EXTRA_PAGES) assert.ok(!signerSlugs.has(e.slug), e.slug);
  const locs = sitemapUrls({ signer_guides: SIGNERS }).map(u => u.loc);
  for (const e of EXTRA_PAGES) assert.ok(locs.includes(`https://credabilia.com/autograph/${e.slug}`), e.slug);
});

test('the guide index answers "how much is an autograph worth" from the real sales', () => {
  const html = signersIndexPage(SIGNERS), sum = allSalesSummary(SIGNERS);
  assert.ok(sum.n > 1000);
  assert.match(html, /<h1>How much is an autograph worth\?<\/h1>/);
  for (const p of ITEM_PAGES) assert.ok(html.includes(`href="/autograph/${p.slug}"`));
  for (const a of ARTICLES) assert.ok(html.includes(`href="/autograph/${a.slug}"`));
});

test('every article cites real pages and renders cleanly', () => {
  for (const a of ARTICLES) {
    const html = articlePage(a);
    assert.ok(a.description.length <= 170, a.slug);
    assert.ok(!/undefined|NaN|\[object/.test(html.replace(/<script[\s\S]*?<\/script>/g, '')), a.slug);
    assert.ok((html.match(/rel="noopener nofollow"/g) || []).length >= 5, `${a.slug} cites its sources`);
  }
});

test('every guide link shows the wide logo when it is shared', async () => {
  const { existsSync } = await import('node:fs');
  for (const html of [signersIndexPage(SIGNERS), itemValuePage(ITEM_PAGES[0], SIGNERS), articlePage(ARTICLES[0])]) {
    const img = html.match(/<meta property="og:image" content="https:\/\/credabilia\.com([^"]+)">/)[1];
    assert.ok(existsSync(new URL('../public' + img, import.meta.url)), img);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  }
});
