import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SIGNERS, guideRows } from './signers.js';
import { FOCUSES, checkProposal, checkWording, focusAnswer, focusFor, focusSales, reviewOverride, slugOfPage, withOverride } from '../src/seoOverrides.js';
import { signerPage, sourcesOf, createHandler as guideHandler } from '../api/autograph.js';
import { createHandler as checkHandler } from '../api/seo-check.js';
import { judge, styleOf } from '../supabase/functions/seo-autopilot/judge.js';
import { createHandler } from '../supabase/functions/seo-autopilot/handler.js';

const curry = SIGNERS.find(s => s.slug === 'stephen-curry'), ali = SIGNERS.find(s => s.slug === 'muhammad-ali');
const prices = text => text.match(/\$[\d,]*\d(?:\.\d\d)?/g) || [];

test('wording the autopilot may store carries no numbers, claims or other subjects', () => {
  const ok = 'Stephen Curry Signed Jersey and Autograph Values';
  assert.deepEqual(checkWording('title', ok, curry), { text: ok });
  for (const [title, reason] of [
    ['Stephen Curry Jerseys From $510 and Autograph Values', 'characters'], ['Stephen Curry Autographs: 15 Real Sales and Values', 'characters'],
    ['Best Stephen Curry Autograph Values for Collectors', 'claim'], ['Guaranteed Authentic Stephen Curry Signed Jerseys', 'claim'],
    ['Stephen Curry Signed Jersey Values <b>now</b>', 'characters'], ['Signed Jersey and Autograph Values for Collectors', 'name'],
    ['Stephen Curry and His Golden State Years', 'subject'], ['Curry', 'length'], ['STEPHEN CURRY AUTOGRAPH VALUE', 'style'],
    ['Stephen Curry Autograph Value at credabilia.com', 'claim'], ['', 'empty'], [null, 'empty'],
  ]) assert.equal(checkWording('title', title, curry).reason, reason, String(title));
  assert.equal(checkWording('description', 'Too short for Stephen Curry.', curry).reason, 'length');
  // Every guide's name can be recognised in a title, including "Pelé", "Cal Ripken Jr." and "The Beatles".
  for (const s of SIGNERS) assert.ok(checkWording('title', `${s.name.replace(/^The /, '')} Autograph Value Guide`.padEnd(15, '.'), s).text || s.name.length > 40 || /\d/.test(s.name), s.slug);
});

test('wording may only name items the guide covers', () => {
  assert.equal(checkWording('title', 'Stephen Curry Signed Guitar and Autograph Values', curry).reason, 'item not in the guide');
  assert.equal(checkWording('description', 'Compare Stephen Curry autograph prices for signed helmets and hockey pucks, and learn what moves the value.', curry).reason, 'item not in the guide');
  assert.ok(checkWording('title', 'Stephen Curry Signed Basketball and Jersey Values', curry).text);
  // No guide's own wording is refused by this rule.
  for (const s of SIGNERS) for (const kind of ['title', 'description']) if (s[kind]) assert.notEqual(checkWording(kind, s[kind].replace(/[$\d,]+/g, ''), s).reason, 'item not in the guide', s.slug);
});

