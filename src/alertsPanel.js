// The rows in the bell's Alerts panel, worked out from the member's alerts. Alerts of the same kind are folded into one row with a count ("3 orders to ship"); a single alert
// reads as a short action ("Ship now") with the item's name under it and how long ago. Plain functions, tested on their own.
import { attentionItems } from './dashboardData.js';
import { notificationKey } from './notifications.js';

// What to do, in two or three words, for a single alert.
export const ALERT_ACTIONS = {
  ship_pending: 'Ship now',
  pickup_awaiting_handoff: 'Hand off the pickup',
  refund_pending: 'Answer a refund request',
  buy_request_pending: 'Confirm a buy request',
  payout_setup: 'Finish payout setup',
  auction_relist: 'Relist an ended auction',
  inspect_delivered: 'Inspect your item',
  pickup_inspect: 'Inspect your item',
  pickup_code_ready: 'Your pickup code is ready',
  partial_offered: 'A partial refund is offered',
  return_required: 'Ship it back for your refund',
  message: 'New message',
};
// The ones that cost somebody money or time if they wait.
export const URGENT_KINDS = new Set(['ship_pending', 'refund_pending', 'pickup_awaiting_handoff', 'return_required']);

export function timeAgo(at, now = Date.now()) {
  const then = Date.parse(at);
  if (!Number.isFinite(then)) return '';
  const minutes = Math.floor((now - then) / 60000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ago` : new Date(then).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const unique = list => [...new Set(list.filter(Boolean))];

// freshKeys: the keys (see notificationKey) of the alerts that were new when the panel opened; they get a blue dot.
export function alertRows(notifications = [], { freshKeys = new Set(), now = Date.now() } = {}) {
  return attentionItems(notifications).map(entry => {
    // Kinds that are folded share one row; any other kind is one row per alert (e.g. one per member you follow), so the row is that alert alone.
    const sameKind = notifications.filter(n => n.kind === entry.kind);
    const group = sameKind.length === entry.count ? sameKind : [entry.notification];
    const latest = group.map(n => n.at).filter(Boolean).sort().pop();
    const titles = unique(group.map(n => n.title));
    const single = entry.count === 1;
    return {
      kind: entry.kind,
      key: entry.kind + '|' + notificationKey(group[0]),
      count: entry.count,
      title: single ? (ALERT_ACTIONS[entry.kind] || entry.label) : entry.label,
      sub: single ? (group[0].title || (ALERT_ACTIONS[entry.kind] ? '' : '')) : titles.join(', '),
      time: timeAgo(latest, now),
      urgent: URGENT_KINDS.has(entry.kind),
      fresh: group.some(n => freshKeys.has(notificationKey(n))),
      notification: entry.notification,
    };
  });
}
