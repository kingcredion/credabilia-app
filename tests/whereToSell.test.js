import test from 'node:test';
import assert from 'node:assert/strict';
import { whereToSellPage, WHERE_TO_SELL_PATH, OPTIONS } from '../src/whereToSell.js';
import { MEMORABILIA_FAQ } from '../src/faq.js';
import { HOME_ABOUT, STATIC_PAGES } from '../src/seoText.js';

// The one fee Credabilia charges, as the Help FAQ states it. Every page that names the fee must agree with the FAQ.
const FEE = /13\.6%/;

test('the comparison page is a complete, indexable HTML page with the five options and structured data', () => {
  const html = whereToSellPage();
  assert.match(html, /^<!doctype html>/);
  assert.ok(html.includes(`<link rel="canonical" href="https://credabilia.com${WHERE_TO_SELL_PATH}">`));
  assert.ok(!html.includes('noindex'));
  for (const o of OPTIONS) assert.ok(html.includes(o.name.split(',')[0]), o.name);
  assert.equal(OPTIONS.length, 5);
  assert.match(html, /"@type":"FAQPage"/);
  assert.match(html, /"@type":"Article"/);
  assert.match(html, /"@type":"BreadcrumbList"/);
  assert.ok(html.includes('<table class="compare">'), 'the side-by-side table AI answers quote');
  assert.ok(html.includes('data-label="Best for"') && html.includes('.compare td::before'), 'the table stacks into cards on a phone');
  assert.ok(html.includes('href="/sell"') && html.includes('href="/autograph"') && html.includes('href="/certificate/guides"'));
});

test('the fee and the payment hold read the same everywhere', () => {
  const credabilia = OPTIONS.find(o => o.self);
  assert.match(credabilia.fee, FEE);
  assert.match(whereToSellPage(), FEE);
  assert.match(HOME_ABOUT.join(' '), FEE);
  assert.match(STATIC_PAGES.sell.paragraphs.join(' '), FEE);
  const besides = MEMORABILIA_FAQ.find(f => f.q.startsWith('Where can I sell sports memorabilia online besides eBay'));
  assert.match(besides.a, FEE);
  assert.ok(besides.a.includes(besides.link.text), 'the link text appears in the answer so Help can turn it into a link');
  assert.equal(besides.link.href, WHERE_TO_SELL_PATH);
});

test('what is said about other companies stays hedged and points to their own pages', () => {
  const html = whereToSellPage();
  assert.ok(html.includes('Fees checked 2026-'), 'the page says when fees were checked');
  for (const o of OPTIONS.filter(o => !o.self && o.url)) assert.ok(html.includes(`href="${o.url}"`), `${o.name} links to its own page`);
  assert.ok(!/100% authentic|guaranteed authentic|we authenticate/i.test(html.replace(/&quot;100% authentic&quot; with nothing behind it/, '')), 'no authentication claim');
});
