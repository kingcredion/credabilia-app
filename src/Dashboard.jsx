import React, { useEffect, useState } from 'react';
import { CollectionShelf } from './Collection.jsx';
import { ArrowRight, Bell, ClipboardCheck, Coins, Gift, Package, Pencil, Plus, Repeat, Scale, ShoppingBag, Sparkles, Star, Store, Tag, Ticket, TrendingUp, User } from 'lucide-react';
import { ticketSummary } from './rewards.js';
import { activeListingCount, attentionItems, barHeights, compactMoney, recentSales, saleNeedsAction, salesByDay, saleStatus, sumCents } from './dashboardData.js';

const when = value => { try { return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); } catch { return ''; } };

function Tile({ icon: Icon, label, value, hint }) {
  return <div className="dash-tile"><span className="dash-tile-icon" aria-hidden="true"><Icon size={16}/></span><span className="dash-tile-label">{label}</span><strong className="dash-tile-value">{value}</strong>{hint && <small>{hint}</small>}</div>;
}

// The Account dashboard: what needs attention first, the money as the headline with a 30-day chart, then the numbers grouped by what you are doing (selling, buying, the
// community), your latest sales, and quick actions. Everything comes from data the app already has, so it opens instantly.
export function Dashboard({ service, userId, sales = [], notifications = [], items = [], onOpenNotification, onCreate, onNavigate, profilePath, xp, onOpenRewards }) {
  const [stats, setStats] = useState(undefined), [error, setError] = useState('');
  const [credit, setCredit] = useState(null), [openDisputes, setOpenDisputes] = useState(null), [giveaway, setGiveaway] = useState(null);
  useEffect(() => {
    let alive = true;
    service.myDashboardStats().then(next => { if (alive) setStats(next); }).catch(err => { if (alive) setError(err.message); });
    service.myCreditBalance().then(next => { if (alive) setCredit(next); }).catch(() => {});
    service.currentGiveaway?.().then(next => { if (alive) setGiveaway(next); }).catch(() => {});
    service.operatorOpenDisputeCount?.().then(next => { if (alive) setOpenDisputes(next); }).catch(() => {}); // only ever answers for the operator (the database checks)
    return () => { alive = false; };
  }, []);
  if (error) return <p role="alert" className="error">{error}</p>;
  if (!stats) return <p role="status" className="field-note">Loading your dashboard…</p>;

  const buckets = salesByDay(sales), heights = barHeights(buckets.map(bucket => bucket.cents)), recent30 = sumCents(buckets);
  const attention = attentionItems(notifications), recent = recentSales(sales, 5), active = activeListingCount(items, userId);
  const salesCount30 = buckets.filter(bucket => bucket.cents > 0).length;
  return <div className="dash">
    <section className={`dash-attention${attention.length ? '' : ' is-clear'}`} aria-label="Needs your attention">
      <h3><Bell size={16}/>{attention.length ? 'Needs your attention' : 'You are all caught up'}</h3>
      {attention.length ? <ul>{attention.map(entry => <li key={entry.kind}><button type="button" onClick={() => onOpenNotification?.(entry.notification)}><span>{entry.label}</span><ArrowRight size={15}/></button></li>)}</ul>
        : <p className="field-note">Nothing is waiting on you right now.</p>}
    </section>

    <CollectionShelf service={service} store={{}} isOwn/>

    <section className="dash-hero" aria-label="Revenue">
      <div className="dash-hero-money">
        <span className="dash-hero-label"><TrendingUp size={15}/>Revenue earned</span>
        <strong>{compactMoney(stats.revenue_cents || 0)}</strong>
        <small>{stats.items_sold ? `from ${stats.items_sold} ${stats.items_sold === 1 ? 'sale' : 'sales'}, after fees` : 'No sales yet'}</small>
      </div>
      <div className="dash-chart">
        <div className="dash-chart-head"><span>Sales, last 30 days</span><strong>{compactMoney(recent30)}</strong></div>
        <svg viewBox="0 0 300 84" preserveAspectRatio="none" role="img" aria-label={`Sales over the last 30 days: ${compactMoney(recent30)} on ${salesCount30} ${salesCount30 === 1 ? 'day' : 'days'}`}>
          {heights.map((height, index) => <rect key={buckets[index].day} x={index * 10 + 1} y={84 - height} width="7" height={height} rx="2" className={buckets[index].cents > 0 ? 'on' : 'off'}><title>{`${when(buckets[index].day)}: ${compactMoney(buckets[index].cents)}`}</title></rect>)}
        </svg>
        <div className="dash-chart-axis"><span>{when(buckets[0].day)}</span><span>Today</span></div>
      </div>
    </section>

    <div className="dash-groups">
      <section className="dash-group" aria-label="Selling"><h3>Selling</h3><div className="dash-tiles">
        <Tile icon={Tag} label="Items sold" value={stats.items_sold}/>
        <Tile icon={Store} label="Active listings" value={active}/>
        <Tile icon={Repeat} label="Relisted" value={stats.items_relisted}/>
      </div></section>
      <section className="dash-group" aria-label="Buying"><h3>Buying</h3><div className="dash-tiles">
        <Tile icon={ShoppingBag} label="Items bought" value={stats.items_bought}/>
      </div></section>
      <section className="dash-group" aria-label="Community"><h3>Community</h3><div className="dash-tiles">
        <Tile icon={ClipboardCheck} label="Audits given" value={stats.audits_given}/>
        <Tile icon={Star} label="Audits received" value={stats.audits_received}/>
        {openDisputes !== null && <Tile icon={Scale} label="Open disputes" value={openDisputes}/>}
      </div></section>
    </div>

    <section className="dash-group dash-rewards" aria-label="Rewards"><h3><Gift size={15}/> Rewards</h3><div className="dash-tiles">
      <Tile icon={Coins} label="Credion Coins" value={compactMoney(credit || 0)}/>
      <Tile icon={Sparkles} label="Participation XP" value={xp ?? '—'}/>
      {ticketSummary(giveaway?.me) && <Tile icon={Ticket} label="Giveaway tickets" value={ticketSummary(giveaway.me).value}/>}
    </div>
      <p className="field-note">Coins are checkout credit (1 coin = $1 off), not cash. How to earn more, tickets and the monthly top-10% pool are all in Rewards.</p>
      {onOpenRewards && <button type="button" className="text-button" onClick={onOpenRewards}>Open Rewards <ArrowRight size={14}/></button>}
    </section>

    <section className="dash-recent" aria-label="Recent sales"><h3>Recent sales</h3>
      {recent.length ? <ul>{recent.map(sale => <li key={sale.id}><span className="dash-recent-main"><strong>{sale.title || 'Item'}</strong><small>{when(sale.created_at)}</small></span><span className={`dash-pill${saleNeedsAction(sale) ? ' is-action' : ''}`}>{saleStatus(sale)}</span><span className="dash-recent-price">{compactMoney(Number(sale.price_cents) || 0)}</span></li>)}</ul>
        : <div className="dash-empty"><Package size={22}/><p><strong>No sales yet.</strong> List your first item and it will show up here.</p>{onCreate && <button type="button" className="primary compact" onClick={onCreate}><Plus size={15}/>List an item</button>}</div>}
    </section>

    <section className="dash-actions" aria-label="Quick actions">
      {onCreate && <button type="button" onClick={onCreate}><Plus size={16}/>List an item</button>}
      {profilePath && <a href={profilePath} onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey) { event.preventDefault(); onNavigate?.(profilePath); } }}><User size={16}/>My public profile</a>}
      {onNavigate && <a href="/account/profile" onClick={event => { if (event.button === 0 && !event.metaKey && !event.ctrlKey) { event.preventDefault(); onNavigate('/account/profile'); } }}><Pencil size={16}/>Edit profile</a>}
    </section>
  </div>;
}
