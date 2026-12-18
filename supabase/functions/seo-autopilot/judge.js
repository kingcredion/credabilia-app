// Did a change help? A guide's own before-and-after cannot say: the whole site's search traffic moves from week to week, so every change
// would look like a win in a rising month. Each changed guide is therefore read beside the guides nobody touched over the same days.
// `guide` and `others` each hold {before, after} with clicks, impressions and average position.
const MIN_IMPRESSIONS = 100, MIN_OTHERS = 300;
const n = v => Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0;
const rate = w => n(w?.impressions) ? n(w.clicks) / n(w.impressions) : 0;
const clamp = (v, low, high) => Math.min(high, Math.max(low, v));

export function judge({ guide, others } = {}) {
  const before = guide?.before, after = guide?.after;
  if (n(before?.impressions) < MIN_IMPRESSIONS || n(after?.impressions) < MIN_IMPRESSIONS)
    return { status: 'flat', verdict: { why: 'Too few searches to tell, so it stays.' } };
  const steady = n(others?.before?.impressions) >= MIN_OTHERS && n(others?.after?.impressions) >= MIN_OTHERS;
  // How the untouched guides moved: their click rate, and how often they were shown.
  const drift = steady && rate(others.before) > 0 ? clamp(rate(others.after) / rate(others.before), 0.25, 4) : 1;
  const reach = steady ? clamp(n(others.after.impressions) / n(others.before.impressions), 0.1, 10) : 1;
  const expected = n(after.impressions) * rate(before) * drift, margin = Math.max(2, 2 * Math.sqrt(expected));
  const facts = { clicks_before: n(before.clicks), clicks_after: n(after.clicks), expected_clicks: Math.round(expected * 10) / 10,
    shown_before: n(before.impressions), shown_after: n(after.impressions) };
  const slipped = Number.isFinite(Number(before.position)) && Number.isFinite(Number(after.position)) && Number(after.position) - Number(before.position) > 5;
  if (slipped && n(after.impressions) < n(before.impressions) * reach * 0.5)
    return { status: 'reverted', verdict: { ...facts, why: 'The guide fell in the results and was shown far less than the guides left alone, so the old wording is back.' } };
  if (n(after.clicks) >= expected + margin)
    return { status: 'kept', verdict: { ...facts, why: 'Clearly more clicks than the guides left alone would predict, so it is kept.' } };
  if (n(before.clicks) >= 3 && n(after.clicks) <= expected - margin)
    return { status: 'reverted', verdict: { ...facts, why: 'Clearly fewer clicks than the guides left alone would predict, so the old wording is back.' } };
  return { status: 'flat', verdict: { ...facts, why: 'No clear difference, so it stays and another angle may be tried.' } };
}

// The shape of a title, so the daily review can learn which shapes win on this site.
export const styleOf = change => /^(how|what|is|are|should|can)\b/i.test(change?.title || '') ? 'question' : change?.focus || /\bsigned\b/i.test(change?.title || '') ? 'item' : 'plain';
