// What the Account dashboard shows, worked out from data the app already has (sales, alerts, listings), so it needs no new database calls. Plain functions, tested on their own.

const DAY_MS = 24 * 60 * 60 * 1000;
const dayKey = value => new Date(value).toISOString().slice(0, 10);

// Sales (gross, in cents) for each of the last `days` days, oldest first, including days with nothing sold.
export function salesByDay(sales = [], { days = 30, now = Date.now() } = {}) {
  const today = new Date(now); today.setUTCHours(0, 0, 0, 0);
  const buckets = Array.from({ length: days }, (_, index) => ({ day: dayKey(today.getTime() - (days - 1 - index) * DAY_MS), cents: 0 }));
  const byDay = new Map(buckets.map(bucket => [bucket.day, bucket]));
  for (const sale of sales) {
    if (!sale?.created_at || sale.escrow_status === 'refunded') continue; // a refunded sale is not revenue
    const bucket = byDay.get(dayKey(sale.created_at));
    if (bucket) bucket.cents += Number(sale.price_cents) || 0;
  }
  return buckets;
}

// Bar heights for a chart `height` units tall: the biggest day fills it, an empty day is a thin stub.
export function barHeights(values, height = 80, stub = 2) {
  const max = Math.max(0, ...values);
  return values.map(value => (max > 0 && value > 0 ? Math.max(stub + 2, Math.round((value / max) * height)) : stub));
}

export const sumCents = buckets => buckets.reduce((total, bucket) => total + bucket.cents, 0);

// What a sale is up to, in two words.
export function saleStatus(sale) {
  if (sale.escrow_status === 'refunded') return 'Refunded';
  if (sale.refund_status === 'pending' || sale.refund_status === 'partial_offered' || sale.refund_status === 'return_required') return 'Refund requested';
  if (sale.escrow_status === 'released') return 'Paid out';
  if (sale.fulfillment_method === 'pickup') return sale.seller_marked_picked_up_at ? 'Handed off' : 'Pickup';
  return sale.shipped_at ? 'Shipped' : 'To ship';
}
export const saleNeedsAction = sale => saleStatus(sale) === 'To ship' || saleStatus(sale) === 'Pickup' || saleStatus(sale) === 'Refund requested';

export const recentSales = (sales = [], count = 5) => [...sales].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, count);

export const activeListingCount = (items = [], userId) => items.filter(item => item.seller_id === userId && item.status === 'active').length;

// "Needs your attention": the bell's alerts, grouped by kind with a count, in the order a seller would want them.
const ATTENTION = [
  ['ship_pending', n => `${n} ${n === 1 ? 'order' : 'orders'} to ship`],
  ['pickup_awaiting_handoff', n => `${n} ${n === 1 ? 'pickup' : 'pickups'} to hand off`],
  ['refund_pending', n => `${n} refund ${n === 1 ? 'request' : 'requests'}`],
  ['buy_request_pending', n => `${n} buy ${n === 1 ? 'request' : 'requests'} waiting`],
  ['payout_setup', () => 'Finish payout setup'],
  ['auction_relist', n => `${n} ended ${n === 1 ? 'auction' : 'auctions'} to relist`],
  ['inspect_delivered', n => `${n} ${n === 1 ? 'item' : 'items'} to inspect`],
  ['pickup_inspect', n => `${n} ${n === 1 ? 'item' : 'items'} to inspect`],
  ['pickup_code_ready', () => 'A pickup code is ready'],
  ['partial_offered', () => 'A partial refund is waiting for you'],
  ['return_required', () => 'Ship an item back for your refund'],
  ['message', n => `${n} new ${n === 1 ? 'message' : 'messages'}`],
];
export function attentionItems(notifications = []) {
  const items = [];
  for (const [kind, label] of ATTENTION) {
    const matching = notifications.filter(n => n.kind === kind);
    if (matching.length) items.push({ kind, count: matching.length, label: label(matching.length), notification: matching[0] });
  }
  const known = new Set(ATTENTION.map(([kind]) => kind));
  for (const n of notifications) if (!known.has(n.kind) && n.message) items.push({ kind: n.kind, count: 1, label: n.message, notification: n });
  return items;
}

export const compactMoney = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
