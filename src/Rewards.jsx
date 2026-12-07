import React, { useEffect, useRef, useState } from 'react';
import { Check, Clock, Coins, Copy, Gift, Share2, Sparkles, Ticket, Trophy } from 'lucide-react';
import { BURST_COINS, badgeSummary, challengeSummary, coins, countUpValue, earnedNotice, gettingStarted, inviteShare, poolSummary, rewardRows, salesTrack, ticketSummary } from './rewards.js';
import { BadgeChips } from './Badges.jsx';
import { shareInvite } from './shareInvite.js';
import { isNativeApp } from './nativeAuth.js';
import { Sparks } from './Giveaway.jsx';
import './rewards.css';

const prefersReducedMotion = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// The balance, counting up from `from` to `cents` when something has just been paid. Without `from`, or with reduced motion, it just shows the number.
function CoinsCounter({ cents, from }) {
  const [shown, setShown] = useState(cents);
  const frame = useRef(0);
  useEffect(() => {
    if (from == null || from === cents || prefersReducedMotion()) { setShown(cents); return undefined; }
    const started = performance.now(), duration = 1100;
    const tick = now => {
      const t = (now - started) / duration;
      setShown(countUpValue(from, cents, t));
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
  }, [cents, from]);
  return <>{coins(shown)}</>;
}

// A handful of coins flying up over the stat cards the moment a reward is paid. Decoration only: hidden from screen readers and from anyone who prefers reduced motion.
function CoinBurst() {
  return <span className="rewards-burst" aria-hidden="true">{BURST_COINS.map((c, i) =>
    <i key={i} style={{ left: `${c.x}%`, width: c.size, height: c.size, animationDelay: `${c.delay}s`, '--dx': `${c.dx}px`, '--dy': `-${c.dy}px`, '--rot': `${c.rot}deg` }}/>)}</span>;
}

// The member's own invite link with Copy and Share. The link is the one the giveaway already uses (a store name or a short code), so a friend who joins through it is counted the same way.
function InviteLink({ invite }) {
  const [note, setNote] = useState('');
  if (!invite) return <p className="field-note">Your invite link is loading…</p>;
  async function copy() { try { await navigator.clipboard.writeText(invite.url); setNote('Link copied.'); } catch { setNote('Copy the link above by hand.'); } }
  async function share() {
    const result = await shareInvite(invite, { native: isNativeApp() });
    setNote(result === 'copied' ? 'Link copied. Paste it into a message to a friend.' : result === 'shared' ? 'Thanks for sharing!' : result === 'failed' ? 'Sharing did not open here. Copy the link above.' : '');
  }
  return <div className="rewards-invite">
    <code>{invite.url}</code>
    <div className="rewards-invite-actions">
      <button type="button" className="primary" onClick={share}><Share2 size={15}/> Share</button>
      <button type="button" className="text-button" onClick={copy}><Copy size={14}/> Copy link</button>
    </div>
    {note && <p className="field-note" role="status">{note}</p>}
  </div>;
}

// A real checklist with a bar. "Create your account" is already ticked because it is true, so the bar never starts at zero for a signed-in member.
function GettingStarted({ progress, onAction }) {
  if (!progress || progress.complete) return null;
  const nextKey = progress.next?.key;
  return <section className="rewards-start" aria-labelledby="rewards-start-title">
    <div className="rewards-start-head"><h2 id="rewards-start-title"><Trophy size={18}/> Getting started</h2><span>{progress.done} of {progress.total} done</span></div>
    <div className="rewards-bar" role="progressbar" aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done} aria-label={`${progress.done} of ${progress.total} steps done`}><span style={{ width: `${progress.percent}%` }}/></div>
    <ol className="rewards-start-steps">{progress.steps.map(step => <li key={step.key} className={step.done ? 'done' : step.key === nextKey ? 'next' : ''}>
      <span className="rewards-start-dot" aria-hidden="true">{step.done && <Check size={11}/>}</span>{step.label}
    </li>)}</ol>
    {progress.next && onAction[progress.next.key] && <button type="button" className="primary" onClick={onAction[progress.next.key]}>{progress.next.label}</button>}
  </section>;
}

