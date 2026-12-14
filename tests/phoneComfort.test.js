import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const squash = text => text.replace(/\r\n/g, '\n');

test('on an item page the photo and buy button come first: save sits under the buy button, and report and block under the description', async () => {
  const app = squash(await read('src/App.jsx'));
  const view = app.split('</> : selected ? <>')[1].split('</> : ownedItem ? <>')[0];
  const grid = view.indexOf('<div className="detail-grid item-layout">');
  assert.ok(grid > 0);
  assert.doesNotMatch(view.slice(0, grid), /ReportButton|BlockSellerButton|toggleFavorite/, 'nothing about saving, reporting or blocking sits above the photo');
  assert.match(view, /onBid=\{refresh\}\/>\}\{[^\n]{0,140}<BuyAssurance item=\{selected\}\/>\}\{session && !own && <button type="button" className="text-button item-save"/);
  assert.match(view, /<ListingDescription text=\{selected\.description\}\/>\{session && !own && <div className="item-safety"><ReportButton targetType="listing"[\s\S]{0,120}<BlockSellerButton/, 'report and block stay easy to find, right under the description');
});

test('the first-listing card is one slim line away from the Sell tab, and still closes and starts a listing', async () => {
  const app = squash(await read('src/App.jsx')), card = squash(await read('src/FirstListing.jsx')), css = await read('src/firstListing.css');
  assert.match(app, /payoutsReady=\{!!profile\?\.stripe_charges_enabled\} compact\/>\}/, 'Audit: slim');
  assert.match(app, /compact=\{workspace !== 'seller'\}\/>\}/, 'Discover slim, Sell full');
  assert.match(card, /if \(compact\) return <section className="first-listing-slim"/);
  assert.match(card, /onClick=\{onStart\}><Camera size=\{16\}\/> List an item<\/button>/);
  assert.match(card, /aria-label="Not now" onClick=\{onDismiss\}/);
  assert.match(css, /\.first-listing-close \{[^}]*width: 44px; height: 44px/);
});

test('phone screens get a shorter item photo, about 44px tap areas and no tiny labels', async () => {
  const css = squash(await read('src/showroom.css'));
  const phone = css.slice(css.indexOf('/* Phone comfort'));
  assert.match(phone, /@media \(max-width: 600px\)/);
  assert.match(phone, /\.detail-grid \.gallery-main \{ max-height: 300px; \}/);
  assert.match(phone, /::after \{ content: ""; position: absolute; inset: -7px -4px; \}/, 'the top icons keep their size with a bigger tap area');
  assert.match(phone, /\.categories :is\(a, button\) \{[^}]*min-height: 44px/);
  assert.match(phone, /\.back-button \{ min-height: 44px; \}/);
  assert.match(phone, /\.eyebrow,[^{]*footer[^{]*\{ font-size: 11px; \}/);
  assert.match(css, /\.item-safety \.text-button \{ min-height: 44px;/);
});
