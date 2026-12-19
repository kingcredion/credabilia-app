import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PROOF, memberLine, proofScore, toggleProof} from '../src/startText.js';
import {credibilityScore} from '../src/credibility.js';
import {isFresh, WAITING_MAX_AGE_MS} from '../src/startPhotos.js';
import {leaveNote, JOIN_MANAGED_KEY} from '../src/startNote.js';
import {LIST_INTENT_KEY} from '../src/listIntent.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const page = read('../src/StartPage.jsx');

test('every score the start page can show is what the real formula gives', () => {
  for (let mix = 0; mix < 16; mix++) {
    const has = Object.fromEntries(PROOF.map(([name], bit) => [name, !!(mix >> bit & 1)]));
    if (has.checked && !has.certificate) continue;
    const item = {...(has.certificate && {certificate_issuer: 'psa', certificate_number: '1'}), ...(has.checked && {certificate_checked_at: 'now'}), ...(has.signature && {signature_ai_label: 'consistent'})};
    assert.equal(proofScore(has), credibilityScore(item, Array(has.reviews ? 5 : 0).fill({verdict: 'authentic'})).credibility_score, JSON.stringify(has));
  }
  assert.ok(toggleProof({}, 'checked').certificate, 'a number can only be checked on a certificate');
  assert.ok(!toggleProof({certificate: true, checked: true}, 'certificate').checked);
  assert.match(page, /does not prove an item is authentic, and Credabilia does not authenticate items/);
});

test('the member count is the real one or is not shown, and the fee examples add up', () => {
  assert.equal(memberLine(null), 'Be one of our first members');
  assert.equal(memberLine(45), '45 of our first 100 members have joined');
  assert.equal(memberLine(1234), '1,234 members have joined');
  assert.equal(Math.round(100 - 13.6 - 0.4), 86);
  assert.ok(page.includes('You keep about $86') && page.includes('You keep $85') && page.includes('We keep 15%'));
  const sql = read('../supabase/migrations/20261216235000_start_page_members.sql');
  assert.match(sql, /count\(\*\)[\s\S]*not exists \(select 1 from public\.operators/, 'our own accounts are not counted');
  assert.match(page, /Number\.isInteger\(n\) \? n : import\.meta\.env\.DEV \? \d+ : null/, 'the stand-in number exists only on a developer computer');
  assert.ok(!/Math\.random/.test(page), 'no invented sign-ups');
});

test('nobody meets a sign-in box first: both buttons open the photo picker, and the email comes last', () => {
  const home = page.slice(page.indexOf('<section className="start-hero">'));
  assert.ok(!/SaveStep|list=1|join=handled|type="email"/.test(home));
  assert.equal(home.split('<Choices onList={pickList} onManaged={pickManaged}/>').length - 1, 2);
  assert.match(page, /saveWaiting\(kind[\s\S]*go\('save'\)/, 'the photos are kept before the email is asked for');
  assert.match(page, /This makes your free Credabilia account/);
});

test('photos waiting for an account are kept for a day, and the right page opens after signing in', () => {
  assert.ok(isFresh({files: [1], savedAt: 1000}, 2000));
  assert.ok(!isFresh({files: [1], savedAt: 0}, WAITING_MAX_AGE_MS + 1) && !isFresh({files: [], savedAt: 1}, 2) && !isFresh(null));
  const store = () => { const kept = {}; return {kept, setItem: (k, v) => { kept[k] = v; }}; };
  const win = {localStorage: store(), sessionStorage: store()};
  leaveNote('list', win); assert.ok(win.localStorage.kept[LIST_INTENT_KEY] && !win.sessionStorage.kept[JOIN_MANAGED_KEY]);
  leaveNote('managed', win); assert.equal(win.sessionStorage.kept[JOIN_MANAGED_KEY], '1');
  const app = read('../src/App.jsx'), handled = read('../src/Handled.jsx');
  assert.ok(app.includes(`sessionStorage.getItem('${JOIN_MANAGED_KEY}')`) && app.includes("readWaiting('list')") && handled.includes("readWaiting('managed')"));
});

test('the start page loads without the marketplace code, and YouTube visitors go to the home page instead', () => {
  const main = read('../src/main.jsx');
  assert.ok(main.includes("import('./StartPage.jsx')"));
  assert.ok(!/from '\.\/(App|service)\.jsx?'/.test(page), 'the sign-in code loads only when it is needed');
  assert.ok(read('../vite.config.js').includes('indexOf("/sell/start")'));
  // Since 2026-12-18 the QR code, the /yt link and the paid ads (whose address is /sell/start?...&utm_medium=paid_video) open the home page: 91 landings on this page brought no sign-up.
  const { redirects } = JSON.parse(read('../vercel.json'));
  assert.ok(redirects.find(r => r.source === '/yt').destination.startsWith('/?utm_source=youtube'));
  const paid = redirects.find(r => r.source === '/sell/start');
  assert.deepEqual([paid.has, paid.destination, paid.permanent], [[{ type: 'query', key: 'utm_medium', value: 'paid_video' }], '/', false]);
});