// The path from first sale to 25th: stops with their coin rewards, filled as far as the member has got.
function SalesTrack({ track }) {
  if (!track) return null;
  return <div className="rewards-track" role="group" aria-label="Sale milestones">
    <div className="rewards-track-line" aria-hidden="true"><span style={{ width: `${track.fillPct}%` }}/></div>
    {track.nodes.map(node => <div key={node.n} className={`rewards-stop${node.done ? ' done' : ''}${node.next ? ' next' : ''}`} style={{ left: `${node.left}%` }}>
      <span className="rewards-stop-dot">{node.done ? <Check size={13} aria-label="reached"/> : node.n}</span>
      <span className="rewards-stop-label">{node.label} sale</span><span className="rewards-stop-amount">{node.amount}</span>
    </div>)}
    <p className="rewards-track-note">{track.complete ? 'You have reached every milestone.' : `${track.toGo} ${track.toGo === 1 ? 'sale' : 'sales'} to go. Your ${track.nextLabel} sale pays ${track.nextAmount}.`}</p>
  </div>;
}

// This week's challenge: a fixed task and a fixed prize (XP), with a bar that fills as audits are done. Nothing random.
function ChallengeCard({ challenge, onAudit }) {
  const c = challengeSummary(challenge);
  if (!c) return null;
  return <section className={`rewards-start rewards-challenge${c.done ? ' done' : ''}`} aria-labelledby="rewards-challenge-title">
    <div className="rewards-start-head"><h2 id="rewards-challenge-title"><Trophy size={18}/> This week's challenge</h2><span>{c.ends}</span></div>
    <p className="rewards-challenge-task"><strong>{c.title}</strong> <span className="rewards-amount">{c.reward}</span></p>
    <div className="rewards-bar" role="progressbar" aria-valuemin={0} aria-valuemax={c.goal} aria-valuenow={c.audits} aria-label={`${c.audits} of ${c.goal} audits done`}><span style={{ width: `${c.percent}%` }}/></div>
    <p className="field-note">{c.text}</p>
    {!c.done && c.audits < c.goal && <button type="button" className="primary" onClick={onAudit}>Start auditing</button>}
  </section>;
}

// The badges the member has earned, and the nearest rung of each ladder they have not reached yet.
function BadgesCard({ badges }) {
  const summary = badgeSummary(badges);
  if (!summary) return null;
  return <section className="rewards-badges" aria-labelledby="rewards-badges-title">
    <h2 id="rewards-badges-title"><Trophy size={18}/> Your badges</h2>
    {summary.earned.length ? <BadgeChips keys={summary.earned.map(b => b.key)}/> : <p className="field-note">No badges yet. Your first one is closer than you think.</p>}
    {summary.next.length > 0 && <ul className="rewards-badges-next">{summary.next.map(n => <li key={n.key}><strong>{n.label}</strong> <span>{n.need}</span></li>)}</ul>}
    <p className="field-note">Badges show on your public page. They are earned from real sales, ratings, audits and purchases.</p>
  </section>;
}

// What is in this month's auditor pool and where the member stands. Every number is read from the database; nothing here is a teaser.
function PoolCard({ pool }) {
  const summary = poolSummary(pool);
  if (!summary) return null;
  return <div className="rewards-pool">
    <Sparks count={8}/>
    <div className="rewards-pool-top"><span className="rewards-pool-label">THIS MONTH'S POOL</span><span className="rewards-pool-ends"><Clock size={12}/> {summary.ends}</span></div>
    <strong className="rewards-pool-amount">{summary.amount}</strong>
    <p>{summary.detail}</p>
    <p className="rewards-pool-standing">{summary.standing}</p>
    <p className="field-note">{summary.fine}</p>
  </div>;
}