test('the opening answer only restates rows of the guide\'s own sales table', () => {
  let guides = 0;
  for (const s of SIGNERS) for (const key of Object.keys(FOCUSES)) {
    const rows = focusSales(s, key), answer = focusAnswer(s, key);
    if (rows.length < 2) { assert.equal(answer, null); continue; }
    guides++;
    // A sale's own description may mention an earlier price ("it sold for $66,000 in 2015"); that is still the guide's wording.
    const known = s.sales.flatMap(x => [x.price, ...prices(x.item), ...prices(x.where || '')]), urls = s.sales.map(x => x.url);
    for (const p of answer.points) {
      for (const price of prices(p.text)) assert.ok(known.includes(price), `${s.slug} ${key}: ${price} is not a sale`);
      if (p.url) assert.ok(urls.includes(p.url), `${s.slug} ${key}: source is not one of the guide's`);
    }
    // Each row shown is a whole row: its price sits beside its own item.
    for (const p of answer.points.slice(1)) assert.ok(s.sales.some(x => p.text.startsWith(`${x.price}: ${x.item} (`) && p.url === x.url), `${s.slug} ${key}`);
    for (const x of rows) assert.match(x.item, /signed|autograph|signature|inscribed/i);
  }
  assert.ok(guides > 100);
  // Lots, pieces several people signed, and things that only came with the item sold stay out.
  assert.ok(focusSales(curry, 'jersey').every(x => !/lot of/i.test(x.item)));
  assert.ok(focusSales(curry, 'basketball').every(x => !/Klay Thompson|Kobe Bryant/.test(x.item)));
  assert.ok(focusSales(ali, 'glove').every(x => /signed/i.test(x.item)), 'unsigned fight-worn gloves are not "signed gloves"');
  assert.equal(focusFor('how much is a signed curry jersey worth'), 'jersey');
  assert.equal(focusFor('wayne gretzky rookie card signed'), 'card');
  assert.equal(focusFor('stephen curry autograph value'), '');
  assert.equal(focusFor('how much is a signed mickey mantle baseball card worth'), 'card', 'a baseball card is a card');
  assert.equal(focusFor('babe ruth signed baseball value'), 'baseball');
  assert.equal(focusFor('Lead with the signed shirt auction results. Explain why rare signed cards are not useful comparisons for shirt owners.'), 'jersey');
});

test('a stored change is applied through the rules, or not at all', () => {
  const stored = { title: 'Stephen Curry Signed Jersey and Autograph Values', description: 'What is a signed Stephen Curry jersey worth? Compare auction results for signed jerseys and game-used pieces.', focus: 'jersey' };
  const shown = withOverride(curry, stored), html = signerPage(shown);
  assert.match(html, /<title>Stephen Curry Signed Jersey and Autograph Values \| Credabilia<\/title>/);
  assert.match(html, /<h2>How much is a signed Stephen Curry jersey worth\?<\/h2>/);
  assert.ok(html.indexOf('How much is a signed Stephen Curry jersey worth?') < html.indexOf(curry.who.slice(0, 30)), 'the answer comes before the biography');
  for (const p of shown.answer.points) if (p.url) assert.ok(sourcesOf(shown).some(x => x.url === p.url));
  // Anything that breaks a rule is dropped and the guide's own wording shows.
  const bad = withOverride(curry, { title: 'Best Curry Autographs, Guaranteed', description: 'Jerseys from $5', focus: 'guitar' });
  assert.equal(bad, curry);
  assert.equal(withOverride(curry, null), curry); assert.equal(withOverride(curry, 'x'), curry); assert.equal(withOverride(curry, { focus: '__proto__' }), curry);
  // A hand-written opening is never replaced.
  assert.equal(reviewOverride(ali, { focus: 'glove' }).rejected.focus, 'hand-written');
  assert.equal(withOverride(ali, { focus: 'glove' }), ali);
});

test('the guide page reads its stored change and survives a missing one', async () => {
  const page = async rows => {
    let html = '';
    const res = { setHeader() {}, end(body) { html = body; } };
    const fetcher = async url => ({ ok: true, json: async () => guideRows(url) || (url.includes('seo_page_overrides') ? rows : []) });
    await guideHandler({ env: () => 'https://x.test', fetcher })({ query: { signer: 'stephen-curry' } }, res);
    return html;
  };
  assert.match(await page([{ title: 'How Much Is a Stephen Curry Autograph Worth?', description: null, focus: null }]), /<title>How Much Is a Stephen Curry Autograph Worth\? \| Credabilia<\/title>/);
  assert.match(await page([]), /<title>Stephen Curry Autograph Value: What It&#39;s Worth &amp; How to Check It \| Credabilia<\/title>/);
  assert.match(await page([{ title: 'Curry autographs from $1', description: null, focus: null }]), /<title>Stephen Curry Autograph Value: What It&#39;s Worth/);
});

test('the check endpoint answers what may change and nothing else', async () => {
  const read = async url => ({ ok: true, json: async () => guideRows(url) }), down = async () => { throw new Error('down'); };
  const call = async (method, body, fetcher = read) => { const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } }; await checkHandler({ env: () => 'https://x.test', fetcher })({ method, body }, res); return res; };
  const good = JSON.parse((await call('POST', { page: '/autograph/stephen-curry', title: 'Stephen Curry Signed Jersey and Autograph Values', description: '', query: 'how much is a signed curry jersey worth' })).body);
  assert.deepEqual(good.accepted, { title: 'Stephen Curry Signed Jersey and Autograph Values', focus: 'jersey' });
  assert.equal(JSON.parse((await call('POST', { page: '/sell', title: 'x' })).body).known, false);
  assert.equal((await call('GET')).statusCode, 405); assert.equal((await call('POST', 'not json')).statusCode, 400);
  assert.equal((await call('POST', { page: '/autograph/stephen-curry', title: 'x' }, down)).statusCode, 503, 'an outage is not "no such guide"');
  assert.deepEqual(checkProposal({ page: '/autograph/wayne-gretzky', title: 'Wayne Gretzky Autograph Value by Item and Grade', hint: 'Add a section about what an autographed card is worth.' }, SIGNERS.find(s => s.slug === 'wayne-gretzky')).accepted,
    { title: 'Wayne Gretzky Autograph Value by Item and Grade', focus: 'card' });
  assert.equal(slugOfPage('/autograph/../admin'), null);
});

