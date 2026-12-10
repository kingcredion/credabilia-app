import React, { useState } from 'react';
import { Layers } from 'lucide-react';
import { ItemArt, money } from './ItemArt.jsx';

// Account > Orders: everything about orders in one place. Selling: sales to ship (label first), then shipped and paid. Buying: what you bought, with tracking,
// accept, refund and rating on each order's page. The cards themselves are the same ones the app has always used; this page only gathers them.
export function OrdersPage({ sales = [], purchases = [], renderSale, needsAction, onOpenPurchase, onSeen, startTab = 'selling', sellGlow = '', buyGlow = '' }) {
  const [tab, setTab] = useState(startTab);
  const toShip = sales.filter(sale => !sale.shipped_at && sale.escrow_status === 'held' && sale.fulfillment_method !== 'pickup').length;
  const bought = purchases.filter(purchase => purchase.escrow_status !== 'refunded');
  const choose = next => { setTab(next); onSeen?.(next); };
  return <div className="orders-page">
    <div className="categories" role="group" aria-label="Orders">
      <button type="button" aria-pressed={tab === 'selling'} className={`${tab === 'selling' ? 'active' : ''}${tab !== 'selling' ? sellGlow : ''}`} onClick={() => choose('selling')}>Selling{sales.length ? ` (${sales.length})` : ''}</button>
      <button type="button" aria-pressed={tab === 'buying'} className={`${tab === 'buying' ? 'active' : ''}${tab !== 'buying' ? buyGlow : ''}`} onClick={() => choose('buying')}>Buying{bought.length ? ` (${bought.length})` : ''}</button>
    </div>
    {tab === 'selling' && (!sales.length
      ? <div className="empty-state"><Layers size={34}/><h3>Nothing sold yet.</h3><p>When something sells, it shows up here, ready to ship.</p></div>
      : <>
        {toShip > 0 && <p className="field-note orders-to-ship" role="status"><strong>{toShip} {toShip === 1 ? 'sale needs' : 'sales need'} a shipping label.</strong> Open it below and tap to buy the label.</p>}
        <div className="items-grid">{sales.map(renderSale)}</div>
      </>)}
    {tab === 'buying' && (!bought.length
      ? <div className="empty-state"><Layers size={34}/><h3>Nothing purchased yet.</h3><p>Items you buy show up here, with tracking and everything you need after the sale.</p></div>
      : <div className="items-grid">{bought.map(item => {
        const action = needsAction?.(item.id);
        return <button type="button" key={item.purchase_id || item.id} className={`item-card${action ? ' needs-action attention-glow' : ''}`} onClick={() => onOpenPurchase(item)} aria-label={`View ${item.title}`}>
          {action && <span className="action-badge">Action needed: open your order</span>}
          <div className="marketplace-photo marketplace-photo-trim"><ItemArt kind={item.artwork} category={item.category} photo={item.media?.find(asset => asset.kind === 'item')?.url} thumbId={item.id}/></div>
          <div className="item-card-content"><div className="card-meta"><span>{item.category}</span></div><h3>{item.title}</h3><div className="card-bottom"><strong>{money(item.price_cents)}</strong></div></div>
        </button>;
      })}</div>)}
  </div>;
}
