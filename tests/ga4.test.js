import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {shouldStartGa4, startGa4, trackGa4, resetGa4ForTests, GA4_MEASUREMENT_ID} from '../src/ga4.js';
import {trackEvent} from '../src/events.js';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

function fakeBrowser(hostname) {
  const calls = [];
  globalThis.window = {location: {hostname}, gtag: (...args) => calls.push(args)};
  return calls;
}
function cleanup() { delete globalThis.window; resetGa4ForTests(); }

test('GA4 only starts with a real ID, on the real sites, outside Europe, and without a Global Privacy Control signal', () => {
  const ok = {measurementId: GA4_MEASUREMENT_ID, hostname: 'credabilia.com', timeZone: 'America/Los_Angeles', globalPrivacyControl: false};
  assert.equal(shouldStartGa4(ok), true);
  assert.equal(shouldStartGa4({...ok, hostname: 'www.credabilia.app'}), true);
  assert.equal(shouldStartGa4({...ok, measurementId: ''}), false);
  assert.equal(shouldStartGa4({...ok, measurementId: 'UA-12345-1'}), false, 'old Universal Analytics ids are not GA4');
  assert.equal(shouldStartGa4({...ok, hostname: 'localhost'}), false, 'local testing and the phone apps run on localhost');
  assert.equal(shouldStartGa4({...ok, hostname: 'preview-1.vercel.app'}), false);
  assert.equal(shouldStartGa4({...ok, hostname: 'credabilia.com.evil.test'}), false);
  assert.equal(shouldStartGa4({...ok, timeZone: 'Europe/London'}), false);
  assert.equal(shouldStartGa4({...ok, timeZone: 'Atlantic/Reykjavik'}), false);
  assert.equal(shouldStartGa4({...ok, globalPrivacyControl: true}), false);
});

test('startGa4 configures the measurement id once, and does nothing off the real sites or without the Google tag', () => {
  try {
    let calls = fakeBrowser('localhost');
    assert.equal(startGa4(GA4_MEASUREMENT_ID, 'America/New_York'), false);
    assert.equal(calls.length, 0);
    cleanup();

    globalThis.window = {location: {hostname: 'credabilia.com'}};
    assert.equal(startGa4(GA4_MEASUREMENT_ID, 'America/New_York'), false, 'no gtag loaded');
    cleanup();

    calls = fakeBrowser('credabilia.com');
    assert.equal(startGa4(GA4_MEASUREMENT_ID, 'Europe/Berlin'), false);
    assert.equal(calls.length, 0);
    assert.equal(startGa4(GA4_MEASUREMENT_ID, 'America/New_York'), true);
    assert.deepEqual(calls, [['config', GA4_MEASUREMENT_ID]]);
    assert.equal(startGa4(GA4_MEASUREMENT_ID, 'America/New_York'), true);
    assert.equal(calls.length, 1, 'configured only once');
  } finally { cleanup(); }
});

test('funnel events reach GA4 only after it started, with the same plain labels', () => {
  try {
    const calls = fakeBrowser('credabilia.com');
    assert.equal(trackGa4('listing_published', {type: 'auction'}), false, 'not started yet');
    startGa4(GA4_MEASUREMENT_ID, 'America/Chicago');
    calls.length = 0;
    trackEvent('listing_published', {type: 'auction'});
    assert.deepEqual(calls, [['event', 'listing_published', {type: 'auction', send_to: GA4_MEASUREMENT_ID}]]);
    calls.length = 0;
    trackEvent('not_a_funnel_event');
    assert.equal(calls.length, 0, 'anything outside the funnel list is never sent');
  } finally { cleanup(); }
});

test('the app starts GA4 at load and the Privacy Policy names Google Analytics', async () => {
  const main = await read('src/main.jsx');
  assert.match(main, /startGa4\(\);/);
  const legal = await read('src/Legal.jsx');
  assert.match(legal, /We also use Google Analytics on credabilia\.com/);
  assert.match(legal, /_ga/);
});