test('a change is judged beside the guides nobody touched, and only on proof', () => {
  const w = (clicks, impressions, position = 9) => ({ clicks, impressions, position });
  const others = { before: w(60, 3000), after: w(120, 6000) }, status = (before, after, rest = {}) => judge({ guide: { before, after }, others, ...rest }).status;
  // The whole site doubled. A guide that only doubled with it did not win; one that did far more or far less is clear.
  assert.equal(status(w(30, 1000), w(45, 1500)), 'flat');
  assert.equal(status(w(30, 1000), w(110, 1500)), 'kept');
  assert.equal(status(w(30, 1000), w(12, 1500)), 'reverted');
  // A handful of clicks is luck as often as not: measure for longer, and at the last look leave it as no clear difference.
  assert.equal(status(w(0, 120), w(3, 300)), 'wait');
  assert.equal(status(w(0, 120), w(3, 300), { look: 30 }), 'wait');
  assert.equal(status(w(0, 120), w(3, 300), { look: 44 }), 'flat');
  assert.equal(judge({}).status, 'wait'); assert.equal(judge({ look: 44 }).status, 'flat');
  // Falling down the results and shown far less is put back. A guide that is shown more than before is not, however much the others grew.
  assert.equal(status(w(2, 400, 8), w(1, 100, 19)), 'reverted');
  assert.equal(judge({ guide: { before: w(2, 150, 9), after: w(8, 500, 15) }, others: { before: w(5, 400), after: w(60, 5000, 12) } }).status, 'wait');
  // The other guides' click rate rose threefold; so did this one's. Not a win.
  assert.equal(judge({ guide: { before: w(10, 1000), after: w(30, 1000) }, others: { before: w(30, 3000), after: w(90, 3000) } }).status, 'flat');

  // A change that did nothing must almost never be called a win (locked in for good) or a loss (undone). Fixed random numbers, so this never flickers.
  let seed = 7; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const clicks = mean => { let k = 0, p = random(); const limit = Math.exp(-mean); while (p > limit) { k++; p *= random(); } return k; };
  for (const [before, after, rate] of [[100, 300, 0.015], [150, 600, 0.03], [300, 1500, 0.015], [1000, 1500, 0.03]]) {
    const seen = { kept: 0, reverted: 0 };
    for (let i = 0; i < 3000; i++) { const s = judge({ guide: { before: w(clicks(before * rate), before), after: w(clicks(after * rate), after) }, others: { before: w(clicks(3000 * rate), 3000), after: w(clicks(6000 * rate), 6000) } }).status; if (s in seen) seen[s]++; }
    assert.ok(seen.kept < 60 && seen.reverted < 90, `${before} to ${after}: ${JSON.stringify(seen)} of 3000`);
  }
  assert.equal(styleOf({ title: 'How Much Is a Lionel Messi Autograph Worth?' }), 'question');
  assert.equal(styleOf({ title: 'Stephen Curry Signed Jersey and Autograph Values', focus: 'jersey' }), 'item');
  assert.equal(styleOf({ title: 'Wayne Gretzky Autograph Value by Item and Grade' }), 'plain');
});

