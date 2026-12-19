import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { signerPage, signersIndexPage, EXTRA_PAGES, createHandler } from '../api/autograph.js';
import { guidePage, GUIDES } from '../api/certificate-guide.js';
import { SIGNERS, guideRows } from './signers.js';

const count = (html, text) => html.split(text).length - 1;

test('every signer guide asks "Have one?" right after its price summary, long before the old link at the end', () => {
  for (const s of SIGNERS) {
    const html = signerPage(s);
    assert.equal(count(html, '<aside class="sell-box"'), 1, s.slug);
    assert.ok(html.indexOf('<aside class="sell-box"') < html.indexOf('<div class="sales">'), s.slug + ': the box comes before the sales');
    assert.equal(count(html, 'id="sell-card"'), 1, s.slug);
  }
  const named = slug => signerPage(SIGNERS.find(s => s.slug === slug));
  assert.ok(named('tom-hanks').includes('<strong>Have a Tom Hanks autograph?</strong>'));
  assert.ok(named('elvis-presley').includes('<strong>Have an Elvis Presley autograph?</strong>'));
  const card = html => html.match(/id="sell-card"[\s\S]*?<strong>(.*?)<\/strong>/)[1];
  assert.equal(card(named('tom-hanks')), 'Have a Tom Hanks autograph?');
  assert.equal(card(EXTRA_PAGES.find(p => p.slug === 'signed-baseball-value').render(SIGNERS)), 'Have a signed baseball to sell?');
  assert.equal(card(guidePage(Object.values(GUIDES).find(g => g.id === 'psa'))), 'Selling something with a PSA/DNA certificate?');
  assert.equal(card(signersIndexPage(SIGNERS)), 'Have something signed to sell?');
  assert.ok(named('the-beatles').includes('<strong>Have a Beatles autograph?</strong>'));
});

test('the floating card is on every guide, hidden until its script shows it, and never on a missing page', async () => {
  for (const html of [signersIndexPage(SIGNERS), guidePage(Object.values(GUIDES)[0]), ...EXTRA_PAGES.map(p => p.render(SIGNERS))]) {
    assert.equal(count(html, '<aside class="sell-card" id="sell-card" aria-label="Sell yours" hidden>'), 1);
    assert.equal(count(html, '<script src="/guide-cta.js" defer></script>'), 1);
    assert.ok(html.includes('aria-label="Close"'));
  }
  const res = { setHeader() {}, end(body) { this.body = body; } };
  await createHandler({ env: () => 'https://x.test', fetcher: async url => ({ ok: true, json: async () => guideRows(url) || [] }) })({ query: { signer: 'nobody-here' } }, res);
  assert.equal(res.statusCode, 404);
  assert.ok(!res.body.includes('id="sell-card"') && !res.body.includes('guide-cta.js'));
});

test('the offer says only what is true: a fee when it sells, never free and never authenticated', () => {
  const box = signerPage(SIGNERS[0]).match(/<aside class="sell-box"[\s\S]*?<\/aside>/)[0];
  assert.match(box, /You pay a fee only when it sells\./);
  assert.doesNotMatch(box, /free|authentic|guarantee/i);
});

// Runs the real script against a small stand-in page.
const CODE = await readFile(new URL('../public/guide-cta.js', import.meta.url), 'utf8');
function open({ closedAt = null, gtag = true } = {}) {
  const store = new Map(closedAt === null ? [] : [['credabilia-guide-card-closed', String(closedAt)]]), events = [], on = {}, sent = [];
  let seen;
  const classes = new Set(), button = { addEventListener: (_, f) => { button.click = f; } };
  const card = { hidden: true, inert: false, classList: { toggle: (c, yes) => (yes ? classes.add(c) : classes.delete(c)) }, querySelector: () => button };
  const endBox = {}, window = { scrollY: 0, innerHeight: 800, ...(gtag ? { gtag: (...a) => events.push(a.slice(1).map(x => x.placement || x).join(':')) } : {}) };
  vm.runInNewContext(CODE, { window, Date, Number, String, Set, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    IntersectionObserver: class { constructor(f) { seen = f; } observe(el) { sent.push(el); } }, addEventListener: (n, f) => { on[n] = f; },
    document: { getElementById: () => card, addEventListener: (n, f) => { on['doc-' + n] = f; }, querySelectorAll: () => [endBox] } });
  return { card, events, store, button, shown: () => classes.has('is-on'), scroll: y => { window.scrollY = y; on.scroll?.(); }, near: yes => seen([{ target: endBox, isIntersecting: yes }]),
    tap: place => on['doc-click']({ target: { closest: () => ({ getAttribute: () => place }) } }) };
}

test('it waits for a screen of reading, and gives way while another sell button is on screen', () => {
  const p = open();
  assert.equal(p.shown(), false); assert.equal(p.card.inert, true, 'cannot be tabbed into while hidden');
  p.scroll(300); assert.equal(p.shown(), false);
  p.scroll(900); assert.equal(p.shown(), true); assert.equal(p.card.inert, false);
  p.near(true); assert.equal(p.shown(), false);
  p.near(false); assert.equal(p.shown(), true);
  assert.deepEqual(p.events, ['guide_sell_card_view:card'], 'a view is counted once');
});

test('closing it keeps it closed for two weeks, and taps are counted by where they happened', () => {
  const p = open();
  p.scroll(900); p.button.click();
  assert.equal(p.shown(), false);
  p.scroll(2000); assert.equal(p.shown(), false);
  assert.ok(p.store.has('credabilia-guide-card-closed'));
  p.tap('box'); assert.deepEqual(p.events, ['guide_sell_card_view:card', 'guide_sell_card_close:card', 'guide_sell_click:box']);
  const day = 24 * 60 * 60 * 1000;
  assert.equal(open({ closedAt: Date.now() - 2 * day }).card.hidden, true);
  assert.equal(open({ closedAt: Date.now() - 15 * day }).card.hidden, false);
  const quiet = open({ gtag: false }); quiet.scroll(900); quiet.tap('card'); assert.equal(quiet.shown(), true, 'works with no analytics');
});
