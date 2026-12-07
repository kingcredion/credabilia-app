import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coins, rewardRows, earnedNotice, ticketSummary, inviteShare, gettingStarted, salesTrack, poolSummary, countUpValue, BURST_COINS, badgeSummary, challengeSummary, earnedBadgeKeys, badgeShelf, BADGE_IMAGE} from '../src/rewards.js';
import {createDemoService, DEMO_ACCOUNTS} from '../src/demo.js';

const facts = (over = {}) => ({
  balance_cents: 0, month_earned_cents: 0, month_cap_cents: 2000,
  payout: {ready: false, amount_cents: 100},
  first_listing: {state: 'none', days_left: null, amount_cents: 200},
  sales: {completed: 0, milestones: [{n: 1, amount_cents: 200}, {n: 5, amount_cents: 500}, {n: 25, amount_cents: 1000}]},
  granted: [], history: [], ...over,
});
const row = (rows, key) => rows.find(r => r.key === key);

test('coins are written as whole or half-dollar amounts with the right singular and plural', () => {
  assert.equal(coins(100), '1 coin');
  assert.equal(coins(200), '2 coins');
  assert.equal(coins(250), '2.5 coins');
  assert.equal(coins(0), '0 coins');
  assert.equal(coins(undefined), '0 coins');
});

test('a brand-new member sees every way to earn with its amount and the right button', () => {
  const rows = rewardRows(facts());
  assert.deepEqual(rows.map(r => r.key), ['payout', 'first_listing', 'sales', 'friends', 'audit']);
  assert.equal(row(rows, 'payout').reward, '+1 coin');
  assert.equal(row(rows, 'payout').status, 'todo');
  assert.equal(row(rows, 'payout').action, 'payout');
  assert.equal(row(rows, 'first_listing').reward, '+2 coins');
  assert.equal(row(rows, 'first_listing').action, 'create');
  assert.match(row(rows, 'first_listing').text, /Finish payout setup first/);
  assert.equal(row(rows, 'sales').reward, '+2 coins at 1st · +5 coins at 5th · +10 coins at 25th');
  assert.equal(row(rows, 'audit').action, 'audit');
  assert.equal(rewardRows(null).length, 0);
});

test('payout and first-listing rows follow the member through setup, waiting and paid', () => {
  let rows = rewardRows(facts({payout: {ready: true, amount_cents: 100}}));
  assert.equal(row(rows, 'payout').status, 'done');
  assert.equal(row(rows, 'payout').action, null);

  rows = rewardRows(facts({payout: {ready: true, amount_cents: 100}, first_listing: {state: 'waiting', days_left: 1, amount_cents: 200}}));
  assert.equal(row(rows, 'first_listing').status, 'waiting');
  assert.match(row(rows, 'first_listing').text, /1 day to go/);
  assert.equal(row(rows, 'first_listing').action, null);

  rows = rewardRows(facts({first_listing: {state: 'waiting', days_left: 4, amount_cents: 200}}));
  assert.match(row(rows, 'first_listing').text, /4 days to go\)\. Finish payout setup too/);

  for (const state of ['earned', 'paid']) {
    rows = rewardRows(facts({first_listing: {state, days_left: null, amount_cents: 200}}));
    assert.equal(row(rows, 'first_listing').status, 'done');
    assert.equal(row(rows, 'first_listing').action, null);
  }
});

test('the sales row ticks milestones off and names the next one', () => {
  let rows = rewardRows(facts({sales: {completed: 5, milestones: facts().sales.milestones}}));
  const sales = row(rows, 'sales');
  assert.deepEqual(sales.steps.map(s => s.done), [true, true, false]);
  assert.equal(sales.status, 'waiting');
  assert.match(sales.text, /Completed sales so far: 5/);
  assert.doesNotMatch(sales.text, /Next:/);

  rows = rewardRows(facts({sales: {completed: 30, milestones: facts().sales.milestones}}));
  assert.equal(row(rows, 'sales').status, 'done');
  assert.doesNotMatch(row(rows, 'sales').text, /Next:/);
});

