import test from 'node:test';
import assert from 'node:assert/strict';
import { fileUnder, byLastName } from '../src/signerOrder.js';
import { SIGNERS, signerPath } from '../src/signerGuides.js';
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
  const html = signersIndexPage(), list = html.slice(html.indexOf('id="people-list"'));
  const places = byLastName(SIGNERS).flatMap(l => l.signers).map(({ signer }) => list.indexOf('href="' + signerPath(signer.slug) + '"'));
  assert.equal(places.length, SIGNERS.length);
  assert.ok(places.every((p, i) => p > 0 && (i === 0 || p > places[i - 1])));
  const jumps = [...list.matchAll(/<a href="#(people-[a-z0])">/g)].map(m => m[1]), sections = [...list.matchAll(/<section id="(people-[a-z0])">/g)].map(m => m[1]);
  assert.ok(jumps.length > 15); assert.deepEqual(jumps, sections);
  assert.ok(html.includes('id="people-tools" hidden'), 'search and filters appear only when their script runs');
  assert.ok(html.includes('href="#people"') && html.includes('<h2 id="people">'));
});
