// What the Rewards tab says. The database (my_rewards) returns facts and amounts; the words live here so they can be tested without a screen.
// Credion Coins are shown as "coins" on this page: 1 coin is $1 of checkout credit (up to 50% of an item's price), nothing else.
import { referralLink, prizeShortName } from './giveaway.js';
import { inviteMessage } from './welcomeCard.js';

// The member's own invite link and the message that goes with it: the giveaway one while a giveaway is running, a plain one otherwise. null until the link is known.
export function inviteShare(referral, giveaway) {
  const url = referralLink(referral);
  if (!url) return null;
  return giveaway
    ? { url, title: 'A free giveaway on Credabilia', text: inviteMessage(prizeShortName(giveaway)) }
    : { url, title: 'Join me on Credabilia', text: 'I buy and sell signed memorabilia on Credabilia. Join with my link:' };
}

export function coins(cents) {
  const value = (Number(cents) || 0) / 100;
  const text = Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, '');
  return `${text} ${value === 1 ? 'coin' : 'coins'}`;
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One row per way to earn. status: 'done' (earned), 'waiting' (on its way), 'todo' (not started) or 'info' (always-on, nothing to finish).
// action names what the button does: 'payout' | 'create' | 'audit' | null.
export function rewardRows(data, { giveaway = null, referral = null } = {}) {
  if (!data) return [];
  const rows = [];

  const payout = data.payout || {};
  rows.push({
    key: 'payout', title: 'Finish payout setup', reward: `+${coins(payout.amount_cents)}`,
    status: payout.ready ? 'done' : 'todo',
    text: payout.ready ? 'Payouts are set up. You can sell and get paid.' : 'Connect payouts with Stripe so you can sell and get paid.',
    action: payout.ready ? null : 'payout', actionLabel: 'Set up payouts',
  });

  const first = data.first_listing || {};
  let firstText = 'Publish a listing with at least 3 photos of the item. It earns once it has been live for 7 days.';
  let firstStatus = 'todo';
  if (first.state === 'paid' || first.state === 'earned') { firstStatus = 'done'; firstText = 'Your first listing earned this.'; }
  else if (first.state === 'waiting') {
    firstStatus = 'waiting';
    firstText = `Your listing is live. It earns after 7 days live (${plural(first.days_left || 1, 'day', 'days')} to go).${payout.ready ? '' : ' Finish payout setup too.'}`;
  } else if (!payout.ready) firstText += ' Finish payout setup first.';
  rows.push({
    key: 'first_listing', title: 'Publish your first listing', reward: `+${coins(first.amount_cents)}`,
    status: firstStatus, text: firstText, action: firstStatus === 'todo' ? 'create' : null, actionLabel: 'Create a listing',
  });

  const sales = data.sales || { completed: 0, milestones: [] };
  const milestones = sales.milestones || [];
  const next = milestones.find(m => sales.completed < m.n);
  const ordinal = n => (n === 1 ? '1st' : n === 5 ? '5th' : n === 25 ? '25th' : `${n}th`);
  rows.push({
    key: 'sales', title: 'Complete sales',
    reward: milestones.map(m => `+${coins(m.amount_cents)} at ${ordinal(m.n)}`).join(' · '),
    status: !next ? 'done' : sales.completed > 0 ? 'waiting' : 'todo',
    text: `Completed sales so far: ${sales.completed}. Counts sales of $20 or more that have been paid out, one per buyer.`,
    action: null, actionLabel: '',
    steps: milestones.map(m => ({ n: m.n, label: ordinal(m.n), amount: coins(m.amount_cents), done: sales.completed >= m.n })),
  });

  const joined = referral?.signed_up ?? 0, verified = referral?.verified ?? 0;
  const ref = data.referral || {};
  const dollars = cents => `$${(Number(cents) || 0) / 100}`;
  const each = coins(ref.amount_cents ?? 200), min = dollars(ref.min_order_cents ?? 3000);
  const friendsText = `Share your invite link. When a friend you invite finishes a first order of ${min} or more, you both get ${each}.`
    + (giveaway ? ' A friend who finishes Stripe setup also earns you a giveaway ticket.' : '')
    + ` Joined: ${joined}${giveaway ? `, finished setup: ${verified}` : ''}. First orders paid: ${ref.friends_paid ?? 0}${ref.friends_waiting ? `, still to order: ${ref.friends_waiting}` : ''}.`;
  rows.push({
    key: 'friends', title: 'Invite friends', reward: `+${each} each${giveaway ? ' · +1 giveaway ticket' : ''}`,
    status: 'info', text: friendsText, action: null, actionLabel: '', invite: true,
  });
  if (ref.referred) {
    const paid = ref.welcome_state === 'paid' || ref.welcome_state === 'earned';
    rows.push({
      key: 'welcome', title: 'Welcome gift', reward: `+${each}`, status: paid ? 'done' : 'waiting',
      text: paid ? 'A friend invited you, and your first order earned this.' : `A friend invited you. Finish a first order of ${min} or more and get ${each}.`,
      action: null, actionLabel: '',
    });
  }

  rows.push({
    key: 'audit', title: 'Audit items', reward: '+5 XP each · monthly coin pool',
    status: 'info',
    text: 'Look closely at an item and explain what you see. The most active 10% of auditors each month share a pool of coins.',
    action: 'audit', actionLabel: 'Start auditing',
  });
  return rows;
}