test('friends row only talks about giveaway tickets while a giveaway is running', () => {
  const referral = {signed_up: 6, verified: 4};
  const withGiveaway = row(rewardRows(facts(), {giveaway: {id: 'g'}, referral}), 'friends');
  assert.equal(withGiveaway.reward, '+2 coins each · +1 giveaway ticket');
  assert.match(withGiveaway.text, /Joined: 6, finished setup: 4/);
  const without = row(rewardRows(facts(), {giveaway: null, referral}), 'friends');
  assert.equal(without.reward, '+2 coins each');
  assert.doesNotMatch(without.text, /ticket/);
});

test('the notice after a payout says what was earned, and the ticket card follows the giveaway', () => {
  assert.equal(earnedNotice([]), '');
  assert.equal(earnedNotice(null), '');
  assert.equal(earnedNotice([{amount_cents: 100, reason: 'Reward — finished payout setup'}, {amount_cents: 200, reason: 'Reward — first listing'}]), 'You earned 3 coins: finished payout setup, first listing.');
  assert.equal(ticketSummary(null), null);
  assert.equal(ticketSummary({entered: false}).value, '—');
  assert.equal(ticketSummary({entered: true, tickets: 4, listings: 2, referrals: 1}).value, '4');
  assert.match(ticketSummary({entered: true, tickets: 4, listings: 2, referrals: 1}).sub, /2 for listings live 7 days · 1 for friends/);
});

test('the practice preview answers the rewards calls with the same shape and never pays', async () => {
  const values = new Map();
  const service = createDemoService({getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)});
  await service.signIn(DEMO_ACCOUNTS[0].id);
  assert.deepEqual(await service.claimRewards(), []);
  const data = await service.myRewards();
  assert.equal(data.month_cap_cents, 2000);
  assert.equal(data.payout.amount_cents, 100);
  assert.deepEqual(data.sales.milestones.map(m => m.n), [1, 5, 25]);
  assert.ok(rewardRows(data).length === 5);
});

test('the invite link uses the member\'s store name or code, and the message follows the giveaway', () => {
  assert.equal(inviteShare(null, null), null);
  assert.equal(inviteShare({code: null, slug: null}, null), null);
  const plain = inviteShare({code: 'abc12345', slug: null}, null);
  assert.equal(plain.url, 'https://credabilia.com/?ref=abc12345');
  assert.match(plain.text, /Join with my link/);
  assert.doesNotMatch(plain.text, /giveaway/i);
  const named = inviteShare({code: 'abc12345', slug: 'sam-sells'}, {id: 'g', title: 'Signed 1968 Heritage baseball'});
  assert.equal(named.url, 'https://credabilia.com/sam-sells');
  assert.match(named.text, /free to enter/);
  assert.equal(named.title, 'A free giveaway on Credabilia');
});

test('getting started is a real checklist: the account step is already done, and each step ticks when it is true', () => {
  assert.equal(gettingStarted(null), null);
  let g = gettingStarted(facts());
  assert.deepEqual(g.steps.map(s => s.done), [true, false, false, false]);
  assert.equal(g.done, 1); assert.equal(g.total, 4); assert.equal(g.percent, 25);
  assert.equal(g.next.key, 'payout'); assert.equal(g.complete, false);

  g = gettingStarted(facts({payout: {ready: true, amount_cents: 100}, first_listing: {state: 'waiting', days_left: 3, amount_cents: 200}}));
  assert.deepEqual(g.steps.map(s => s.done), [true, true, true, false]); // a listing that is live and waiting counts as published
  assert.equal(g.next.key, 'sale'); assert.equal(g.percent, 75);

  g = gettingStarted(facts({payout: {ready: true, amount_cents: 100}, first_listing: {state: 'paid', days_left: null, amount_cents: 200}, sales: {completed: 1, milestones: facts().sales.milestones}}));
  assert.equal(g.complete, true); assert.equal(g.next, null); assert.equal(g.percent, 100);
});