function run({ work, checks = {}, finishError = null }) {
  const calls = { rpc: [], fetch: [] };
  const createClient = () => ({ rpc: async (name, args) => { calls.rpc.push([name, args]); return name === 'seo_autopilot_claim' ? { data: work } : { data: { pages: (args.p_run.changes || []).map(c => c.page) }, error: finishError }; } });
  const fetchFn = async (url, init) => {
    calls.fetch.push([url, init]);
    if (url.endsWith('/api/seo-check')) { const body = JSON.parse(init.body); const answer = checks[body.page]; return answer === undefined ? { ok: false } : { ok: true, json: async () => ({ page: body.page, known: true, rejected: {}, ...answer }) }; }
    return { ok: true };
  };
  const handler = createHandler({ createClient, env: () => 'key', fetchFn });
  return { calls, send: (method = 'POST', auth = 'Bearer service') => handler(new Request('https://x/functions/v1/seo-autopilot', { method, headers: auth ? { authorization: auth } : {} })) };
}

test('the daily run only carries what the site accepted, and stops when switched off', async () => {
  const off = run({ work: { enabled: false } });
  assert.deepEqual(await (await off.send()).json(), { off: true });
  assert.equal(off.calls.rpc.length, 1); assert.equal(off.calls.fetch.length, 0);
  assert.equal((await run({ work: {} }).send('GET')).status, 405);
  assert.equal((await run({ work: {} }).send('POST', '')).status, 401);

  const a = page => ({ page, title: 'T ' + page, description: 'D', query: 'q', content: 'c' });
  const work = { enabled: true, data_day: '2026-12-16', due: [{ id: 8, look: 16, page: '/autograph/pele', guide: {}, others: {} }, { id: 7, look: 44, page: '/autograph/babe-ruth', guide: { before: { clicks: 0, impressions: 10 }, after: { clicks: 0, impressions: 12 } }, others: {} }],
    actions: [a('/autograph/wayne-gretzky'), a('/autograph/lionel-messi'), a('/autograph/stephen-curry'), a('/autograph/pele'), a('/admin')],
    skipped: [{ page: 'https://credabilia.com/', reason: 'only autograph guides are changed automatically' }] };
  const r = run({ work, checks: {
    '/autograph/wayne-gretzky': { accepted: { title: 'Wayne Gretzky Autograph Value by Item and Grade', focus: 'card' } },
    '/autograph/lionel-messi': { accepted: {}, rejected: { title: 'claim' } },
  } });
  assert.deepEqual(await (await r.send()).json(), { changed: 1, judged: 1, held: 3 });
  const sent = r.calls.rpc[1][1].p_run;
  assert.deepEqual(sent.changes, [{ page: '/autograph/wayne-gretzky', title: 'Wayne Gretzky Autograph Value by Item and Grade', description: '', focus: 'card', style: 'item', note: '' }]);
  assert.deepEqual(sent.verdicts.map(v => [v.id, v.status]), [[7, 'flat']]);
  assert.deepEqual(sent.held.map(h => h.page), ['https://credabilia.com/', '/autograph/lionel-messi', '/autograph/stephen-curry']);
  assert.match(sent.held[1].reason, /title \(claim\)/);
  // Only the first three suggestions are considered; the check never carries a key or a cookie; changed guides go to IndexNow.
  assert.equal(r.calls.fetch.filter(c => c[0].endsWith('/api/seo-check')).length, 3);
  for (const [, init] of r.calls.fetch) assert.ok(!/authorization|cookie|apikey/i.test(JSON.stringify(init.headers)));
  const ping = r.calls.fetch.find(c => c[0].includes('indexnow'));
  assert.deepEqual(JSON.parse(ping[1].body).urlList, ['https://credabilia.com/autograph/wayne-gretzky']);
});

