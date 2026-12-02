import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {salesByDay, barHeights, sumCents, saleStatus, saleNeedsAction, recentSales, activeListingCount, attentionItems, compactMoney} from '../src/dashboardData.js';

const NOW = Date.parse('2026-12-02T15:00:00Z');
const daysAgo = days => new Date(NOW - days * 86400000).toISOString();

test('sales by day: thirty days, oldest first, empty days included, refunds left out', () => {
  const sales = [{created_at: daysAgo(0), price_cents: 7200}, {created_at: daysAgo(0), price_cents: 800}, {created_at: daysAgo(3), price_cents: 5500}, {created_at: daysAgo(29), price_cents: 100},
    {created_at: daysAgo(30), price_cents: 99999}, {created_at: daysAgo(2), price_cents: 4000, escrow_status: 'refunded'}, {price_cents: 5}];
  const days = salesByDay(sales, {now: NOW});
  assert.equal(days.length, 30);
  assert.equal(days[29].day, '2026-12-02'); assert.equal(days[29].cents, 8000, 'two sales on the same day add up');
  assert.equal(days[26].cents, 5500); assert.equal(days[0].day, '2026-11-03'); assert.equal(days[0].cents, 100);
  assert.equal(days[27].cents, 0, 'a refunded sale is not revenue');
  assert.equal(sumCents(days), 13600, 'the sale 30 days ago and the one with no date are outside the window');
});

test('bar heights: the biggest day fills the chart, quiet days are a thin stub', () => {
  assert.deepEqual(barHeights([0, 50, 100, 0], 80), [2, 40, 80, 2]);
  assert.deepEqual(barHeights([0, 0, 0], 80), [2, 2, 2], 'no sales: all stubs, no division by zero');
  assert.ok(barHeights([1, 1000], 80)[0] >= 4, 'a tiny day is still visible');
});

test('what a sale is up to, and which ones need the seller', () => {
  assert.equal(saleStatus({escrow_status: 'refunded'}), 'Refunded');
  assert.equal(saleStatus({escrow_status: 'held', refund_status: 'pending'}), 'Refund requested');
  assert.equal(saleStatus({escrow_status: 'released', shipped_at: 'x'}), 'Paid out');
  assert.equal(saleStatus({escrow_status: 'held', shipped_at: 'x'}), 'Shipped');
  assert.equal(saleStatus({escrow_status: 'held'}), 'To ship');
  assert.equal(saleStatus({escrow_status: 'held', fulfillment_method: 'pickup'}), 'Pickup');
  assert.equal(saleStatus({escrow_status: 'held', fulfillment_method: 'pickup', seller_marked_picked_up_at: 'x'}), 'Handed off');
  assert.deepEqual(['To ship', 'Pickup', 'Refund requested'].map(status => saleNeedsAction({escrow_status: 'held', ...(status === 'Pickup' ? {fulfillment_method: 'pickup'} : status === 'Refund requested' ? {refund_status: 'pending'} : {})})), [true, true, true]);
  assert.equal(saleNeedsAction({escrow_status: 'released'}), false);
});

test('recent sales newest first, active listings count only the member\'s own live ones', () => {
  const sales = [{id: 'a', created_at: daysAgo(5)}, {id: 'b', created_at: daysAgo(1)}, {id: 'c', created_at: daysAgo(9)}];
  assert.deepEqual(recentSales(sales, 2).map(sale => sale.id), ['b', 'a']);
  assert.equal(activeListingCount([{seller_id: 'me', status: 'active'}, {seller_id: 'me', status: 'sold'}, {seller_id: 'me', status: 'needs_review'}, {seller_id: 'you', status: 'active'}, {seller_id: 'me', status: 'active'}], 'me'), 2);
});

test('needs your attention: grouped by kind with counts, in the order a seller wants them, every alert accounted for', () => {
  const alerts = [{kind: 'message', message: 'm1'}, {kind: 'ship_pending', message: 's1'}, {kind: 'ship_pending', message: 's2'}, {kind: 'buy_request_pending', message: 'b1'}, {kind: 'payout_setup', message: 'p'}, {kind: 'brand_new_kind', message: 'Something new happened'}];
  const items = attentionItems(alerts);
  assert.deepEqual(items.map(item => item.label), ['2 orders to ship', '1 buy request waiting', 'Finish payout setup', '1 new message', 'Something new happened']);
  assert.equal(items[0].notification.message, 's1', 'tapping it opens the first one');
  assert.deepEqual(attentionItems([]), []);
  assert.equal(attentionItems([{kind: 'ship_pending'}])[0].label, '1 order to ship');
});

test('money shows dollars without needless cents', () => {
  assert.equal(compactMoney(51500), '$515'); assert.equal(compactMoney(1999), '$19.99'); assert.equal(compactMoney(0), '$0'); assert.equal(compactMoney(123456700), '$1,234,567');
});

test('the Account page shows the dashboard, with the old stat grid gone and the layout built for phones and computers', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), dash = readFileSync(new URL('../src/Dashboard.jsx', import.meta.url), 'utf8'), css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(app.includes('<Dashboard service={service} userId={session.user.id} sales={sales} notifications={notifications} items={items}'));
  assert.ok(!app.includes('function DashboardStats'), 'the old flat grid of cards is gone');
  assert.ok(app.includes('onOpenNotification={focusNotification} onCreate={openCreate}'), 'tapping an alert goes where the bell would go');
  for (const piece of ['Needs your attention', 'Revenue earned', 'Sales, last 30 days', 'Selling', 'Buying', 'Community', 'Recent sales', 'No sales yet']) assert.ok(dash.includes(piece), piece);
  assert.match(css, /\.dash-groups\{display:grid;grid-template-columns:repeat\(3,/);
  assert.match(css, /@media\(max-width:900px\)\{\.dash-hero\{grid-template-columns:minmax\(0,1fr\)\}\.dash-groups\{grid-template-columns:minmax\(0,1fr\)\}\}/);
  assert.match(css, /\.dash-tiles \.dash-tile:last-child:nth-child\(odd\)\{grid-column:1\/-1\}/);
});

test('on mid-width screens the three groups are narrow, so their tiles go one to a row instead of being squeezed', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /@media\(min-width:901px\) and \(max-width:1280px\)\{\.dash-tiles\{grid-template-columns:minmax\(0,1fr\)\}\}/);
});