// "You earned 2 coins: first listing." for the notice shown right after something is paid.
export function earnedNotice(paid) {
  if (!Array.isArray(paid) || !paid.length) return '';
  const total = paid.reduce((sum, p) => sum + (Number(p.amount_cents) || 0), 0);
  const what = paid.map(p => String(p.reason || 'Reward').replace(/^Reward — /, '').toLowerCase()).join(', ');
  return `You earned ${coins(total)}: ${what}.`;
}

export function ticketSummary(me) {
  if (!me) return null;
  if (!me.entered) return { value: '—', sub: 'Enter the giveaway to start earning tickets.' };
  return { value: String(me.tickets ?? 0), sub: `1 for entering · ${me.listings ?? 0} for listings live 7 days · ${me.referrals ?? 0} for friends` };
}

// --- Getting started: a real checklist, with "account created" already ticked because it is true. -------------------------------------------------------------------
export function gettingStarted(data) {
  if (!data) return null;
  const steps = [
    { key: 'account', label: 'Create your account', done: true },
    { key: 'payout', label: 'Finish payout setup', done: !!data.payout?.ready },
    { key: 'listing', label: 'Publish your first listing', done: !!data.first_listing && data.first_listing.state !== 'none' },
    { key: 'sale', label: 'Make your first sale', done: (data.sales?.completed || 0) >= 1 },
  ];
  const done = steps.filter(s => s.done).length;
  const next = steps.find(s => !s.done) || null;
  return { steps, done, total: steps.length, percent: Math.round((done / steps.length) * 100), next, complete: !next };
}

// --- The sale milestone track: evenly spaced stops (start, 1st, 5th, 25th), filled in proportion to how far between two stops the member is. ----------------------------
const ordinalOf = n => (n === 1 ? '1st' : n === 5 ? '5th' : n === 25 ? '25th' : `${n}th`);
export function salesTrack(sales) {
  const milestones = sales?.milestones || [];
  const completed = Math.max(0, sales?.completed || 0);
  if (!milestones.length) return null;
  const stops = [0, ...milestones.map(m => m.n)];
  let fill = 100;
  for (let i = 1; i < stops.length; i++) {
    if (completed < stops[i]) { fill = ((i - 1) + (completed - stops[i - 1]) / (stops[i] - stops[i - 1])) / (stops.length - 1) * 100; break; }
  }
  const next = milestones.find(m => completed < m.n) || null;
  return {
    fillPct: Math.round(fill * 10) / 10,
    nodes: milestones.map((m, i) => ({ n: m.n, label: ordinalOf(m.n), amount: coins(m.amount_cents), done: completed >= m.n, next: next?.n === m.n, left: Math.round(((i + 1) / (stops.length - 1)) * 1000) / 10 })),
    toGo: next ? next.n - completed : 0,
    nextLabel: next ? ordinalOf(next.n) : null,
    nextAmount: next ? coins(next.amount_cents) : null,
    complete: !next,
  };
}