test('the sales track fills between stops and names how many sales are left', () => {
  const m = facts().sales.milestones;
  assert.equal(salesTrack(null), null);
  assert.equal(salesTrack({completed: 0, milestones: []}), null);
  assert.equal(salesTrack({completed: 0, milestones: m}).fillPct, 0);
  assert.equal(salesTrack({completed: 1, milestones: m}).fillPct, 33.3);
  const three = salesTrack({completed: 3, milestones: m});
  assert.equal(three.fillPct, 50); // halfway between the 1st (33.3) and 5th (66.7) stops
  assert.equal(three.toGo, 2); assert.equal(three.nextLabel, '5th'); assert.equal(three.nextAmount, '5 coins');
  assert.deepEqual(three.nodes.map(n => [n.label, n.done, n.next]), [['1st', true, false], ['5th', false, true], ['25th', false, false]]);
  assert.deepEqual(three.nodes.map(n => n.left), [33.3, 66.7, 100]);
  assert.equal(three.nodes[1].amount, '5 coins');
  const done = salesTrack({completed: 40, milestones: m});
  assert.equal(done.complete, true); assert.equal(done.fillPct, 100); assert.equal(done.toGo, 0);
});

test('the live pool text is honest about who is in the top, what is left and that ranks move', () => {
  assert.equal(poolSummary(null), null);
  const base = {pool_cents: 1240, winners: 2, auditors: 14, share_cents: 620, ends_at: '2027-01-01T00:00:00Z', days_left: 1, my_audits: 0, in_top: false, audits_to_top: 7};
  let s = poolSummary(base);
  assert.equal(s.amount, '12.4 coins'); assert.equal(s.ends, 'Ends in 1 day');
  assert.match(s.detail, /2 auditors, about 6.2 coins each/);
  assert.match(s.standing, /About 7 audits puts you in the top 10%/);
  assert.match(s.fine, /Ranks change as others audit/);
  s = poolSummary({...base, my_audits: 3, audits_to_top: 1});
  assert.match(s.standing, /You have 3 audits this month\. About 1 audit more to reach the top 10%/);
  s = poolSummary({...base, my_audits: 9, in_top: true, audits_to_top: 0, days_left: 12});
  assert.match(s.standing, /You are in the top 10% with 9 audits/); assert.equal(s.ends, 'Ends in 12 days');
  s = poolSummary({pool_cents: 0, winners: 0, auditors: 0, share_cents: 0, days_left: 5, my_audits: 0, in_top: false, audits_to_top: 1});
  assert.match(s.detail, /Nobody has audited yet/); assert.match(s.standing, /Be the first/);
});

test('the count-up starts at the old balance, ends at the new one and never overshoots', () => {
  assert.equal(countUpValue(100, 300, 0), 100);
  assert.equal(countUpValue(100, 300, 1), 300);
  assert.equal(countUpValue(100, 300, 2), 300);
  assert.equal(countUpValue(100, 300, -1), 100);
  const mid = countUpValue(100, 300, 0.5);
  assert.ok(mid > 200 && mid < 300, 'eases out, so it is past halfway at half the time');
  assert.equal(BURST_COINS.length, 14);
  assert.ok(BURST_COINS.every(c => c.x >= 5 && c.x <= 95 && c.dy > 0 && c.size >= 18));
});

test('the friends row names the two-sided reward and the minimum order, and a referred member sees a welcome gift row', () => {
  const referral = {amount_cents: 200, min_order_cents: 3000, referred: false, welcome_state: 'none', friends_paid: 1, friends_waiting: 2};
  const rows = rewardRows(facts({referral}), {giveaway: null, referral: {signed_up: 3, verified: 1}});
  const friends = row(rows, 'friends');
  assert.equal(friends.reward, '+2 coins each');
  assert.match(friends.text, /first order of \$30 or more, you both get 2 coins/);
  assert.match(friends.text, /First orders paid: 1, still to order: 2\./);
  assert.equal(row(rows, 'welcome'), undefined);
  const withGiveaway = row(rewardRows(facts({referral}), {giveaway: {}, referral: {signed_up: 3, verified: 1}}), 'friends');
  assert.equal(withGiveaway.reward, '+2 coins each · +1 giveaway ticket');
  assert.match(withGiveaway.text, /finished setup: 1/);

  const waiting = row(rewardRows(facts({referral: {...referral, referred: true, welcome_state: 'waiting'}})), 'welcome');
  assert.equal(waiting.status, 'waiting');
  assert.match(waiting.text, /Finish a first order of \$30 or more and get 2 coins\./);
  assert.equal(row(rewardRows(facts({referral: {...referral, referred: true, welcome_state: 'paid'}})), 'welcome').status, 'done');
});

