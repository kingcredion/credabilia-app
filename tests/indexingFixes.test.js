import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { signerPage } from '../api/autograph.js';
import { guidePage, GUIDES } from '../api/certificate-guide.js';
import { SIGNERS } from './signers.js';
import { guideRing } from '../src/guideNeighbors.js';
import { redirectTarget } from '../src/retiredUrls.js';
import { STATIC_PAGES } from '../src/seoText.js';
import { summaryOf } from '../supabase/functions/podcast-sync/feed.js';

test('every guide links to others of its kind and is linked from as many, never from the index alone', () => {
  const linkedFrom = new Map();
  for (const s of SIGNERS) {
    const ring = guideRing(s, SIGNERS);
    assert.ok(ring.length >= 2 && ring.length <= 6, s.slug);
    assert.ok(!ring.includes(s) && new Set(ring).size === ring.length, s.slug);
    for (const x of ring) { assert.equal(x.group || 'Sports', s.group || 'Sports'); linkedFrom.set(x.slug, (linkedFrom.get(x.slug) || 0) + 1); }
  }
  for (const s of SIGNERS) assert.ok(linkedFrom.get(s.slug) >= 2, s.slug);
  const mantle = signerPage(SIGNERS.find(s => s.slug === 'mickey-mantle'), { signers: SIGNERS });
  assert.match(mantle, /<h2>More autograph guides<\/h2>/);
  assert.match(mantle, /<a href="\/autograph\/ted-williams">Ted Williams autograph value<\/a>/);
});

test('certificate guides link to each other and to the autograph guides', () => {
  for (const g of GUIDES) { const html = guidePage(g); assert.equal((html.match(/ certificates<\/a><\/li>/g) || []).length, 6, g.slug); assert.match(html, /href="\/autograph"/); }
});

test('a guide address with capitals or an extra slash goes to the real page, and correct addresses are left alone', () => {
  assert.equal(redirectTarget('/Autograph/Madonna'), '/autograph/madonna');
  assert.equal(redirectTarget('/autograph/madonna/'), '/autograph/madonna');
  assert.equal(redirectTarget('/CERTIFICATE/PSA-DNA/'), '/certificate/psa-dna');
  assert.equal(redirectTarget('/autograph/'), '/autograph');
  assert.equal(redirectTarget('/Terms'), '/terms');
  for (const path of ['/autograph', '/autograph/madonna', '/certificate/guides', '/kingdom', '/kingdom/videos', '/kingdom/credabilia-founder-ad.mp4', '/terms', '/', '/king', '/item/ABC', '/auth/Callback']) assert.equal(redirectTarget(path), null, path);
});

test('the middleware runs on guide addresses, keeps tracking on a redirect, and leaves real guides to their own pages', async () => {
  process.env.VITE_SUPABASE_URL ||= 'https://x.supabase.co'; process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||= 'k';
  const { default: middleware, config } = await import('../middleware.js');
  for (const path of ['/autograph/:slug', '/certificate/:slug', '/kingdom/:slug', '/:section([A-Z][A-Za-z]*)/:slug([^/.]+)']) assert.ok(config.matcher.includes(path), path); // the host matches the first part of an address exactly, so capitals need their own rule
  const go = (path, ua) => middleware(new Request('https://credabilia.com' + path, { headers: { 'user-agent': ua } }));
  const moved = await go('/autograph/Madonna/?utm_source=x', 'Mozilla/5.0');
  assert.equal(moved.status, 308); assert.equal(moved.headers.get('location'), 'https://credabilia.com/autograph/madonna?utm_source=x');
  assert.equal((await go('/autograph/madonna', 'Googlebot/2.1')).headers.get('x-middleware-next'), '1');
});

test('the Managed and lookup pages tell search engines what they tell people', async () => {
  const managed = STATIC_PAGES['sell-for-me'], lookup = STATIC_PAGES.certificate;
  assert.equal(managed.sections[0].steps.length, 5);
  assert.equal(lookup.sections[0].links.length, 20);
  const page = await readFile(new URL('../src/Handled.jsx', import.meta.url), 'utf8'), tool = await readFile(new URL('../src/CertificateLookup.jsx', import.meta.url), 'utf8');
  assert.match(page, /HANDLED_STEPS\.map/); assert.match(page, /\{HANDLED_PAID\[2\]\}/);
  assert.match(tool, /\{LOOKUP_NOTE\}/); assert.match(tool, /GUIDE_LIST\.map/);
});

test('an episode summary says what the episode is about, not the notice every episode carries', () => {
  const notice = 'King Credion is an AI character. In the AI-hosted episodes, the voices are cloned.';
  assert.equal(summaryOf(notice + '\n\nFollow The Memorabilia Kingdom Podcast so you never miss an episode.\n\nOne $250 spot became $3.24 million.\n\n👑 Explore the Kingdom'), 'One $250 spot became $3.24 million.');
  assert.equal(summaryOf(notice), notice, 'with nothing else to say, the notice is kept');
  assert.equal(summaryOf('A plain story.'), 'A plain story.');
});

test('every Kingdom story links to others, the list failing never breaks a story, and titles are escaped', async () => {
  const { storyPage } = await import('../api/kingdom.js');
  const list = ['a', 'b', 'c', 'd', 'e', 'f'].map(slug => ({ slug, title: slug === 'b' ? '<b>B</b>' : 'Story ' + slug })), linked = new Map();
  const story = slug => ({ slug, title: 'Story ' + slug, description: 'd', published_on: '2026-12-01', sections: [] });
  for (const { slug } of list) for (const m of storyPage(story(slug), [], list).split('More stories')[1].matchAll(/<li><a href="\/kingdom\/([a-z]+)"/g)) { assert.notEqual(m[1], slug); linked.set(m[1], (linked.get(m[1]) || 0) + 1); }
  for (const { slug } of list) assert.equal(linked.get(slug), 4, slug);
  assert.ok(!storyPage(story('a'), [], list).includes('<b>B</b>'));
  assert.ok(!storyPage(story('a'), [], []).includes('More stories'));
  const page = await readFile(new URL('../public/kingdom/john-lennon-guitar.html', import.meta.url), 'utf8');
  assert.match(page, /<h2>More stories<\/h2>/);
});

test('the YouTube link works in any spelling, also for people whose browser kept a copy of the site', async () => {
  for (const path of ['/YT', '/Yt', '/yt/']) assert.equal(redirectTarget(path), '/yt', path);
  assert.equal(redirectTarget('/yt'), null);
  const config = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(config.redirects.some(r => r.source === '/yt' && r.destination.startsWith('/?utm_source=youtube')));
  const rules = (await readFile(new URL('../src/sw.js', import.meta.url), 'utf8')).match(/denylist: \[(.*)\],/)[1].split(', ').map(r => { const [, body, flags] = r.match(/^\/(.*)\/([a-z]*)$/); return new RegExp(body, flags); });
  const toServer = path => rules.some(rule => rule.test(path));
  for (const path of ['/yt', '/YT', '/yt/', '/sell/start', '/kingcredion', '/founding', '/autograph/madonna']) assert.ok(toServer(path), path);
  for (const path of ['/', '/king', '/sell', '/ytfan', '/homerun']) assert.ok(!toServer(path), path);
});
