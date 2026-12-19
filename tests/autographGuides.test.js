import test from 'node:test';
import assert from 'node:assert/strict';
import { signerPage, signersIndexPage, sourcesOf, createHandler } from '../api/autograph.js';
import { signerPath } from '../src/signerGuides.js';
import { SIGNERS, guideRows } from './signers.js';
import { GUIDE_LIST } from '../src/certificateGuides.js';
import { guidesFor } from '../api/kingdom.js';
import { sitemapUrls } from '../middleware.js';
import vercel from '../vercel.json' with { type: 'json' };

const run = async (handler, signer) => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { this.body = body; } };
  await handler({ query: signer === undefined ? {} : { signer } }, res);
  return res;
};

test('every signer entry is complete and every statement carries an https source', () => {
  assert.ok(SIGNERS.length >= 5);
  assert.equal(new Set(SIGNERS.map(s => s.slug)).size, SIGNERS.length);
  const guideIds = new Set(GUIDE_LIST.map(g => g.id));
  for (const s of SIGNERS) {
    for (const key of ['who', 'whoUrl', 'summary', 'teaser', 'description', 'reviewed']) assert.ok(s[key], `${s.slug} ${key}`);
    assert.ok(s.match.length && s.sales.length >= 8 && s.rarity.length >= 4 && s.factors.length >= 4 && s.checks.length >= 4 && s.caveats.length >= 2, s.slug);
    for (const issuer of s.issuers) assert.ok(guideIds.has(issuer), `${s.slug} links ${issuer}`);
    const cited = [s.whoUrl, ...s.sales, ...s.ranges, ...s.rarity, ...s.factors, ...s.checks].map(x => x.url || x);
    for (const url of cited) assert.match(url, /^https:\/\//, `${s.slug}: ${url}`);
    for (const x of s.sales) assert.ok(x.item && x.price.startsWith('$') && x.when, `${s.slug} sale`);
    for (const x of sourcesOf(s)) assert.ok(s.titles[x.url], `${s.slug} needs a title for ${x.url}`);
  }
});

test('a guide page: price table with sources, rarity, factors, checks, certificate guide links, live items, data and a source list', () => {
  const ruth = SIGNERS.find(s => s.slug === 'babe-ruth');
  const html = signerPage(ruth, {
    listings: [{ id: '11111111-2222-3333-4444-555555555555', title: 'Babe <i>Ruth</i> ball', price_cents: 12500 }, { id: 'bad', title: 'x' }],
    stories: [{ slug: 'one-babe-ruth-ball', title: 'One Babe Ruth Ball' }], videos: [{ video_id: 'NC3cPnjUB6c', title: 'Ruth ball' }],
  });
  assert.match(html, /<title>How Much Is a Babe Ruth Autograph Worth\? \| Credabilia<\/title>/);
  assert.match(signerPage(SIGNERS.find(s => s.slug === 'lou-gehrig')), /<title>Lou Gehrig Autograph Value: What It&#39;s Worth &amp; How to Check It \| Credabilia<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/credabilia.com\/autograph\/babe-ruth">/);
  assert.match(html, /\$623,369/);
  assert.match(html, /Why: how rare they are/);
  assert.match(html, /href="\/certificate\/psa-dna"/);
  assert.match(html, /href="\/item\/11111111-2222-3333-4444-555555555555">Babe &lt;i&gt;Ruth&lt;\/i&gt; ball<\/a> · \$125/);
  assert.ok(!html.includes('/item/bad'));
  assert.match(html, /href="\/kingdom\/one-babe-ruth-ball"/);
  assert.match(html, /youtube.com\/watch\?v=NC3cPnjUB6c/);
  assert.match(html, /"@type":"Person"/);
  assert.match(html, /<ol class="sources">/);
  assert.match(html, /does not authenticate items/);
  assert.ok(!/<script>/.test(html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '')), 'no scripts but structured data');
});

test('a guide can open with the question searchers ask, split its sales into like-with-like groups, carry its own title and link related guides', () => {
  const by = slug => SIGNERS.find(s => s.slug === slug);
  const expect = {
    'muhammad-ali': ['Muhammad Ali Signed Glove Value and Autograph Guide', 'How much is a Muhammad Ali signed glove worth?', ['Worn or used in famous fights', 'Signed, not worn'], 'mike-tyson'],
    'mickey-mantle': ['Mickey Mantle Signed Baseball Card and Autograph Values', 'How much is a signed Mickey Mantle baseball card worth?', ['Signed 1951 Bowman rookie card', 'Other signed cards from his playing years', 'Signed baseballs and photos'], null],
    'mike-tyson': ['Mike Tyson Autograph Value for Gloves, Photos and Trunks', 'How much is a Mike Tyson autograph worth?', ['Worn in his 1985 debut, and original photos from it', 'Signed, not worn'], 'muhammad-ali'],
    'kobe-bryant': ['How Much Is a Kobe Bryant Signature Worth?', 'How much is a Kobe Bryant signature worth?', ['Signed photos and basketballs', 'Game-worn jerseys and one-of-one cards'], 'michael-jordan'],
    'michael-jordan': ['Michael Jordan Autographed Picture and Basketball Values', 'How much is a Michael Jordan autographed picture worth?', ['Signed photos and basketballs', 'Signed jerseys and sneakers, never worn in a game', 'Game-worn jerseys and sneakers', 'Rare signed cards and a signed card box'], 'kobe-bryant'],
    'ted-williams': ['Ted Williams Autograph Value for Baseballs and Photos', 'How much is a Ted Williams signed baseball worth?', ['Signed baseballs', 'Signed photo', 'Group lots and items with many signers', 'From his playing career: uniform, bat and contract'], null],
    'joe-dimaggio': ['Joe DiMaggio Signed Baseball and Autograph Values', 'How much is a Joe DiMaggio signed baseball worth?', ['Baseballs signed by DiMaggio alone', 'Limited-edition ball with a signature graded 10', 'Marilyn Monroe pieces', 'Signed rookie card, and items with other players'], 'marilyn-monroe'],
    'babe-ruth': ['How Much Is a Babe Ruth Autograph Worth?', 'What is a Babe Ruth signed baseball worth?', ['Baseballs signed by Ruth alone', 'Baseballs signed with other people', 'Photos, cards, paper and a contract'], 'lou-gehrig'],
    'magic-johnson': ['Magic Johnson Autograph and Signed Jersey Values', 'How much is a signed Magic Johnson jersey worth?', ['Signed jersey, no game use mentioned', 'Signed jerseys worn in games', 'Signed photos, basketballs and signatures', 'Signed together with other stars'], 'larry-bird'],
  };
  for (const [slug, [title, heading, groups, link]] of Object.entries(expect)) {
    const s = by(slug), html = signerPage(s, { signers: SIGNERS });
    assert.ok(html.includes(`<title>${title} | Credabilia</title>`), `${slug} title`);
    assert.ok(html.includes(`<meta name="description" content="${s.description}">`), `${slug} description`);
    // The question and its answer come first, before the biography and the sales table.
    const question = html.indexOf(`<h2>${heading}</h2>`), bio = html.indexOf(s.who.slice(0, 40)), table = html.indexOf('<table>');
    assert.ok(question > 0 && question < bio && bio < table, `${slug}: question, then biography, then sales`);
    for (const p of s.answer.points) assert.ok(s.titles[p.url], `${slug}: answer source ${p.url} is in the source list`);
    // Every sale sits under a group label, and the labels appear in order, each with its own table.
    assert.ok(s.sales.every(x => groups.includes(x.group)), `${slug}: every sale has a known group`);
    const at = groups.map(g => html.indexOf(`<h3>${g}</h3>`));
    assert.ok(at.every((i, n) => i > 0 && (n === 0 || i > at[n - 1])), `${slug}: group headings in order`);
    assert.equal((html.match(/<table>/g) || []).length, groups.length, `${slug}: one table per group`);
    if (link) assert.ok(html.includes(`href="/autograph/${link}"`), `${slug} links ${link}`);
  }
  assert.ok(signerPage(by('babe-ruth'), { signers: SIGNERS }).includes('href="/autograph/mickey-mantle">Mickey Mantle autograph values</a>'));
  // The answer paragraphs only restate prices that the sales and ranges already carry.
  for (const slug of Object.keys(expect)) {
    const s = by(slug), known = [...s.sales.map(x => x.price), ...s.ranges.map(x => x.range)].join(' ');
    for (const price of s.answer.points.flatMap(p => p.text.match(/\$[\d,]*\d/g) || [])) assert.ok(known.includes(price), `${slug}: ${price} is not in the sales or ranges`);
  }
});

test('the Ali and Ledger guides answer "is it real?" near the top and group every check below', () => {
  const by = slug => SIGNERS.find(s => s.slug === slug);
  const expect = {
    'muhammad-ali': ['How can you tell if a Muhammad Ali signature is authentic?', ['Look at the signature', 'Check the certificate', 'Check the story and the price']],
    'heath-ledger': ['How can you tell if a Heath Ledger autograph is real?', ['Is it handwritten or printed?', 'What to ask the seller for', 'His signature and his certificates']],
  };
  for (const [slug, [heading, groups]] of Object.entries(expect)) {
    const s = by(slug), html = signerPage(s), at = html.indexOf(`<h2>${heading}</h2>`);
    assert.ok(at > 0 && at < html.indexOf('<table>'), slug + ': the answer comes before the sales');
    assert.ok(html.includes('href="#check"') && html.includes('<h2 id="check">'), slug);
    assert.deepEqual([...new Set(s.checks.map(c => c.group))], groups);
    const places = groups.map(g => html.indexOf(`<h3>${g}</h3>`));
    assert.ok(places.every((p, i) => p > html.indexOf('<h2 id="check">') && (i === 0 || p > places[i - 1])), slug);
    for (const c of s.checks) { assert.ok(c.lead || slug === 'heath-ledger', c.text); if (c.url) assert.ok(s.titles[c.url], `${slug}: ${c.url} is in the source list`); }
    assert.ok(s.titles[s.check.url]);
    // Prices in the checks are ones the sales already carry.
    const known = s.sales.map(v => v.price);
    for (const price of [s.check.text, ...s.checks.map(c => c.text)].flatMap(v => v.match(/\$[\d,]*\d/g) || [])) assert.ok(known.includes(price), `${slug}: ${price}`);
    assert.ok(html.includes('<h2>What we could not confirm</h2>'), slug);
  }
  // A guide without these fields is unchanged: one plain list, no extra question.
  const curry = signerPage(by('stephen-curry'));
  assert.ok(!curry.includes('href="#check"') && curry.includes('<h2 id="check">How to check a Stephen Curry autograph</h2>\n<ul>'));
});

test('the index lists every guide; the handler serves guides, 404s unknown ones and survives failed reads', async () => {
  const index = signersIndexPage(SIGNERS);
  for (const s of SIGNERS) assert.ok(index.includes(`href="${signerPath(s.slug)}"`), s.slug);
  const handler = createHandler({ env: () => 'https://x.test', fetcher: async url => { const rows = guideRows(url); if (rows) return { ok: true, json: async () => rows }; throw new Error('down'); } });
  assert.equal((await run(handler)).statusCode, 200);
  const ali = await run(handler, 'muhammad-ali');
  assert.equal(ali.statusCode, 200);
  assert.match(ali.body, /Muhammad Ali autographs/);
  const missing = await run(handler, 'nobody');
  assert.equal(missing.statusCode, 404);
  assert.match(missing.body, /noindex/);
  // When the guides themselves cannot be read, the answer is "try again later", never "does not exist".
  const down = createHandler({ env: () => 'https://x.test', fetcher: async () => { throw new Error('down'); } });
  for (const at of [undefined, 'muhammad-ali', 'signed-baseball-value']) { const res = await run(down, at); assert.equal(res.statusCode, 503); assert.equal(res.headers['Cache-Control'], 'no-store'); assert.equal(res.headers['Retry-After'], '300'); assert.match(res.body, /briefly unavailable/); }
  assert.equal((await run(down, 'how-to-tell-if-an-autograph-is-real')).statusCode, 200, 'an article needs no guide');
});

test('the handler searches listings, stories and videos by the signer\'s names', async () => {
  const asked = [];
  const handler = createHandler({ env: () => 'https://x.test', fetcher: async url => { const rows = guideRows(url); if (!rows) asked.push(decodeURIComponent(url)); return { ok: true, json: async () => rows || [] }; } });
  await run(handler, 'muhammad-ali');
  // Three searches by name, then the guide's own stored search wording (src/seoOverrides.js).
  assert.equal(asked.length, 4);
  for (const url of asked.slice(0, 3)) assert.match(url, /title\.ilike\.\*Muhammad Ali\*,title\.ilike\.\*Cassius Clay\*/);
  assert.match(asked[3], /seo_page_overrides\?select=title,description,focus&page=eq\.\/autograph\/muhammad-ali&limit=1/);
});

test('stories link to the matching guide, guides are routed before the app, reserved and in the sitemap', () => {
  assert.deepEqual(guidesFor('One Babe Ruth Ball Is in the Smithsonian', SIGNERS).map(g => g.slug), ['babe-ruth']);
  assert.deepEqual(guidesFor("Space Jam at 30: What Michael Jordan's Signature Sells For, Plus Kobe Bryant's Jersey", SIGNERS).map(g => g.slug).sort(), ['kobe-bryant', 'michael-jordan']);
  assert.deepEqual(guidesFor('A story about nobody famous', SIGNERS), []);
  const sources = vercel.rewrites.map(r => r.source);
  assert.ok(sources.indexOf('/autograph/:signer([a-z0-9-]+)') < sources.indexOf('/(.*)'));
  const locs = sitemapUrls({ signer_guides: SIGNERS }).map(u => u.loc);
  assert.ok(locs.includes('https://credabilia.com/autograph'));
  assert.ok(locs.includes('https://credabilia.com/autograph/mike-tyson'));
});

test("the site footer links the guides, and the service worker lets the server answer them", async () => {
  const { readFile } = await import("node:fs/promises");
  const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
  const app = await read("src/App.jsx");
  assert.match(app, />Autograph guides<\/a>/);
  assert.match(app, />Certificate guides<\/a>/);
  const denylist = (await read("src/sw.js")).match(/denylist: \[(.*)\],/)[1];
  const rules = denylist.split(", ").map(r => new RegExp(r.slice(1, -1)));
  const served = path => rules.some(r => r.test(path));
  for (const path of ["/autograph", "/autograph/babe-ruth", "/certificate/guides", "/certificate/psa", "/kingdom"]) assert.ok(served(path), path);
  for (const path of ["/", "/certificate", "/certificate?number=1", "/autographs", "/podcast"]) assert.ok(!served(path), path);
  assert.match(signersIndexPage(SIGNERS), /<header><a class="logo" href="\/"><img src="\/brand\/credabilia-logo/);
});

test("every signer is findable by safe names, grouped on the index, and worded correctly", async () => {
  const { searchable } = await import("../api/autograph.js");
  for (const s of SIGNERS) assert.ok(s.match.length && s.match.every(searchable), s.slug + " " + JSON.stringify(s.match));
  assert.ok(!searchable("CR7") && !searchable("2Pac") && !searchable("**"));
  const index = signersIndexPage(SIGNERS);
  for (const heading of ["Sports", "Music", "Movies and TV"]) assert.ok(index.includes(`<button type="button" data-group="${heading}"`) && index.includes(`<li data-group="${heading}">`), heading);
  assert.match(signerPage(SIGNERS.find(s => s.slug === "elvis-presley")), /What an Elvis Presley autograph sells for/);
  assert.match(signerPage(SIGNERS.find(s => s.slug === "the-beatles")), /How to check a Beatles autograph/);
});
