import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {itemShareLink, itemShareText, storeBadgesFor} from '../src/shareItem.js';
import {captureReferralParam, readReferral} from '../src/giveaway.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const ITEM = {id: '8c1b2e7a-1111-4222-8333-444455556666', title: 'Signed 1996 Michael Jordan jersey', price_cents: 125000};

test('the share link is the item\'s own page, and carries the member\'s invite code when there is one', () => {
  assert.equal(itemShareLink(ITEM, {origin: 'https://credabilia.com'}), 'https://credabilia.com/item/' + ITEM.id);
  assert.equal(itemShareLink(ITEM, {origin: 'https://credabilia.com/', referral: {code: 'ab12 cd'}}), 'https://credabilia.com/item/' + ITEM.id + '?ref=ab12%20cd');
  assert.equal(itemShareLink(ITEM, {referral: {slug: 'kings-cards'}}), 'https://credabilia.com/item/' + ITEM.id, 'no code, no tag');
  // a friend who opens that link is remembered as invited by that member (the same capture the invite links use)
  const stored = {}; const win = {location: {search: '?ref=ab12cd', pathname: '/item/' + ITEM.id, hash: ''}, history: {replaceState: (state, title, url) => { stored.url = url; }}, localStorage: {getItem: key => stored[key] ?? null, setItem: (key, value) => { stored[key] = value; }, removeItem: key => { delete stored[key]; }}};
  assert.equal(captureReferralParam(win), true);
  assert.equal(stored.url, '/item/' + ITEM.id, 'the code is tidied out of the address bar');
  assert.equal(readReferral(win).code, 'ab12cd');
});

test('the share message names the item and the price and never promises a prize', () => {
  assert.equal(itemShareText(ITEM), 'Signed 1996 Michael Jordan jersey for $1,250 on Credabilia. Take a look:');
  assert.equal(itemShareText({title: 'Pennant', price_cents: 1999}), 'Pennant for $19.99 on Credabilia. Take a look:');
  assert.equal(itemShareText({title: 'Auction piece'}), 'Auction piece on Credabilia. Take a look:');
  assert.doesNotMatch(itemShareText(ITEM), /win|ticket|giveaway|free/i);
});

test('the store helper picks the badge for a phone, and both on a computer', () => {
  assert.deepEqual(storeBadgesFor('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'), ['apple']);
  assert.deepEqual(storeBadgesFor('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15'), ['apple']);
  assert.deepEqual(storeBadgesFor('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), ['google']);
  assert.deepEqual(storeBadgesFor('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36'), ['apple', 'google']);
  assert.deepEqual(storeBadgesFor(''), ['apple', 'google']);
});

test('every card, the home cards and the item page have a share button, and only people who arrived on an item link see the app bar', () => {
  const app = read('../src/App.jsx'), hero = read('../src/DiscoverHero.jsx'), strip = read('../src/GetAppStrip.jsx'), css = read('../src/styles.css');
  assert.ok(app.includes('aria-label={`Share ${item.title}`} onClick={event => { event.preventDefault(); event.stopPropagation(); shareItem(item); }}'), 'the item cards');
  assert.ok(app.includes('<DiscoverHero onShare={shareItem}') && hero.includes('onShare(item)'), 'the cards at the top of Discover');
  assert.ok(app.includes('onClick={() => shareItem(selected)}><Share2 size={16}/>Share</button>'), 'the item page');
  assert.ok(app.includes('arrivedOnItemLink && !session && !isNativeApp() && <GetAppStrip/>'), 'signed-out website visitors who landed on an item link');
  assert.ok(app.includes("const [arrivedOnItemLink] = useState(() => !!itemPathId)"), 'decided once on arrival, so browsing around the site never shows it');
  assert.ok(app.includes('itemShareLink(item, { origin: publicOrigin(), referral: referralInfo })'), 'the real website address even inside the apps');
  assert.ok(strip.includes('playStoreUrl(\'item_share\')') && strip.includes('APP_STORE_URL'), 'the store links, with the Play source tagged');
  assert.ok(css.includes('.get-app-strip') && css.includes('.card-actions'));
});

test('a profile can be shared or copied: the member\'s own page for an Instagram bio, anyone else\'s to send to a friend', () => {
  const app = read('../src/App.jsx'), page = read('../src/Storefront.jsx');
  assert.ok(page.includes("{isOwn ? 'Share my profile' : 'Share'}") && page.includes('Copy link'), 'the profile page');
  assert.ok(page.includes('onShare(store, isOwn)') && page.includes('{isOwn && onCopyLink &&'), 'copy is for your own profile');
  assert.ok(app.includes("onShare={shareProfile} onCopyLink={copyProfileLink}"), 'wired to the real website address');
  assert.ok(app.includes("const link = publicOrigin() + '/' + store.slug;"), 'the profile\'s own address, which is also the invite link');
  assert.ok(app.includes("Find me on Credabilia:"));
});

test('the app bar on a shared item offers both stores to everyone', () => {
  const strip = read('../src/GetAppStrip.jsx');
  assert.ok(strip.includes('className="badge-apple"') && strip.includes('className="badge-google"'));
  assert.doesNotMatch(strip, /userAgent/);
});
