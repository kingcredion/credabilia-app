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
  rows.push({
    key: 'friends', title: 'Invite friends', reward: giveaway ? '+1 giveaway ticket each' : '',
    status: 'info',
    text: giveaway
      ? `Share your invite link. Each friend who joins and finishes Stripe setup earns you a giveaway ticket. Friends joined: ${joined}, finished setup: ${verified}.`
      : `Share your invite link. Friends joined: ${joined}, finished setup: ${verified}.`,
    action: null, actionLabel: '', invite: true,
  });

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
