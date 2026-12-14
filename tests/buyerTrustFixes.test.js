import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { listingMatches } from '../src/listingDetails.js';
import { rememberTappedListing, takeTappedListing, forgetTappedListing, hasFreshListIntent, LIST_INTENT_KEY } from '../src/listIntent.js';
import { isStaffDevice, markStaffDevice, STAFF_DEVICE_KEY } from '../src/ownTraffic.js';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const fakeWindow = () => { const box = new Map(); return { localStorage: { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, String(v)), removeItem: k => box.delete(k) } }; };

test('search matches every word in any order, and either kind of apostrophe', () => {
  const item = { title: 'Dominique Wilkins Signed Atlanta Hawks #21 Photograph', description: 'A signed photo.', attributes: { subject: 'Shaquille O’Neal' }, tags: ['Basketball'] };
  for (const query of ['Wilkins Hawks', 'hawks wilkins', 'signed basketball', "o'neal", '  WILKINS  ', '']) assert.equal(listingMatches(item, query), true, query);
  for (const query of ['Wilkins Bulls', 'jordan']) assert.equal(listingMatches(item, query), false, query);
});

test('a signed-out tap on Create or Bulk list is remembered, and dropped if they close the sign-in box', () => {
  const win = fakeWindow();
  rememberTappedListing('bulk-create', win);
  assert.equal(hasFreshListIntent(win), true);
  assert.equal(takeTappedListing(win), 'bulk-create');
  assert.equal(takeTappedListing(win), 'create', 'the old "List your first item" link still opens the single form');
  rememberTappedListing('create', win); forgetTappedListing(win);
  assert.equal(hasFreshListIntent(win), false);
  rememberTappedListing('relist-collection', win);
  assert.equal(hasFreshListIntent(win), false, 'other forms need details that would be lost');
  win.localStorage.setItem(LIST_INTENT_KEY, String(Date.now())); forgetTappedListing(win);
  assert.equal(hasFreshListIntent(win), true, 'closing the box leaves the ad hand-off as it was');
});

test('a staff device is marked once and left out of every count', async () => {
  const win = fakeWindow(); let stopped = 0; win.clarity = command => { if (command === 'stop') stopped++; };
  assert.equal(isStaffDevice(win), false);
  markStaffDevice(win);
  assert.equal(isStaffDevice(win), true); assert.equal(stopped, 1); assert.equal(win['ga-disable-G-3C0ZC2GYKZ'], true);
  const main = await read('src/main.jsx');
  assert.match(main, /beforeSend: event => isStaffDevice\(\) \? null : event/);
  for (const start of ['startClarity', 'startMetaPixel', 'startGa4']) assert.match(main, new RegExp('if \\(!staff\\) ' + start + '\\(\\);'));
  assert.ok((await read('index.html')).includes(`getItem('${STAFF_DEVICE_KEY}') === '1'`));
  assert.match(await read('src/events.js'), /isStaffDevice\(\)\) return false/);
  assert.match(await read('src/App.jsx'), /isOperator\?\.\(\)\)\.then\(yes => \{ if \(yes\) markStaffDevice\(\)/);
});

test('the address follows the open item, locked auctions show no clock, filters reset between tabs, card controls take the keyboard', async () => {
  const app = await read('src/App.jsx');
  assert.match(app, /\} else appliedItemParam\.current = true;/);
  assert.match(app, /const auctionClock = item => listingLocked\(item\) \? 'Bidding starts when the seller finishes setup' : auctionTimeLeft\(item\.auction_ends_at\);/);
  assert.equal(app.split('auctionTimeLeft(').length - 1, 2, 'only the function and auctionClock read the raw clock');
  assert.match(app, /const switchWorkspace = [^\n]*setAuctionsOnly\(false\); setNearMe\(null\)/);
  assert.equal(app.split('onKeyDown={pressOnKey}').length - 1, 2);
});
