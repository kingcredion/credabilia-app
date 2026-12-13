import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';

const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

test('the marketplace draws 48 cards at a time and "Show more" reveals the next batch without reloading', () => {
  assert.match(app, /const CARDS_PER_VIEW = 48;/);
  assert.ok(app.includes('collectionItems.slice(0, cardsShown).map('), 'only the first batch is drawn');
  assert.ok(app.includes('setCardsShown(n => n + CARDS_PER_VIEW)'), 'the button adds a batch locally');
  assert.ok(app.includes('collectionItems.length > cardsShown'), 'the button only shows when there is more');
});

test('search and filters still run over everything that is loaded, before the cards are cut to a batch, and a new view starts over', () => {
  const cut = app.indexOf('collectionItems.slice(0, cardsShown)');
  assert.ok(app.indexOf('const filtered = eligible.filter(') < app.indexOf('const collectionItems =') && app.indexOf('const collectionItems =') < cut, 'filter, then order, then cut');
  assert.ok(app.includes('}, [category, query, workspace, collectionFilter]);'), 'filters reset the batch');
});

test('the Sell, Rewards and Messages heroes use the line-art pictures, with a lighter one for phones', () => {
  const hero = readFileSync(new URL('../src/HeroMural.jsx', import.meta.url), 'utf8');
  for (const scene of ["scene={workspace === 'seller' ? 'sell' : 'rewards'}", 'scene="rewards"', 'scene="messages"']) assert.ok(app.includes(scene), scene);
  assert.ok(hero.includes('-600-v1.webp') && hero.includes('-1200-v1.webp'), 'two sizes');
  for (const name of ['sell', 'rewards', 'messages']) for (const width of [600, 1200]) assert.ok(existsSync(new URL(`../public/brand/hero-line-watermarks/${name}-${width}-v1.webp`, import.meta.url)), name + ' ' + width);
});