test('badges: only the top rung of each ladder is earned, and the next rung says exactly what is missing', () => {
  const stats = {completed_sales: 4, rating_avg: 4.8, rating_count: 3, audits: 12, purchases: 1, challenge_weeks: 0};
  assert.deepEqual(earnedBadgeKeys(stats), ['trusted_seller', 'active_auditor']);
  assert.deepEqual(earnedBadgeKeys({}), []);
  assert.deepEqual(earnedBadgeKeys({...stats, completed_sales: 12, rating_count: 6}), ['top_seller', 'active_auditor']);
  assert.deepEqual(earnedBadgeKeys({...stats, rating_avg: 4.4}), ['active_auditor'], 'a low average blocks the seller badge');
  const summary = badgeSummary({earned: ['trusted_seller', 'active_auditor'], stats});
  assert.deepEqual(summary.earned.map(b => b.label), ['Trusted Seller', 'Active Auditor']);
  assert.deepEqual(summary.next.map(n => [n.key, n.need]), [
    ['top_seller', '6 more sales and 2 more ratings'], ['senior_auditor', '38 more audits'], ['collector', '2 more purchases'], ['challenger', '4 more weeks'],
  ]);
  assert.equal(badgeSummary(null), null);
  assert.deepEqual(badgeSummary({earned: ['made_up_badge'], stats}).earned, [], 'a badge the page does not know is ignored');
});

test('the weekly challenge says how far along the member is, never more than the goal, and when it ends', () => {
  const week = {goal: 5, xp: 10, audits: 2, done: false, days_left: 3};
  const c = challengeSummary(week);
  assert.deepEqual([c.title, c.reward, c.percent, c.ends], ['Audit 5 items this week', '+10 XP', 40, 'Ends in 3 days']);
  assert.match(c.text, /2 of 5 audits done. Audit 3 more to earn 10 XP./);
  assert.equal(challengeSummary({...week, audits: 9}).percent, 100);
  assert.match(challengeSummary({...week, audits: 5, done: true}).text, /Done for this week. You earned 10 XP/);
  assert.equal(challengeSummary({...week, days_left: 1}).ends, 'Ends in 1 day');
  assert.equal(challengeSummary(null), null);
});

test('the demo service has the new reward facts and a weekly challenge claim that pays nothing', async () => {
  const values = new Map();
  const service = createDemoService({getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)});
  await service.signIn(DEMO_ACCOUNTS[0].id);
  assert.deepEqual(await service.claimWeeklyChallenge(), {xp_earned: 0});
  const data = await service.myRewards();
  assert.deepEqual([data.challenge.goal, data.challenge.xp, data.challenge.done], [5, 10, false]);
  assert.deepEqual(data.badges.earned, []);
  assert.equal(data.referral.amount_cents, 200);
  assert.equal(challengeSummary(data.challenge).percent, 0);
  assert.equal(badgeSummary(data.badges).next.length, 4);
  assert.equal(rewardRows(data).length, 5, 'no welcome row for someone who was not invited');
});

test('the badge shelf shows all 7, counts a lower rung as earned under a higher one, and locks the rest with what is needed', () => {
  const stats = {completed_sales: 12, rating_avg: 4.9, rating_count: 6, audits: 3, purchases: 0, challenge_weeks: 0};
  const shelf = badgeShelf({earned: ['top_seller'], stats});
  assert.equal(shelf.total, 7);
  assert.equal(shelf.earnedCount, 2);
  const by = Object.fromEntries(shelf.items.map(b => [b.key, b]));
  assert.equal(by.trusted_seller.earned, true, 'a Top Seller has also been a Trusted Seller');
  assert.equal(by.top_seller.earned, true);
  assert.equal(by.active_auditor.need, '7 more audits');
  assert.equal(by.senior_auditor.need, 'Earn Active Auditor first');
  assert.equal(by.challenger.need, '4 more weeks');
  assert.equal(badgeShelf(null), null);
  assert.equal(BADGE_IMAGE('serious_collector'), '/brand/badges/serious-collector-v1');
});
