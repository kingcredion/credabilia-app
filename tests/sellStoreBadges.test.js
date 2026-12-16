import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {APP_STORE_URL, playStoreUrl} from '../src/storeLinks.js';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('the store links point at the two Credabilia listings and say which page sent the visitor', () => {
  assert.equal(APP_STORE_URL, 'https://apps.apple.com/us/app/credabilia/id6819971664');
  assert.equal(playStoreUrl('home_hero'), 'https://play.google.com/store/apps/details?id=com.credabilia.app&referrer=utm_source%3Dcredabilia_web%26utm_medium%3Dhome_hero');
  assert.match(playStoreUrl('sell_page'), /utm_medium%3Dsell_page$/);
});

test('the sell page (credabilia.app) shows both official badges under the main button and again at the end, and never inside the apps', async () => {
  const sell = await read('src/SellPage.jsx');
  assert.match(sell, /function StoreBadges\(\) \{\n  if \(isNativeApp\(\)\) return null;/);
  assert.match(sell, /app-store-badge-en\.svg[\s\S]*google-play-official-en\.png/, 'Apple first, matching the home page');
  assert.equal(sell.split('<StoreBadges/>').length - 1, 2);
  const hero = sell.split('<section className="sell-hero">')[1].split('</section>')[0];
  assert.ok(hero.indexOf('List your first item') < hero.indexOf('<StoreBadges/>'), 'listing an item stays the first button');
});

test('the sell page offers Managed by Credabilia as the second choice, top and bottom', async () => {
  const sell = await read('src/SellPage.jsx');
  assert.equal(sell.split('<ManagedChoice/>').length - 1, 2);
  const hero = sell.split('<section className="sell-hero">')[1].split('</section>')[0];
  assert.ok(hero.indexOf('List your first item') < hero.indexOf('<ManagedChoice/>') && hero.indexOf('<ManagedChoice/>') < hero.indexOf('<StoreBadges/>'));
  assert.match(sell, /'https:\/\/credabilia\.com' : ''\) \+ '\/sell-for-me'/, 'credabilia.app sends people to the main site');
  assert.match(sell, /We keep 15%, only when it sells\./);
});

test('tapping the big King Credion picture does the same thing as the main button', async () => {
  const hero = (await read('src/SellPage.jsx')).split('<section className="sell-hero">')[1].split('</section>')[0];
  const link = hero.split('<a className="sell-hero-link" href={LIST_URL}')[1].split('</a>')[0];
  assert.match(link, /sell-hero-img/);
  assert.doesNotMatch(link, /sell-hero-copy/, 'the words and the Managed button stay outside the picture link');
});