test('when the site cannot be reached the day stays open and only the verdicts are saved', async () => {
  const work = { enabled: true, data_day: '2026-12-16', skipped: [], actions: [{ page: '/autograph/pele', title: 'T' }], trends: [], due: [] };
  const idle = run({ work });
  assert.deepEqual(await (await idle.send()).json(), { idle: true });
  assert.equal(idle.calls.rpc.length, 1);
  const judged = run({ work: { ...work, due: [{ id: 7, look: 44 }] } });
  await judged.send();
  assert.deepEqual(judged.calls.rpc[1][1].p_run, { data_day: null, verdicts: [{ id: 7, status: 'flat', verdict: { why: 'Too few searches to tell, so it stays.' } }], changes: [], held: [], passed: [] });
});

test('a rising search can only choose the question a guide opens with', async () => {
  const mantle = '/autograph/mickey-mantle', aliPage = '/autograph/muhammad-ali', gretzky = '/autograph/wayne-gretzky';
  const rising = 'how much is a signed mickey mantle baseball card worth';
  const work = { enabled: true, data_day: '2026-12-16', due: [], skipped: [],
    actions: [{ page: gretzky, title: 'T', description: 'D', query: 'q', content: 'c' }],
    trends: [{ page: gretzky, query: 'gretzky signed puck' }, { page: aliPage, query: 'muhammad ali signed gloves worth' }, { page: mantle, query: rising }, { page: '/admin', query: 'x' }, { page: mantle }] };
  const r = run({ work, checks: {
    [gretzky]: { accepted: { title: 'Wayne Gretzky Autograph Value by Item and Grade' } },
    [aliPage]: { accepted: {}, rejected: { focus: 'hand-written' } },
    // Whatever else the answer carries, only the kind of item is taken from a rising search.
    [mantle]: { accepted: { title: 'Mickey Mantle Cards From Five Dollars', description: 'x', focus: 'card' } },
  } });
  assert.deepEqual(await (await r.send()).json(), { changed: 2, judged: 0, held: 0 });
  const sent = r.calls.rpc[1][1].p_run;
  assert.deepEqual(sent.changes.map(c => c.page), [gretzky, mantle]);
  assert.deepEqual(sent.changes[1], { page: mantle, title: '', description: '', focus: 'card', style: 'plain', note: 'rising search: ' + rising });
  assert.deepEqual(sent.passed, [{ page: aliPage, query: 'muhammad ali signed gloves worth' }], 'a search the rules turned down is noted, and is not a held suggestion');
  assert.deepEqual(sent.held, []);
  // The guide the review already changed is not asked about again.
  assert.equal(r.calls.fetch.filter(c => c[0].endsWith('/api/seo-check')).length, 3);
  const asked = JSON.parse(r.calls.fetch.filter(c => c[0].endsWith('/api/seo-check'))[2][1].body);
  assert.deepEqual(asked, { page: mantle, title: '', description: '', query: rising, hint: '' });
});

test('the limits live in the database, where the autopilot cannot change them', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261218200000_seo_autopilot.sql', import.meta.url), 'utf8');
  assert.match(sql, /title !~ '\[0-9\$£€<>@\]'/); assert.match(sql, /description !~ '\[0-9\$£€<>@\]'/);
  assert.match(sql, /when n>=3 then 'three guides were already changed today'/);
  assert.match(sql, /create unique index autopilot_one_live_change on seo_internal\.autopilot_changes\(page\) where status='live'/);
  assert.match(sql, /if not \(select enabled from seo_internal\.autopilot\) then return jsonb_build_object\('pages'/);
  assert.match(sql, /revoke all on function public\.seo_autopilot_claim\(\), public\.seo_autopilot_finish\(jsonb\), public\.seo_autopilot_styles\(\) from public, anon, authenticated;/);
  for (const name of ['admin_seo_autopilot', 'admin_seo_autopilot_switch', 'admin_seo_autopilot_undo'])
    assert.match(sql, new RegExp(`function public\\.${name}\\([^)]*\\)[\\s\\S]{0,260}?is_operator\\(\\)`), name);
  // The table the public site reads holds wording only: no column could carry a price, a sale or a source.
  assert.match(sql, /create table public\.seo_page_overrides \(\s+page text[^;]+title text[^;]+description text[^;]+focus text[^;]+change_id bigint not null,\s+updated_at[^;]+\);/);
});