// The top of the Rewards tab: balance, XP and giveaway tickets, then every way to earn. The audit queue sits below it (App.jsx).
// Opening the tab pays anything earned and not yet paid (claim_rewards), celebrates it, then shows the result.
export function RewardsHome({ service, session, profile, onNeedLogin, onConnectPayouts, onCreate, onJumpToAudit, onNotice }) {
  const userId = session?.user?.id;
  const payoutsReady = !!profile?.stripe_charges_enabled;
  const [data, setData] = useState(null), [giveaway, setGiveaway] = useState(null), [referral, setReferral] = useState(null), [pool, setPool] = useState(null), [error, setError] = useState('');
  const [celebrate, setCelebrate] = useState(null); // { total, from } while the burst and count-up play

  useEffect(() => {
    if (!userId) { setData(null); setGiveaway(null); setReferral(null); setPool(null); return undefined; }
    let alive = true, timer;
    setError('');
    (async () => {
      try {
        const paid = await service.claimRewards();
        const challengeWin = await service.claimWeeklyChallenge?.().catch(() => null);
        if (!alive) return;
        const message = [earnedNotice(paid), challengeWin?.xp_earned > 0 ? `Weekly challenge done: +${challengeWin.xp_earned} XP.` : ''].filter(Boolean).join(' ');
        if (message) onNotice?.(message);
        const next = await service.myRewards();
        if (!alive) return;
        setData(next);
        if (paid.length) {
          const total = paid.reduce((sum, p) => sum + (Number(p.amount_cents) || 0), 0);
          setCelebrate({ total, from: Math.max(0, next.balance_cents - total) });
          timer = setTimeout(() => { if (alive) setCelebrate(null); }, 2800);
        }
      } catch { if (alive) setError('Your rewards could not be loaded right now. Try again in a moment.'); }
    })();
    service.currentGiveaway().then(g => { if (alive) setGiveaway(g); }).catch(() => {});
    service.myReferralInfo().then(r => { if (alive) setReferral(r); }).catch(() => {});
    service.rewardPoolStatus?.().then(p => { if (alive) setPool(p); }).catch(() => {});
    return () => { alive = false; clearTimeout(timer); };
  }, [service, userId, payoutsReady]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = action => { if (action === 'payout') onConnectPayouts?.(); else if (action === 'create') onCreate?.(); else if (action === 'audit') onJumpToAudit?.(); };

  if (!session) {
    return <section className="rewards" aria-labelledby="rewards-title">
      <h2 id="rewards-title"><Gift size={20}/> Ways to earn</h2>
      <p className="rewards-lead">Finish payout setup, list and sell, invite friends and audit items to earn Credion Coins, giveaway tickets and XP.</p>
      <button type="button" className="primary" onClick={onNeedLogin}>Sign in to start earning</button>
    </section>;
  }

  const rows = rewardRows(data, { giveaway, referral });
  const tickets = ticketSummary(giveaway?.me);
  const start = gettingStarted(data);
  return <section className="rewards" aria-labelledby="rewards-title">
    <div className={`rewards-stats${celebrate ? ' celebrating' : ''}`}>
      <div className="rewards-stat coins-card"><span><Coins size={14}/> CREDION COINS</span><strong>{data ? <CoinsCounter cents={data.balance_cents} from={celebrate?.from}/> : '—'}</strong><small>1 coin = $1 off at checkout, up to half an item's price.</small></div>
      <div className="rewards-stat"><span><Sparkles size={14}/> PARTICIPATION XP</span><strong>{profile?.xp ?? '—'}</strong><small>Earned by auditing. Ranks you for the monthly coin pool.</small></div>
      {tickets && <div className="rewards-stat"><span><Ticket size={14}/> GIVEAWAY TICKETS</span><strong>{tickets.value}</strong><small>{tickets.sub}</small></div>}
      {celebrate && <CoinBurst/>}
    </div>

    <GettingStarted progress={start} onAction={{ payout: () => act('payout'), listing: () => act('create') }}/>

    {data && <ChallengeCard challenge={data.challenge} onAudit={() => act('audit')}/>}

    <h2 id="rewards-title"><Gift size={20}/> Ways to earn</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {!data && !error && <p className="field-note" role="status">Loading your rewards…</p>}
    {data && <ul className="rewards-list">
      {rows.map(row => <li key={row.key} className={`rewards-row ${row.status}`}>
        <span className="rewards-mark" aria-hidden="true">{row.status === 'done' ? <Check size={16}/> : row.status === 'waiting' ? <Clock size={16}/> : null}</span>
        <div className="rewards-body">
          <div className="rewards-head"><h3>{row.title}</h3>{row.reward && <span className="rewards-amount">{row.reward}</span>}</div>
          <p>{row.text}</p>
          {row.key === 'sales' && <SalesTrack track={salesTrack(data.sales)}/>}
          {row.invite && <InviteLink invite={inviteShare(referral, giveaway)}/>}
          {row.key === 'audit' && <PoolCard pool={pool}/>}
          {row.action && <button type="button" className={row.status === 'info' ? 'text-button' : 'primary'} onClick={() => act(row.action)}>{row.actionLabel}</button>}
        </div>
      </li>)}
    </ul>}
    {data && <p className="field-note">Rewards this month: {coins(data.month_earned_cents)} of {coins(data.month_cap_cents)}. Audit pool coins don't count toward this limit. Coins can only be used at checkout.</p>}

    {data && <BadgesCard badges={data.badges}/>}

    {data?.history?.length > 0 && <details className="rewards-history">
      <summary>Your coin activity</summary>
      <ul>{data.history.map((h, i) => <li key={i}><span>{h.reason}</span><strong className={h.amount_cents < 0 ? 'spent' : ''}>{h.amount_cents > 0 ? '+' : ''}{coins(h.amount_cents)}</strong><time dateTime={h.created_at}>{new Date(h.created_at).toLocaleDateString()}</time></li>)}</ul>
    </details>}
  </section>;
}