// --- The live monthly auditor pool (reward_pool_status). All numbers are real; ranks move as others audit, and the text says so. -------------------------------------------
export function poolSummary(pool) {
  if (!pool) return null;
  const auditors = n => plural(n, 'auditor', 'auditors'), audits = n => plural(n, 'audit', 'audits');
  const detail = pool.winners > 0
    ? `Shared among the top 10% of auditors. Right now that is ${auditors(pool.winners)}, about ${coins(pool.share_cents)} each.`
    : 'Shared among the most active 10% of auditors. Nobody has audited yet this month.';
  let standing;
  if (pool.in_top) standing = `You are in the top 10% with ${audits(pool.my_audits)} this month.`;
  else if (pool.my_audits > 0) standing = `You have ${audits(pool.my_audits)} this month. About ${audits(pool.audits_to_top)} more to reach the top 10%.`;
  else if (!pool.auditors) standing = 'Be the first: one audit puts you in the top 10%.';
  else standing = `About ${audits(pool.audits_to_top)} puts you in the top 10%.`;
  return {
    amount: coins(pool.pool_cents), ends: `Ends in ${plural(pool.days_left, 'day', 'days')}`, detail, standing,
    fine: 'Ranks change as others audit. The pool is paid out at the start of next month.',
  };
}

// --- The balance counting up after something is paid. Pure so it can be tested; the page drives it with animation frames. -------------------------------------------------
export function countUpValue(from, to, t) {
  const p = Math.min(1, Math.max(0, t));
  const eased = 1 - Math.pow(1 - p, 3);
  return Math.round(from + (to - from) * eased);
}

// The coins that fly up when a reward is paid. Fixed numbers, no randomness, so a re-render never reshuffles them.
export const BURST_COINS = Array.from({ length: 14 }, (_, i) => ({
  x: ((i * 37) % 90) + 5,            // start across the card, in %
  dx: (i % 2 ? 1 : -1) * (14 + ((i * 11) % 40)), // drift sideways, px
  dy: 90 + ((i * 17) % 70),          // rise, px
  rot: ((i * 53) % 360) - 180,
  delay: (i % 7) * 0.07,
  size: 18 + ((i * 5) % 12),
}));

// --- Badges: earned from facts the database already holds. The database says which are earned; the words and the "next badge" hints live here.
// BADGE_LADDERS repeats the thresholds in member_badges (202612060189_rewards_growth.sql); a test keeps the two in step.
export const BADGES = {
  trusted_seller: { label: 'Trusted Seller', blurb: '3 completed sales, rated 4.5 or better' },
  top_seller: { label: 'Top Seller', blurb: '10 completed sales, rated 4.7 or better' },
  active_auditor: { label: 'Active Auditor', blurb: '10 audits' },
  senior_auditor: { label: 'Senior Auditor', blurb: '50 audits' },
  collector: { label: 'Collector', blurb: '3 items bought' },
  serious_collector: { label: 'Serious Collector', blurb: '10 items bought' },
  challenger: { label: 'Challenger', blurb: '4 weekly challenges won' },
};
export const BADGE_LADDERS = [
  { group: 'seller', rungs: [{ key: 'trusted_seller', sales: 3, ratings: 3, rating: 4.5 }, { key: 'top_seller', sales: 10, ratings: 5, rating: 4.7 }] },
  { group: 'auditor', rungs: [{ key: 'active_auditor', audits: 10 }, { key: 'senior_auditor', audits: 50 }] },
  { group: 'collector', rungs: [{ key: 'collector', purchases: 3 }, { key: 'serious_collector', purchases: 10 }] },
  { group: 'challenger', rungs: [{ key: 'challenger', weeks: 4 }] },
];
const meets = (rung, s) => (rung.sales == null || s.completed_sales >= rung.sales) && (rung.ratings == null || s.rating_count >= rung.ratings) && (rung.rating == null || s.rating_avg >= rung.rating)
  && (rung.audits == null || s.audits >= rung.audits) && (rung.purchases == null || s.purchases >= rung.purchases) && (rung.weeks == null || s.challenge_weeks >= rung.weeks);
