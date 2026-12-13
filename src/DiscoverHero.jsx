import React from 'react';
import { Share2, ShieldCheck, Lock, BadgeDollarSign, Star, ShoppingBag, Gavel, Camera } from 'lucide-react';
import { ItemArt } from './ItemArt.jsx';
import { APP_STORE_URL, playStoreUrl } from './storeLinks.js';
import './discover.css';

// The top of the Discover page: what Credabilia is for in one line, two clear actions, and real items. King Credion is no longer the picture here; he
// appears below as a helper.

const FEATURED = 4;
const photoOf = item => item.media?.find(asset => asset.kind === 'item')?.url;
const dollars = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

// King's Collection items first, then other members' items if there are not enough. Only things a visitor can actually act on: live, with a photo, not
// waiting on the seller's payout setup, not an ended auction, and not the giveaway prize.
export function pickFeatured(items, { locked = () => false, skipId = null, now = Date.now() } = {}) {
  const usable = (items || []).filter(item => item.status === 'active' && !item.sample && item.id !== skipId && !locked(item) && photoOf(item)
    && (item.listing_type !== 'auction' || new Date(item.auction_ends_at).getTime() > now));
  return [...usable.filter(item => item.king_collection), ...usable.filter(item => !item.king_collection)].slice(0, FEATURED);
}

// `landing` is the signed-out website visitor's first look: what you can do here (buy, bid, sell) in the headline, and why it is safe in the line under it.
export function DiscoverHero({ featured, loading, onOpen, onBrowse, onSell, onShare, landing = false }) {
  const allKings = featured.length > 0 && featured.every(item => item.king_collection);
  return <section className="discover-hero">
    <div className="discover-copy">
      <div>
      {landing ? <>
        <h1>Sell, buy and bid on <em>signed memorabilia</em>.</h1>
        <p>See the evidence before you buy: photos, certificate details and community audits on every item. Your payment is held through delivery, not sent straight to the seller.</p>
      </> : <>
        <h1>See the <em>evidence</em> before you buy.</h1>
        <p>Memorabilia with photos, certificate details when provided, and community audits.</p>
      </>}
      <div className="discover-actions">
        <button type="button" className="primary" onClick={onBrowse}>{landing ? 'Shop items' : 'Browse items'}</button>
        <button type="button" className="discover-sell" onClick={onSell}>Sell an item</button>
      </div>
      </div>
      <img className="discover-kingdom-art" src="/brand/the-memorabilia-kingdom-gold-quill-v1-optimized.webp" width="2172" height="724" alt="The Memorabilia Kingdom"/>
    </div>
    {(loading || featured.length > 0) && <div className="discover-featured">
      <h2>{loading && !featured.length ? 'Loading items…' : allKings ? 'From the King’s Collection' : 'On Credabilia now'}</h2>
      <div className="discover-grid">
        {featured.length ? featured.map(item => <a key={item.id} className={item.king_collection ? 'discover-card is-kings' : 'discover-card'} href={`/item/${item.id}`}
          onClick={event => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); onOpen(item.id); }}>
          <span className="discover-photo"><ItemArt kind={item.artwork} category={item.category} photo={photoOf(item)} thumbId={item.id} eager/></span>
          {onShare && <span role="button" tabIndex={0} className="discover-share" aria-label={`Share ${item.title}`} onClick={event => { event.preventDefault(); event.stopPropagation(); onShare(item); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); onShare(item); } }}><Share2 size={16}/></span>}
          <span className="discover-title">{item.title}</span>
          <span className="discover-price">{item.listing_type === 'auction' ? <><small>Auction · from </small>{dollars(item.price_cents)}</> : dollars(item.price_cents)}</span>
        </a>)
          // Boxes the size of the cards while the items load, so the page does not jump.
          : Array.from({ length: FEATURED }, (_, i) => <span key={i} className="discover-card discover-waiting" aria-hidden="true"><span className="discover-photo"/><span className="discover-title"/><span className="discover-price"/></span>)}
      </div>
    </div>}
  </section>;
}

