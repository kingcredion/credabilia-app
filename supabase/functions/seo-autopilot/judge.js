// Did a change help? A guide's own before-and-after cannot say: the whole site's search traffic moves from week to week, so every change
// would look like a win in a rising month. Each changed guide is therefore read beside the guides nobody touched over the same days.
// `guide` and `others` each hold {before, after} with clicks, impressions and average position. `look` is how many days after the change
// the results reach (16, then 30, then 44): a guide with too few searches to tell is simply measured for longer.
//
// A win is locked in for good and a loss is undone, so both need proof. Four clicks after two is luck as often as not. The test below
// compares click rates and allows for how small all four click counts are (a log ratio over its standard error), which is why a guide
// with a handful of clicks nearly always ends as "no clear difference".
const PROOF = 2.3, ENOUGH = 5, LAST_LOOK = 44, MIN_OTHERS = 300, BEFORE_DAYS = 14;
const n = v => Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : 0;
const rate = w => (n(w?.clicks) + 0.5) / n(w?.impressions);

export function judge({ guide, others, look = 16 } = {}) {
  const before = guide?.before, after = guide?.after, last = look >= LAST_LOOK;
  const wait = why => last ? { status: 'flat', verdict: { why } } : { status: 'wait' };
  if (!n(before?.impressions) || !n(after?.impressions)) return wait('Too few searches to tell, so it stays.');
  const steady = n(others?.before?.impressions) >= MIN_OTHERS && n(others?.after?.impressions) >= MIN_OTHERS;
  const drift = steady ? rate(others.after) / rate(others.before) : 1;
  const expected = n(after.impressions) * rate(before) * drift;
  const spread = Math.sqrt([before, after, ...(steady ? [others.before, others.after] : [])].reduce((sum, w) => sum + 1 / (n(w.clicks) + 0.5), 0));
  const score = Math.log((n(after.clicks) + 0.5) / expected) / spread;
  const facts = { clicks_before: n(before.clicks), clicks_after: n(after.clicks), expected_clicks: Math.round(expected * 10) / 10,
    shown_before: n(before.impressions), shown_after: n(after.impressions), days: look };

  // Falling in the results: much lower on the page, and shown less than half as often each day as before, both by itself and beside the others.
  const daily = w => n(w?.after?.impressions) / Math.max(1, look - 2) / (n(w?.before?.impressions) / BEFORE_DAYS);
  if (n(before.impressions) >= 100 && before.position != null && after.position != null && n(after.position) - n(before.position) > 5
    && daily(guide) < 0.5 && (!steady || daily(guide) < daily(others) * 0.5))
    return { status: 'reverted', verdict: { ...facts, why: 'The guide fell in the results and is shown less than half as often as before, so the old wording is back.' } };
  if (score >= PROOF) return { status: 'kept', verdict: { ...facts, why: 'Clearly more clicks than the guides left alone would predict, so it is kept.' } };
  if (score <= -PROOF) return { status: 'reverted', verdict: { ...facts, why: 'Clearly fewer clicks than the guides left alone would predict, so the old wording is back.' } };
  if (expected < ENOUGH || n(before.clicks) < ENOUGH) return wait('Too few clicks to tell, so it stays.');
  return { status: 'flat', verdict: { ...facts, why: 'No clear difference, so it stays and another angle may be tried.' } };
}

// The shape of a title, so the daily review can learn which shapes win on this site.
export const styleOf = change => /^(how|what|is|are|should|can)\b/i.test(change?.title || '') ? 'question' : change?.focus || /\bsigned\b/i.test(change?.title || '') ? 'item' : 'plain';
