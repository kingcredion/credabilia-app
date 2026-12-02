// Sharing one item: what goes in the message and which link goes with it. The link is the item's own page (credabilia.com/item/<id>), so whoever opens it lands
// on that item. A signed-in member's invite code rides along (?ref=), so sharing an item also counts as a giveaway invite; it earns a ticket only when the friend joins
// and finishes Stripe setup, and the message never promises that.
export function itemShareLink(item, { origin = 'https://credabilia.com', referral = null } = {}) {
  const base = `${String(origin).replace(/\/+$/, '')}/item/${item.id}`;
  const code = referral?.code;
  return code ? `${base}?ref=${encodeURIComponent(code)}` : base;
}

const dollars = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });
export function itemShareText(item) {
  const price = typeof item.price_cents === 'number' && item.price_cents > 0 ? ` for ${dollars(item.price_cents)}` : '';
  return `${item.title}${price} on Credabilia. Take a look:`;
}

// Which store badges to show someone on the web: the one for their phone, or both on a computer.
export function storeBadgesFor(userAgent = '') {
  const ua = String(userAgent);
  if (/iPhone|iPad|iPod/i.test(ua)) return ['apple'];
  if (/Android/i.test(ua)) return ['google'];
  return ['apple', 'google'];
}
