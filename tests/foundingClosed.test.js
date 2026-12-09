import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile, readdir} from 'node:fs/promises';
import {redirectTarget} from '../src/retiredUrls.js';

process.env.VITE_SUPABASE_URL = 'https://db.example.test';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'anon';
const {default: middleware} = await import('../middleware.js');

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('old Founding 100 links, from people and from link previews, go permanently to the seller page', async () => {
  assert.equal(redirectTarget('/founding'), '/sell');
  assert.equal(redirectTarget('/Founding/'), '/sell');
  for (const agent of ['Mozilla/5.0 Chrome/120', 'facebookexternalhit/1.1']) {
    const response = await middleware(new Request('https://credabilia.com/founding', {headers: {'user-agent': agent}}));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), 'https://credabilia.com/sell');
  }
  assert.doesNotMatch(await read('public/robots.txt'), /founding/i, 'crawlers may follow the redirect');
  assert.match(await read('src/App.jsx'), /window\.location\.pathname === '\/founding'/, 'a cached copy of the site shows the seller page too, never "Store not found"');
});

test('nothing on the site offers, badges or explains Founding 100 any more', async () => {
  const files = (await readdir(new URL('../src/', import.meta.url))).filter(f => /\.(js|jsx)$/.test(f));
  for (const file of files) {
    const text = (await read('src/' + file)).split('\n').filter(line => !/\/founding'|\['founding', '\/sell'\]|founding\.css|founding-box|admin-founding|founding-actions/.test(line)).join('\n');
    assert.doesNotMatch(text, /founding (100|seller|spot|invitation)|FoundingChip|FoundingPage|AdminFounding|claim_founding|founding_status|founding_request/i, file);
  }
  const legal = await read('src/Legal.jsx');
  assert.match(legal, /const TERMS_UPDATED = 'November 27, 2026';/);
  assert.match(legal, /import '\.\/founding\.css';/, 'the podcast player box keeps its frame');
});

test('"founding" stays reserved, so no member can take the old address as a store name', async () => {
  assert.match(await read('middleware.js'), /'marketplace', 'founding', 'account', 'profile', 'settings', 'autograph', 'autographs'\]\)/);
});

test('the private invitation list is not in any public or committed file', async () => {
  const tracked = execFileSync('git', ['ls-files'], {cwd: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')}).toString().split('\n');
  for (const file of tracked) assert.doesNotMatch(file, /invitation|founding.*(list|csv|import)|seller-call-list/i, 'not tracked: ' + file);
  assert.doesNotMatch(await read('supabase/migrations/202610200159_founding_100.sql'), /@(gmail|yahoo|hotmail|outlook|aol)\./i, 'the migration holds no contact addresses');
});
