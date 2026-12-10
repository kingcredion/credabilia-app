import { VideoBadge } from './ListingVideo.jsx';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Layers, Pencil, Share2 } from 'lucide-react';
import { Avatar } from './Avatar.jsx';
import { ItemArt, money, RatingStars } from './ItemArt.jsx';
import { ReviewList } from './Reviews.jsx';
import { BadgeChips } from './Badges.jsx';
import { EmptyStoreCarousel } from './Giveaway.jsx';
import { rememberReferral } from './giveaway.js';
import { setPageHead, markNoIndex } from './pageHead.js';
import { FollowButton } from './FollowButton.jsx';
import { DealerBadge } from './Dealer.jsx';
import { CollectionShelf } from './Collection.jsx';

// A member's public page: photo, name, short bio and (for sellers) what they have for sale and what buyers say. Every account has one, at credabilia.com/<link>.
// It lives inside the app (header, menus and Back button around it), and is the same page signed-out visitors and search engines get.
export function Storefront({ slug, service, session, onBack, onEdit, onJoin, onShare, onCopyLink, isAdmin = false, renderVisitorActions, onFollowSeen }) {
  const [store, setStore] = useState(undefined);
  const [error, setError] = useState('');
  const [adminBusy, setAdminBusy] = useState(false), [adminNote, setAdminNote] = useState('');
  const [follow, setFollow] = useState(null);
  useEffect(() => {
    let alive = true;
    setStore(undefined); setError('');
    service.getStorefront(slug).then(result => { if (alive) setStore(result); }).catch(err => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [slug]);
  // Follower counts for everyone; for a signed-in visitor, whether they follow. Visiting a member you follow also clears their "new items" bell alert.
  useEffect(() => {
    let alive = true; setFollow(null);
    if (!store?.id || !service.getFollowInfo) return undefined;
    service.getFollowInfo(store.id).then(info => {
      if (!alive) return;
      setFollow(info);
      if (info?.is_following) service.markFollowAlertsSeen?.(store.id).then(() => onFollowSeen?.(store.id)).catch(() => {});
    }).catch(() => {});
    return () => { alive = false; };
  }, [store?.id, session?.user?.id]);
  // A visitor who arrives through someone's storefront is remembered (first storefront wins, 30 days); if they join, that member is credited with the referral (see giveaway.js).
  useEffect(() => { if (store) rememberReferral({ slug: store.slug || slug }); }, [store]);
  // Share-link previews (crawlers) get real per-page meta from the Vercel routing middleware --
  // this just keeps the browser tab title honest for an actual visitor, who never sees that HTML.
  useEffect(() => {
    if (store === null) return markNoIndex(); // "Store not found" must not look like a real page to search engines
    if (!store) return undefined;
    const about = store.bio ? ` ${store.bio}`.slice(0, 140) : '';
    setPageHead({ title: `${store.display_name} | Credabilia${store.listings?.length || store.sales_count ? ' Storefront' : ''}`, description: `${store.display_name} on Credabilia.${about}${store.listings?.length ? ` Browse ${store.listings.length} ${store.listings.length === 1 ? 'item' : 'items'}${store.sales_count ? ` — ${store.sales_count} sale${store.sales_count === 1 ? '' : 's'}` : ''}.` : ''}`.trim(), pathname: '/' + (store.slug || slug) });
    const undo = !store.listings?.length && !store.bio ? markNoIndex() : null; // a page with nothing on it stays out of search results
    return () => { undo?.(); document.title = 'Credabilia | The Memorabilia Kingdom'; };
  }, [store]);

  async function clearContent() {
    if (!store?.id || adminBusy) return;
    setAdminBusy(true); setAdminNote('');
    try { await service.adminClearProfileContent(store.id); setStore(await service.getStorefront(slug)); setAdminNote('Photo and bio cleared.'); }
    catch (err) { setAdminNote(err.message); }
    finally { setAdminBusy(false); }
  }

  const isOwn = !!store && !!session && session.user.id === store.id;
  const isSeller = !!store && (store.listings?.length > 0 || store.sales_count > 0);
  return <div className="profile-page">
    <button className="back-button" onClick={onBack}><ArrowLeft size={17}/>Back</button>
    {error ? <div className="message error" role="alert"><span>{error}</span></div>
      : store === undefined ? <p role="status" className="empty-state">Loading this profile…</p>
      : store === null ? <div className="empty-state"><Layers size={34}/><h3>Profile not found.</h3><p>This profile link isn't in use.</p></div>
      : <>
        <section className="profile-header" aria-labelledby="profile-name">
          <Avatar name={store.display_name} url={store.avatar_url} size={112} className="profile-header-avatar"/>
          <div className="profile-header-copy">
            <p className="eyebrow"><span className="small-line"/>{isOwn ? 'YOUR PROFILE' : 'COLLECTOR'}</p>
            <h1 id="profile-name">{store.display_name}</h1>
            <p className="profile-meta">{store.rating_count > 0 && <><RatingStars value={store.rating_avg} count={store.rating_count} size={16}/> · </>}Member since {new Date(store.member_since).toLocaleDateString()}{store.sales_count > 0 && <> · {store.sales_count} {store.sales_count === 1 ? 'sale' : 'sales'} on Credabilia</>}</p>
            {follow && (follow.followers > 0 || follow.following > 0 || follow.follows_you) && <p className="profile-follow-counts"><span><strong>{follow.followers}</strong> {follow.followers === 1 ? 'follower' : 'followers'}</span><span><strong>{follow.following}</strong> following</span>{!isOwn && follow.follows_you && <span className="follows-you">Follows you</span>}</p>}
            <BadgeChips keys={store.badges}/>{store.trusted_dealer && <DealerBadge className="dealer-badge-row"/>}
            {store.bio ? <p className="profile-bio">{store.bio}</p> : isOwn && <p className="profile-bio is-empty">Add a short bio so other collectors know who you are.</p>}
            <div className="profile-actions">
              {isOwn && onEdit && <button type="button" className="primary compact" onClick={onEdit}><Pencil size={15}/>Edit profile</button>}
              {!isOwn && <FollowButton service={service} store={store} session={session} info={follow} onInfo={setFollow} onJoin={onJoin}/>}
              {onShare && <button type="button" className={isOwn ? 'compact profile-share-own' : 'text-button profile-share'} onClick={() => onShare(store, isOwn)}><Share2 size={15}/>{isOwn ? 'Share my profile' : 'Share'}</button>}
              {isOwn && onCopyLink && <button type="button" className="text-button" onClick={() => onCopyLink(store)}><Copy size={15}/>Copy link</button>}
              {!isOwn && session && renderVisitorActions?.(store)}
              {!session && onJoin && <button type="button" className="compact profile-share-own" onClick={onJoin}>Join Credabilia <ArrowUpRight size={16}/></button>}
              {isAdmin && !isOwn && (store.bio || store.avatar_url) && <button type="button" className="text-button" onClick={clearContent} disabled={adminBusy}>{adminBusy ? 'Clearing…' : 'Admin: clear photo and bio'}</button>}
            </div>
            {adminNote && <p role="status" className="field-note">{adminNote}</p>}
          </div>
        </section>
        <CollectionShelf service={service} store={store} isOwn={isOwn}/>
        <section className="listings-section"><div className="section-heading"><div><p className="eyebrow">THE COLLECTION</p><h2>{isSeller || isOwn ? 'Active listings' : 'For sale'}</h2></div><span className="item-count">{store.listings.length} {store.listings.length === 1 ? 'item' : 'items'}</span></div>
          {!store.listings.length ? (isOwn ? <div className="empty-state"><Layers size={34}/><h3>You have nothing listed yet.</h3><p>Items you list will show up here for anyone to see.</p></div> : <EmptyStoreCarousel service={service} ownerName={store.display_name}/>)
            : <div className="items-grid">{store.listings.map(item => <a className="item-card" key={item.id} href={`/item/${item.id}`} aria-label={`View ${item.title}`}><span className="store-card-photo"><ItemArt category={item.category} photo={item.media?.[0]?.url} thumbId={item.id}/><VideoBadge item={item}/></span><div className="item-card-content"><div className="card-meta"><span>{item.category}</span></div><h3>{item.title}</h3>{store.trusted_dealer && <DealerBadge/>}<div className="card-bottom"><strong>{money(item.price_cents)}</strong></div></div></a>)}</div>}
        </section>
        {store.reviews?.length > 0 && <section className="listings-section"><div className="section-heading"><div><p className="eyebrow">FEEDBACK</p><h2>What buyers say</h2></div></div>
          <ReviewList slug={store.slug} firstPage={store.reviews} total={store.rating_count} service={service}/>
        </section>}
      </>}
  </div>;
}
