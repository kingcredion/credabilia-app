import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { adminPlace, smsLink, INTRO_TEXT } from '../src/adminPlace.js';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('the admin area remembers the section, the open dealer and the spot, and starts fresh without storage', () => {
  assert.equal(adminPlace.tab(), 'disputes', 'no browser storage: the old starting section');
  const box = new Map();
  globalThis.window = { sessionStorage: { getItem: k => box.has(k) ? box.get(k) : null, setItem: (k, v) => box.set(k, v), removeItem: k => box.delete(k) } };
  try {
    adminPlace.setTab('dealers'); adminPlace.setDealer('d1'); adminPlace.setScroll(812.6);
    assert.equal(adminPlace.tab(), 'dealers'); assert.equal(adminPlace.dealer(), 'd1'); assert.equal(adminPlace.scroll(), 813);
    adminPlace.setTab('users'); assert.equal(adminPlace.scroll(), 0, 'a different section starts at the top');
    adminPlace.setDealer(null); assert.equal(adminPlace.dealer(), null);
  } finally { delete globalThis.window; }
});

test('a text link opens the phone\'s own Messages with the words filled in', () => {
  assert.equal(smsLink('(702) 555-0142', 'Hi & welcome'), 'sms:7025550142?&body=Hi%20%26%20welcome');
  assert.equal(smsLink('', 'x'), 'sms:?&body=x');
  assert.match(INTRO_TEXT, /https:\/\/credabilia\.com\/sell-for-me$/);
});

test('the Hub tab is the lit one in the Hub, Dealers is first, and a list that fails to load says so', async () => {
  const app = await read('src/App.jsx'), dealer = await read('src/Dealer.jsx'), handled = await read('src/Handled.jsx');
  assert.match(app, /const active = !inHub && workspace === tab\.key/);
  assert.match(app, /<BottomNav inHub=\{view\?\.kind === 'account'\}/);
  assert.match(app, /aria-label="Admin sections">\n\s*<button aria-pressed=\{tab === 'dealers'\}/);
  assert.match(app, /className="primary hub-dealers"/);
  assert.doesNotMatch(dealer, /catch\(\(\) => set(List|Requests|Sales)\(\[\]\)\)/);
  assert.doesNotMatch(handled, /catch\(\(\) => setList\(\[\]\)\)/);
  assert.match(dealer, /Try again/); assert.match(handled, /Try again/);
});