// What a visitor can check on an item, with King Credion as the helper who explains it.
export function DiscoverChecks({ onGuide }) {
  return <section className="discover-checks" aria-label="What you can check on an item">
    <h2>What you can check</h2>
    <ul>
      <li><strong>Evidence</strong><span>Photos, plus certificate and signature details when the seller provides them.</span></li>
      <li><strong>Community</strong><span>What members who audit an item think of it.</span></li>
      <li><strong>Admin review</strong><span>Our team’s checklist of photos and details. Not every item has one, and it is not authentication.</span></li>
    </ul>
    <div className="discover-helper">
      <img src="/brand/king-credion-assistant-v4-192.webp" alt="" width="96" height="96" loading="lazy"/>
      <p><strong>New to collecting?</strong> King Credion can show you how to read the evidence. <button type="button" className="text-button" onClick={onGuide}>Read the guide</button></p>
    </div>
  </section>;
}

// The official store badges in the top bar, for signed-out website visitors on the home page. Both are shown at least 40px tall (the Google image has clear
// space built in, which the styles trim). The referrer lets Play Console tell these installs apart.
export function TopStoreBadges() {
  return <div className="top-badges" aria-label="Get the Credabilia app">
    <a className="badge-apple" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/app-store-badge-en.svg" width="120" height="40" alt="Download on the App Store"/></a>
    <a className="badge-google" href={playStoreUrl('home_header')} target="_blank" rel="noopener noreferrer"><img src="/brand/google-play-official-en.png" width="646" height="250" alt="Get it on Google Play"/></a>
  </div>;
}

// For signed-out website visitors, under the hero: four short reasons to trust a purchase here. Each one is true of every non-giveaway sale (see BuyAssurance,
// the checkout and the fee in faq.js); none promises authenticity.
export function LandingTrust() {
  return <ul className="landing-trust" aria-label="Why buy and sell on Credabilia">
    <li><ShieldCheck size={18} aria-hidden="true"/><span><strong>Payment held</strong> through delivery and a short inspection period</span></li>
    <li><Lock size={18} aria-hidden="true"/><span><strong>Secure checkout</strong> and seller payouts through Stripe</span></li>
    <li><BadgeDollarSign size={18} aria-hidden="true"/><span><strong>Free to join</strong>. Sellers pay a fee only when an item sells</span></li>
    <li><Star size={18} aria-hidden="true"/><span><strong>Seller ratings</strong> and public reviews from real buyers</span></li>
  </ul>;
}

// For signed-out website visitors: the three things you can do here, each with its own button. The auction button counts only auctions open for bids
// right now; with none, it offers to start one instead of leading to an empty list.
export function LandingWays({ liveAuctions = 0, onShop, onBid, onSell }) {
  return <section className="landing-ways" aria-label="Sell, buy or bid">
    <h2>Three ways to collect</h2>
    <div className="landing-ways-grid">
      <article><Camera size={22} aria-hidden="true"/><h3>Sell</h3>
        <p>Snap a few photos and King Credion's AI drafts the listing for you. Listing is free; you pay a fee only when it sells, and you are paid through Stripe.</p>
        <button type="button" className="primary" onClick={onSell}>Sell an item</button></article>
      <article><ShoppingBag size={22} aria-hidden="true"/><h3>Buy</h3>
        <p>Shop fixed-price items and check out in a minute. Every listing shows its photos, certificate details and seller rating, and you can request a refund.</p>
        <button type="button" className="discover-sell" onClick={onShop}>Shop items</button></article>
      <article><Gavel size={22} aria-hidden="true"/><h3>Bid</h3>
        <p>Auctions run 3, 5 or 7 days. Enter the most you would pay and we bid for you, only as high as needed. A bid in the final minutes adds time, so nobody wins by sniping.</p>
        <button type="button" className="discover-sell" onClick={onBid}>{liveAuctions > 0 ? `See ${liveAuctions === 1 ? 'the live auction' : `${liveAuctions} live auctions`}` : 'Sell by auction'}</button></article>
    </div>
  </section>;
}
