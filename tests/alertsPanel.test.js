import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {alertRows, timeAgo, ALERT_ACTIONS, URGENT_KINDS} from '../src/alertsPanel.js';
import {notificationKey} from '../src/notifications.js';

const NOW = Date.parse('2026-12-02T12:00:00Z');
const ago = minutes => new Date(NOW - minutes * 60000).toISOString();

test('how long ago, in the shortest honest words', () => {
  assert.equal(timeAgo(ago(0), NOW), 'Just now'); assert.equal(timeAgo(ago(5), NOW), '5 min ago'); assert.equal(timeAgo(ago(60), NOW), '1h ago'); assert.equal(timeAgo(ago(26 * 60), NOW), '1d ago');
  assert.equal(timeAgo(ago(10 * 24 * 60), NOW), '10d ago'); assert.match(timeAgo(ago(45 * 24 * 60), NOW), /^[A-Z][a-z]{2} \d+$/); assert.equal(timeAgo(undefined, NOW), ''); assert.equal(timeAgo('nonsense', NOW), '');
});

test('three of the same kind fold into one row; a single alert is a short action with the item under it', () => {
  const alerts = [
    {kind: 'ship_pending', title: 'Mike Tyson signed boxing glove', listing_id: 'a', at: ago(30)}, {kind: 'ship_pending', title: '1968 Heritage baseball', listing_id: 'b', at: ago(120)}, {kind: 'ship_pending', title: 'Mike Tyson signed boxing glove', listing_id: 'c', at: ago(600)},
    {kind: 'message', title: 'Pennant', conversation_id: 'x', at: ago(2)},
    {kind: 'payout_setup', title: '', at: ago(3000)},
  ];
  const rows = alertRows(alerts, {now: NOW});
  assert.deepEqual(rows.map(row => row.title), ['3 orders to ship', 'Finish payout setup', 'New message']);
  assert.equal(rows[0].sub, 'Mike Tyson signed boxing glove, 1968 Heritage baseball', 'the same item is not listed twice');
  assert.equal(rows[0].time, '30 min ago', 'the newest in the group');
  assert.deepEqual([rows[0].urgent, rows[1].urgent, rows[2].urgent], [true, false, false]);
  const single = alertRows([alerts[0]], {now: NOW})[0];
  assert.deepEqual([single.title, single.sub, single.count], ['Ship now', 'Mike Tyson signed boxing glove', 1]);
  assert.equal(rows[2].sub, 'Pennant');
});

test('the blue dot marks what was new when the panel opened, per row', () => {
  const a = {kind: 'ship_pending', title: 'A', listing_id: '1', at: ago(5)}, b = {kind: 'ship_pending', title: 'B', listing_id: '2', at: ago(9)}, c = {kind: 'message', title: 'C', conversation_id: '3', at: ago(7)};
  const fresh = new Set([notificationKey(b)]);
  const rows = alertRows([a, b, c], {freshKeys: fresh, now: NOW});
  assert.deepEqual(rows.map(row => [row.kind, row.fresh]), [['ship_pending', true], ['message', false]], 'a group is fresh when any of its alerts is');
  assert.deepEqual(alertRows([a], {now: NOW}).map(row => row.fresh), [false]);
});

test('an alert kind nobody wrote words for still shows, with its own message', () => {
  const rows = alertRows([{kind: 'brand_new_kind', message: 'Something happened', title: 'X', at: ago(1)}], {now: NOW});
  assert.equal(rows.length, 1); assert.equal(rows[0].title, 'Something happened');
  assert.deepEqual(alertRows([], {now: NOW}), []);
  for (const kind of URGENT_KINDS) assert.ok(ALERT_ACTIONS[kind], kind + ' has a short action');
});

test('the bell shows the new panel: a header with the count, icon tiles, urgent edge and dots; opening remembers what was new', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  for (const piece of ['<strong>Alerts</strong>', "{notifications.length === 1 ? 'needs' : 'need'} you", 'className="notif-icon"', "row.urgent ? ' is-urgent' : ''", 'className="notif-dot"', 'setFresh(new Set(freshKeys)); onOpen?.(notifications);', 'freshKeys={loud.map(notificationKey)}']) assert.ok(app.includes(piece), piece);
  assert.match(css, /\.notif-row\.is-urgent::before\{[^}]*background:var\(--brand-gold\)/);
  assert.match(css, /\.notif-dot\{[^}]*background:#0f62fe/);
});