// Same rule as member_badges in the database: the highest rung met in each ladder.
export function earnedBadgeKeys(stats) {
  const s = { completed_sales: 0, rating_avg: 0, rating_count: 0, audits: 0, purchases: 0, challenge_weeks: 0, ...stats };
  return BADGE_LADDERS.flatMap(ladder => { const met = ladder.rungs.filter(r => meets(r, s)); return met.length ? [met[met.length - 1].key] : []; });
}
function badgeNeed(rung, s) {
  const parts = [];
  if (rung.sales != null && s.completed_sales < rung.sales) parts.push(plural(rung.sales - s.completed_sales, 'more sale', 'more sales'));
  if (rung.ratings != null && s.rating_count < rung.ratings) parts.push(plural(rung.ratings - s.rating_count, 'more rating', 'more ratings'));
  else if (rung.rating != null && s.rating_avg < rung.rating) parts.push(`an average rating of ${rung.rating}`);
  if (rung.audits != null && s.audits < rung.audits) parts.push(plural(rung.audits - s.audits, 'more audit', 'more audits'));
  if (rung.purchases != null && s.purchases < rung.purchases) parts.push(plural(rung.purchases - s.purchases, 'more purchase', 'more purchases'));
  if (rung.weeks != null && s.challenge_weeks < rung.weeks) parts.push(plural(rung.weeks - s.challenge_weeks, 'more week', 'more weeks'));
  return parts.join(' and ');
}
export function badgeSummary(badges) {
  if (!badges) return null;
  const s = { completed_sales: 0, rating_avg: 0, rating_count: 0, audits: 0, purchases: 0, challenge_weeks: 0, ...badges.stats };
  const earned = (badges.earned || []).filter(key => BADGES[key]).map(key => ({ key, ...BADGES[key] }));
  const next = BADGE_LADDERS.flatMap(ladder => {
    const rung = ladder.rungs.find(r => !(badges.earned || []).includes(r.key) && !meets(r, s));
    return rung ? [{ key: rung.key, label: BADGES[rung.key].label, need: badgeNeed(rung, s) }] : [];
  });
  return { earned, next };
}

// --- The weekly challenge: a fixed prize for a fixed task, nothing random. -----------------------------------------------------------------------------------------------
export function challengeSummary(c) {
  if (!c) return null;
  const done = !!c.done, audits = Math.min(c.audits || 0, c.goal);
  return {
    title: `Audit ${plural(c.goal, 'item', 'items')} this week`, reward: `+${c.xp} XP`, done, audits, goal: c.goal, percent: Math.round((audits / c.goal) * 100),
    ends: `Ends in ${plural(c.days_left, 'day', 'days')}`,
    text: done ? `Done for this week. You earned ${c.xp} XP. A new challenge starts on Monday.`
      : audits >= c.goal ? 'Complete. Your XP is added when the tab refreshes.'
      : `${audits} of ${c.goal} audits done. Audit ${c.goal - audits} more to earn ${c.xp} XP.`,
  };
}

// --- The badge shelf on the Rewards tab: every badge, earned ones in colour, the rest locked with what is still needed.
// A higher rung counts the lower rung of the same ladder as earned (a Top Seller has also been a Trusted Seller).
export const BADGE_IMAGE = key => `/brand/badges/${key.replace(/_/g, '-')}-v1`;
export function badgeShelf(badges) {
  const summary = badgeSummary(badges);
  if (!summary) return null;
  const earned = new Set(summary.earned.map(b => b.key));
  const needs = Object.fromEntries(summary.next.map(n => [n.key, n.need]));
  const items = BADGE_LADDERS.flatMap(ladder => {
    const top = ladder.rungs.map(r => r.key).filter(key => earned.has(key)).length
      ? Math.max(...ladder.rungs.map((r, i) => (earned.has(r.key) ? i : -1))) : -1;
    return ladder.rungs.map((r, i) => ({ key: r.key, ...BADGES[r.key], earned: i <= top, need: i <= top ? '' : needs[r.key] || `Earn ${BADGES[ladder.rungs[i - 1]?.key]?.label || 'the badge before'} first` }));
  });
  return { items, earnedCount: items.filter(b => b.earned).length, total: items.length };
}
