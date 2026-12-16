import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claudeSeoBrief, isNew, refreshSeo, sortSuggestions } from '../src/seoBrief.js';

const ali = 'https://credabilia.com/autograph/muhammad-ali', mantle = 'https://credabilia.com/autograph/mickey-mantle';
const action = page => ({ page, query: '', reason: 'Reason', title: 'Title for ' + page.split('/').pop(), description: 'Description', content: 'Content', link_from: '', anchor: '' });
const saved = { data_day: '2026-12-12', generated_at: '2026-12-14T22:16:55Z', model: 'm', evidence: [], actions: [action(ali), action(mantle)],
  articles: [{ query: 'jordan photo value', title: 'Jordan photos', angle: 'Angle' }, { query: 'authentic ali signature', title: 'Ali signature', angle: 'Angle' }] };
const brief = { saved, tracked: [{ page: ali, data_day: '2026-12-12', changed_on: '2026-12-15', windows: { before: {}, after: {} } }],
  closed: [{ kind: 'article', target: 'authentic ali signature', status: 'skipped', closed_on: '2026-12-15' }], first_seen: { [mantle]: '2026-12-13T09:00:00Z' } };

test('finished and skipped suggestions leave the to-do list', () => {
  const { open, finished } = sortSuggestions(brief);
  assert.deepEqual(open.map(i => i.target), [mantle, 'jordan photo value']);
  assert.deepEqual(finished.map(i => [i.target, i.status, i.tracked]), [[ali, 'done', true], ['authentic ali signature', 'skipped', false]]);
  assert.equal(open[0].seen, '2026-12-13T09:00:00Z'); assert.equal(open[1].seen, saved.generated_at);
  assert.deepEqual(sortSuggestions(null), { open: [], finished: [] });
  const now = Date.parse('2026-12-15T10:00:00Z');
  assert.equal(isNew('2026-12-14T22:16:55Z', now), true); assert.equal(isNew('2026-12-13T09:00:00Z', now), false); assert.equal(isNew('', now), false);
});

test('Copy for Claude hands over only what is still open', () => {
  const text = claudeSeoBrief({ newest_day: '2026-12-12' }, { ...brief, tracked: [{ ...brief.tracked[0], windows: { before: { start: 'a', end: 'b', days: 1 }, after: { start: 'a', end: 'b', days: 0 } } }] });
  assert.match(text, /1\. https:\/\/credabilia\.com\/autograph\/mickey-mantle/); assert.match(text, /Jordan photos/);
  assert.doesNotMatch(text, /Title for muhammad-ali|Ali signature/);
});

function fake({ sync = { state: 'started', since: '2026-12-16T05:00:00Z' }, syncStatus = 'ok', review, latest }) {
  const steps = [];
  return { steps, refreshSeo: async step => { steps.push(step); return step === 'sync' ? sync : review; },
    adminSeoReport: async () => ({ sync: { ran_at: '2026-12-16T05:00:09Z', status: syncStatus } }), adminSeoBrief: async () => ({ latest }) };
}
const go = service => refreshSeo(service, { wait: async () => {} });

test('Refresh says plainly whether anything is new', async () => {
  assert.match(await go(fake({ review: { state: 'current' } })), /up to date/);
  assert.match(await go(fake({ review: { state: 'tomorrow' } })), /overnight/);
  const review = { state: 'started', data_day: '2026-12-13' };
  assert.equal(await go(fake({ review, latest: { data_day: '2026-12-13', status: 'ready' } })), 'New suggestions are ready.');
  assert.match(await go(fake({ review, latest: { data_day: '2026-12-13', status: 'failed' } })), /did not finish/);
  assert.match(await go(fake({ review, latest: { data_day: '2026-12-12', status: 'ready' } })), /still being written/, 'an older review is never called new');
  const failed = fake({ syncStatus: 'failed' });
  assert.match(await go(failed), /could not be reached/); assert.deepEqual(failed.steps, ['sync'], 'no review after a failed import');
});
