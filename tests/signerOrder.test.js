import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { fileUnder, byLastName } from '../src/signerOrder.js';
import { signerPath } from '../src/signerGuides.js';
import { SIGNERS } from './signers.js';
import { signersIndexPage } from '../api/autograph.js';

test('people are filed the way collectors look them up', () => {
  const under = (name, band) => fileUnder({ name, band }).last;
  for (const [name, last] of [['Tom Hanks', 'Hanks'], ['Robert De Niro', 'De Niro'], ['Ken Griffey Jr.', 'Griffey Jr.'], ['J. R. R. Tolkien', 'Tolkien'], ['Shoeless Joe Jackson', 'Jackson'], ['Dr. Seuss', 'Seuss'], ['Prince', 'Prince'], ['Kareem Abdul-Jabbar', 'Abdul-Jabbar']]) assert.equal(under(name), last);
  assert.equal(under('The Rolling Stones', true), 'Rolling Stones'); assert.equal(under('Led Zeppelin', true), 'Led Zeppelin');
  for (const s of SIGNERS) { const { before, last } = fileUnder(s); assert.equal(before + last, s.name); }
  const order = byLastName([{ name: 'Pel\u00e9' }, { name: 'Matthew Perry' }, { name: 'Walter Payton' }, { name: 'Stan Lee' }, { name: 'Bruce Lee' }]);
  assert.deepEqual(order.map(l => l.letter + ':' + l.signers.map(x => x.signer.name).join(',')), ['L:Bruce Lee,Stan Lee', 'P:Walter Payton,Pel\u00e9,Matthew Perry']);
});

test('the list shows everyone once, in order, and every letter in the strip leads to a section', () => {
  const html = signersIndexPage(SIGNERS), list = html.slice(html.indexOf('id="people-list"'));
  const places = byLastName(SIGNERS).flatMap(l => l.signers).map(({ signer }) => list.indexOf('href="' + signerPath(signer.slug) + '"'));
  assert.equal(places.length, SIGNERS.length);
  assert.ok(places.every((p, i) => p > 0 && (i === 0 || p > places[i - 1])));
  const jumps = [...list.matchAll(/<a href="#(people-[a-z0])">/g)].map(m => m[1]), sections = [...list.matchAll(/<section id="(people-[a-z0])">/g)].map(m => m[1]);
  assert.ok(jumps.length > 15); assert.deepEqual(jumps, sections);
  assert.ok(html.includes('id="people-tools" hidden'), 'search and filters appear only when their script runs');
  assert.ok(html.includes('href="#people"') && html.includes('<h2 id="people">'));
});

test('the strip lights the letter on screen, and the last letters too although the page ends before they reach the top', async () => {
  const code = await readFile(new URL('../public/guide-index.js', import.meta.url), 'utf8');
  const on = {}, page = { scrollY: 0 }, at = { a: 1000, w: 2000, y: 2300 }; // the page is 3000 tall and the screen 800, so it stops at 2200
  const el = more => ({ hidden: false, attrs: {}, on: {}, classList: { toggle() {} }, addEventListener(n, f) { this.on[n] = f; }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, getAttribute(k) { return this.attrs[k] ?? ''; }, ...more });
  const sections = Object.keys(at).map(l => { const li = el({ querySelector: () => ({ textContent: l }) }); return el({ id: 'people-' + l, querySelectorAll: () => [li], getBoundingClientRect: () => ({ top: at[l] - page.scrollY }) }); });
  const links = Object.keys(at).map(l => el({ hash: '#people-' + l })), search = el({ value: '' }), tools = el({ querySelector: () => search, querySelectorAll: () => [] });
  const list = el({ querySelectorAll: q => (q === 'section' ? sections : links) }), count = el({});
  const env = { document: { documentElement: { scrollHeight: 3000 }, getElementById: id => ({ 'people-list': list, 'people-tools': tools, 'people-count': count })[id] }, innerHeight: 800, requestAnimationFrame: f => f(), addEventListener: (n, f) => { on[n] = f; } };
  Object.defineProperty(env, 'scrollY', { get: () => page.scrollY });
  vm.runInNewContext(code, env);
  const lit = () => links.filter(a => a.attrs['aria-current']).map(a => a.hash.at(-1)).join(), go = y => { page.scrollY = y; on.scroll(); return lit(); };
  assert.equal(count.textContent, '3 guides');
  assert.equal(go(1000), 'a'); assert.equal(go(2000), 'w'); assert.equal(go(2200), 'y', 'the end of the page is the last letter');
  links[0].on.click(); assert.equal(go(1000), 'a'); assert.equal(go(2200), 'y', 'a letter tapped long ago does not stick');
  links[2].on.click(); assert.equal(go(2200), 'y');
});
