import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import { isPrivatePage, isUncounted } from '../src/ownTraffic.js';
import { GA4_MEASUREMENT_ID } from '../src/ga4.js';
import { trackEvent } from '../src/events.js';
import { trackItemListed } from '../src/analytics.js';
import { storyPage, archivePage, videosPage } from '../api/kingdom.js';
import { signerPage, signersIndexPage } from '../api/autograph.js';
import { guidePage, GUIDES } from '../api/certificate-guide.js';
import { SIGNERS } from '../src/signerGuides.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const TAG = '<script src="/page-analytics.js" defer></script>';

test('every page the server writes carries the Analytics tag once', async () => {
  const story = { slug: 'a', title: 'A', description: 'd', published_on: '2026-12-01', sections: [] };
  const pages = { story: storyPage(story), archive: archivePage([story]), videos: videosPage([]), signer: signerPage(SIGNERS[0]), index: signersIndexPage(), guide: guidePage(Object.values(GUIDES)[0]), lennon: await read('public/kingdom/john-lennon-guitar.html') };
  for (const [name, html] of Object.entries(pages)) assert.equal(html.split(TAG).length, 2, name);
});

test('the tag counts real visitors only: not our devices, Europe, Global Privacy Control or other hosts', async () => {
  const code = await read('public/page-analytics.js');
  const run = ({ hostname = 'credabilia.com', staff = null, gpc = false, zone = 'America/New_York' } = {}) => {
    const added = [], window = {};
    const context = { window, location: { hostname }, navigator: { globalPrivacyControl: gpc }, localStorage: { getItem: () => staff }, Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: zone }) }) }, Date,
      document: { createElement: () => ({}), head: { appendChild: s => added.push(s.src) } } };
    Object.defineProperty(context, 'gtag', { get: () => window.gtag });
    vm.runInNewContext(code, context);
    return { added: [...added], configs: Array.from(window.dataLayer || [], a => Array.from(a)).filter(a => a[0] === 'config').map(a => a[1]) };
  };
  assert.deepEqual(run(), { added: ['https://www.googletagmanager.com/gtag/js?id=' + GA4_MEASUREMENT_ID], configs: [GA4_MEASUREMENT_ID] });
  for (const off of [{ staff: '1' }, { gpc: true }, { zone: 'Europe/London' }, { hostname: 'localhost' }, { hostname: 'credabilia.com.evil.test' }]) assert.deepEqual(run(off), { added: [], configs: [] }, JSON.stringify(off));
});

test("a dealer's private link is never sent to any visitor counter", async () => {
  const at = pathname => ({ location: { pathname, hostname: 'credabilia.com' }, localStorage: { getItem: () => null } });
  for (const path of ['/dealer/upload/key', '/dealer/prices/key', '/dealer/payouts/key', '/Dealer/answer/key', '/dealer']) { assert.ok(isPrivatePage(at(path)), path); assert.ok(isUncounted(at(path)), path); }
  for (const path of ['/', '/sell', '/dealers-choice', '/item/dealer', '/autograph/madonna']) assert.ok(!isUncounted(at(path)), path);
  const calls = [];
  globalThis.window = { ...at('/dealer/prices/key'), gtag: (...a) => calls.push(a), clarity: (...a) => calls.push(a) };
  try { assert.equal(trackEvent('listing_published', {}), false); assert.equal(trackItemListed('x'), false); assert.equal(calls.length, 0); } finally { delete globalThis.window; }
  const main = await read('src/main.jsx');
  for (const start of ['startClarity', 'startMetaPixel', 'startGa4']) assert.ok(main.includes('if (!uncounted) ' + start + '();'), start);
  // index.html's own script: the Google library and the Ads tag on a normal page, neither on a private link.
  const html = await read('index.html');
  assert.ok(!/<script[^>]+src="[^"]*googletagmanager/.test(html));
  const code = html.match(/<script>(\s*window\.dataLayer[\s\S]*?)<\/script>/)[1];
  const load = pathname => {
    const added = [], window = {};
    const context = { window, location: { hostname: 'credabilia.com', pathname }, localStorage: { getItem: () => null }, Date, document: { createElement: () => ({}), head: { appendChild: s => added.push(s.src) } } };
    Object.defineProperty(context, 'dataLayer', { get: () => window.dataLayer });
    vm.runInNewContext(code, context);
    return added.length + '/' + window.dataLayer.filter(a => a[0] === 'config').length;
  };
  assert.equal(load('/'), '1/1'); assert.equal(load('/sell'), '1/1');
  assert.equal(load('/dealer/upload/key'), '0/0');
});
