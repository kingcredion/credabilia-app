import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

// pickFeatured is plain JavaScript inside a .jsx file, so it is lifted out and run on its own.
const source = await read('src/DiscoverHero.jsx');
const body = source.slice(source.indexOf('const FEATURED = 4;'), source.indexOf('export function DiscoverHero('));
const {pickFeatured} = await import('data:text/javascript,' + encodeURIComponent(body));

const item = (id, more = {}) => ({id, status: 'active', media: [{kind: 'item', url: 'https://x/' + id}], ...more});

test('the top of Discover shows only items a visitor can act on, King\'s Collection first', () => {
  const items = [
    item('other-1'), item('king-1', {king_collection: true}),
    item('sold', {status: 'sold'}), item('held', {status: 'needs_review'}), item('sample', {sample: true}),
    item('no-photo', {media: [{kind: 'certificate', url: 'https://x/c'}]}), item('locked', {king_collection: true, locked: true}),
    item('ended', {listing_type: 'auction', auction_ends_at: '2020-01-01'}), item('prize', {king_collection: true}),
    item('other-2'), item('king-2', {king_collection: true}), item('other-3'),
  ];
  const picked = pickFeatured(items, {locked: x => !!x.locked, skipId: 'prize'}).map(x => x.id);
  assert.deepEqual(picked, ['king-1', 'king-2', 'other-1', 'other-2']);
  assert.deepEqual(pickFeatured([]), []);
  assert.deepEqual(pickFeatured(undefined), []);
});

test('one headline, two actions, real items; the mascot is a helper and the app links sit near the bottom', async () => {
  const app = await read('src/App.jsx'), brand = await read('src/Brand.jsx');
  assert.match(source, /<h1>See the <em>evidence<\/em> before you buy\.<\/h1>/);
  assert.match(source, /Browse items[\s\S]*>Sell an item<\/button>/);
  assert.match(source, /allKings \? 'From the King’s Collection' : 'On Credabilia now'/, 'the label never calls other members\' items the King\'s Collection');
  assert.match(source, /Not every item has one, and it is not authentication\./);
  const shown = source.slice(source.indexOf('export function DiscoverHero('), source.indexOf('export function DiscoverChecks('));
  assert.doesNotMatch(shown, /king-credion|ai-assisted|verified|guarantee|authentic/i);
  assert.doesNotMatch(app, /ai-assisted-marketplace-badge[^\n]*Discover|king-credion-discover-v4/, 'the old Discover picture is gone');
  assert.ok(app.indexOf('<section className="get-app">') > app.indexOf('<section className="community-note">'));
  assert.match(app, /aria-label="Credabilia home"><Brand plain\/><\/button>/);
  assert.match(brand, /\{!plain && <img className="brand-tagline"/, 'the Kingdom lockup stays everywhere else');
});

test('the store badges are at the top for signed-out website visitors on the home page only, and are also at the bottom, next to the podcast badge, for everyone on the website', async () => {
  const app = await read('src/App.jsx'), css = await read('src/discover.css');
  assert.match(app, /const showTopBadges = authReady && !session && !isNativeApp\(\) && workspace === 'collector' && !selectedId;/);
  assert.equal(app.split('<TopStoreBadges/>').length - 1, 1);
  assert.match(app, /<section className="get-app">[^\n]*<div className="store-links"><a className="app-store-download"[^\n]*Get it on Google Play[^\n]*<a className="podcast-badge"/);
  assert.doesNotMatch(app, /\{session && <><a className="app-store-download"/, 'signed-out visitors get the bottom badges too');
  assert.match(source, /href=\{APP_STORE_URL\}[\s\S]*app-store-badge-en\.svg[\s\S]*playStoreUrl\('home_header'\)[\s\S]*google-play-official-en\.png/);
  assert.match(css, /\.top-badges \.badge-apple img \{ width: 120px; height: 40px; \}/, 'no smaller than 40px');
});
