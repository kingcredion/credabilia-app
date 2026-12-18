import { HeroMural } from './HeroMural.jsx';
import { ScanCard } from './ScanCard.jsx';
import { watchForNewVersion } from './updatePrompt.js';
import { NearMePanel, PickupMeetup } from './NearMe.jsx';
import { nearMeListings, formatDistance, loadStationLocations } from './nearMe.js';
import { notificationKey, isLoud, pruneSeen, glowClass, notificationSignature } from './notifications.js';
import { Brand } from './Brand.jsx';
import { ListingDetailFields, ListingDetailSummary } from './ListingDetails.jsx';
import { listingMatches } from './listingDetails.js';
import { MediaPicker, PhotoGallery } from './ListingMedia.jsx';
import { EvidenceVideoPrompt, ListingVideo, VideoBadge } from './ListingVideo.jsx';
import { mainPhotoBackgroundRemoved, prepareImage } from './media.js';
import { clearWaiting, readWaiting } from './startPhotos.js';
import { saveListingDraft, loadListingDraft, clearListingDraft, readFormValues, saveBulkDraft, loadBulkDraft, clearBulkDraft } from './listingDraft.js';
import { certificateSuggestion, resolveIssuer } from './certificates.js';
import CredibilityDetails, { CredibilityMeter } from './CredibilityDetails.jsx';
import { TriviaPanel } from './Trivia.jsx';
import { ItemHistory } from './ItemHistory.jsx';
import CertificateDetails, { CertificateFields } from './CertificateDetails.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { Gavel, ArrowUpRight, ArrowRight, Search, ShieldCheck, Plus, Store, Compass, ClipboardCheck, LogOut, X, Check, BookOpen, Sparkles, Layers, ArrowLeft, AlertCircle, Heart, Settings, RefreshCw, Package, Bell, MessageCircle, Sun, Moon, Monitor, Star, Flag, User, Crown, Share2, Copy, Lock, MapPin, Repeat, Wallet, Gift, UsersRound } from 'lucide-react';
import { DEMO_ACCOUNTS } from './demo.js';
import { makeService, openExternal, listenForExternalLinks } from './service.js';
import { isNativeApp, EMAIL_CODE_MAX, APP_REVIEW_EMAIL } from './nativeAuth.js';
import { GiveawayWelcome } from './GiveawayWelcome.jsx';
import { RewardsHome } from './Rewards.jsx';
import { WELCOME_KINDS, afterWelcomeShown, afterWelcomeSkipped, chooseWelcome, inviteMessage, readWelcomeState, welcomeCopy, writeWelcomeState } from './welcomeCard.js';
import { shareInvite } from './shareInvite.js';
import { itemShareLink, itemShareText } from './shareItem.js';
import { GetAppStrip } from './GetAppStrip.jsx';
import { Dashboard } from './Dashboard.jsx';
import { alertRows } from './alertsPanel.js';
import { publicOrigin } from './publicOrigin.js';
const Storefront = React.lazy(() => import('./Storefront.jsx').then(module => ({ default: module.Storefront })));
const Collectors = React.lazy(() => import('./Collectors.jsx').then(module => ({ default: module.Collectors })));
const TermsPage = React.lazy(() => import('./Legal.jsx').then(module => ({ default: module.TermsPage })));
const GiveawayRulesPage = React.lazy(() => import('./Legal.jsx').then(module => ({ default: module.GiveawayRulesPage })));
const PodcastPage = React.lazy(() => import('./Legal.jsx').then(module => ({ default: module.PodcastPage })));
const PodcastEpisodePage = React.lazy(() => import('./Legal.jsx').then(module => ({ default: module.PodcastEpisodePage })));
const PrivacyPage = React.lazy(() => import('./Legal.jsx').then(module => ({ default: module.PrivacyPage })));
const CertificateLookupPage = React.lazy(() => import('./CertificateLookup.jsx').then(module => ({ default: module.CertificateLookupPage })));
const HelpPage = React.lazy(() => import('./Help.jsx').then(module => ({ default: module.HelpPage })));
import { ItemArt, money, RatingStars } from './ItemArt.jsx';
import { MessageThread } from './MessageThread.jsx';
import { InboxLayout } from './InboxLayout.jsx';
import { SeoBrief, SeoRefresh } from './SeoBrief.jsx';
import { SeoAutopilot } from './SeoAutopilot.jsx';
import { useInbox } from './useInbox.js';
import { SoldItemPage } from './SoldItemPage.jsx';
import { trackItemListed, trackSignUpIfNew } from './analytics.js';
import { trackEvent } from './events.js';
import { AdminPodcast } from './AdminPodcast.jsx';
import { SellPage } from './SellPage.jsx';
import { setPageHead, markNoIndex } from './pageHead.js';
import { listingSeo, categoryDescription, HOME_DESCRIPTION, STATIC_PAGES } from './seoText.js';
import { APP_STORE_URL, playStoreUrl } from './storeLinks.js';
import { BuyAssurance } from './BuyAssurance.jsx';
import { CollectorResults } from './Collection.jsx';
import { OrdersPage } from './Orders.jsx';
import { DealerAdmin, DealerAgreementPage, DealerAnswerPage, DealerBadge, DealerDmCard, DealerHome, DealerLabelPage, DealerPayoutPage, DealerPricePage, DealerUploadPage } from './Dealer.jsx';
import { HandledPage, ManagedButton } from './Handled.jsx';
import { adminPlace } from './adminPlace.js';
import { pushLinkTarget } from './nativePush.js';
import { AdminReviewQueue } from './AdminReviewQueue.jsx';
import { DiscoverHero, DiscoverChecks, TopStoreBadges, LandingTrust, LandingWays, pickFeatured } from './DiscoverHero.jsx';
import { PhoneAlertsPrompt } from './PhoneAlertsPrompt.jsx';
import { LIST_INTENT_KEY, captureListIntent, hasFreshListIntent, isSellHost, rememberTappedListing, takeTappedListing, forgetTappedListing } from './listIntent.js';
import { markStaffDevice } from './ownTraffic.js';
import { captureGiveawayParam, captureReferralParam, clearGiveawayIntent, clearReferral, hasFreshGiveawayIntent, prizeShortName, readReferral, referralLink, rememberGiveawayIntent } from './giveaway.js';
import { FirstListingCard, FirstListingCelebration, PayoutIntro } from './FirstListing.jsx';
import { SaveButton, showSavedThen, useSavedFlash } from './SaveButton.jsx';
import { categoryFromPath, categoryPageTitle, pathForBrowse } from './seoRoutes.js';
import { dismissFirstListing,firstListingDismissedUntil, hasEverListed, shouldCelebrateFirstListing, shouldShowFirstListing } from './firstListing.js';
import { GiveawayAdmin, GiveawayCard, GiveawayClaimForm, GiveawayEnterForm, GiveawayItemControl, GiveawayPanel, GiveawayWinBanner, ReferralCard, Sparks } from './Giveaway.jsx';
const SupportChat = React.lazy(() => import('./SupportChat.jsx').then(module => ({ default: module.SupportChat })));
import { CATEGORIES, WORKSPACES, priceInCents } from './domain.js';
import { formatWeight, formatLength } from './weight.js';
import { OrderActionCard, payoutDate } from './OrderActionCard.jsx';
import { SellerReviewsPeek } from './Reviews.jsx';
import { Avatar } from './Avatar.jsx';
import { ProfileEditor } from './ProfileEditor.jsx';
import { routeFromPath, accountPath, profilePath, ACCOUNT_PAGES, chosenStoreName, hasChosenStoreName, messageProblem, MESSAGE_RULES_NOTE, FIRST_MESSAGE_MAX, DM_SETTINGS } from './profileRules.js';
import { auctionIncrement, minimumNextBid } from './auction.js';

const service = makeService();
const REQUESTS_INTENT_KEY = 'credabilia-view-requests';
// Matches browse_listings()'s own per-call ceiling (supabase/migrations/202609300063_browse_pagination.sql) --
// a page this size back means there may be more past it, worth offering "Load more" for.
const LISTINGS_PAGE_SIZE = 300;
const CARDS_PER_VIEW = 48; // Only this many cards are drawn at a time (the data for all of them is loaded, so search and filters still cover everything); "Show more" draws the next batch.
const LABELS = { authentic: 'Looks consistent', uncertain: 'Need more evidence', concerns: 'I see concerns' };
// The referrer lets Play Console's acquisition reports attribute installs to this button.
const PLAY_STORE_URL = playStoreUrl('home_hero');

// Gold sparks drifting up behind King Credion on the sign-in box. Fixed numbers (no randomness) so they never jump when the page re-renders;
// the negative delays start each one part-way through its float, so the box looks alive the moment it opens. Motion is CSS only (see .login-sparks).
const LOGIN_SPARKS = Array.from({ length: 16 }, (_, i) => ({
  x: (i * 37 + 11) % 92 + 4,
  size: 4 + (i * 5) % 5,
  duration: 7 + (i % 5) * 1.3,
  delay: -(i * 0.85),
  drift: (i % 2 ? 1 : -1) * (6 + (i * 7) % 18),
}));

function Modal({ title, children, onClose, className }) {
  const dialog = useRef(null);
  useEffect(() => { const el = dialog.current; el.showModal(); return () => { if (el.open) el.close(); }; }, []);
  return <dialog ref={dialog} className={className} onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }} aria-labelledby="modal-title">
    <header className="dialog-header"><h2 id="modal-title">{title}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><X size={20}/></button></header>{children}
  </dialog>;
}

// The alert kinds' icons. Messages get a bubble, anything about money or shipping a box, payouts a wallet, relisting arrows; everything else a plain alert mark.
const ALERT_ICONS = { message: MessageCircle, ship_pending: Package, pickup_awaiting_handoff: Package, refund_pending: Package, return_required: Package, partial_offered: Package, payout_setup: Wallet, auction_relist: Repeat, new_listings: Bell, admin_dealer_orders: Package, admin_dealer_messages: MessageCircle };

function NotificationBell({ notifications, onNavigate, variant, glow = '', onOpen, freshKeys = [] }) {
  const [open, setOpen] = useState(false), [fresh, setFresh] = useState(() => new Set());
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDocClick = event => { if (wrap.current && !wrap.current.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);
  const bottomBar = variant === 'bottombar';
  const label = `Notifications${notifications.length ? ` (${notifications.length} need attention)` : ''}`;
  // Opening the panel marks everything as seen (the icon stops glowing), so what was new at that moment is remembered for the blue dots while the panel is open.
  const rows = alertRows(notifications, { freshKeys: fresh });
  return <div className={bottomBar ? 'bottom-nav-item-wrap' : 'notif-wrap header-bell'} ref={wrap}>
    <button className={`${bottomBar ? 'bottom-nav-item' : 'icon-button'}${glow}`} aria-label={label} title="Notifications" onClick={() => { if (!open) { setFresh(new Set(freshKeys)); onOpen?.(notifications); } setOpen(o => !o); }}>
      {bottomBar
        ? <><span className="bottom-nav-indicator"><Bell size={22}/>{notifications.length > 0 && <span className="notif-badge">{notifications.length}</span>}</span><span>Alerts</span></>
        : <>{<Bell size={18}/>}{notifications.length > 0 && <span className="notif-badge">{notifications.length}</span>}</>}
    </button>
    {open && <div className={bottomBar ? 'notif-panel bottom-nav-panel' : 'notif-panel'} role="menu">
      <header className="notif-head"><strong>Alerts</strong>{notifications.length > 0 && <span>{notifications.length} {notifications.length === 1 ? 'needs' : 'need'} you</span>}</header>
      {!rows.length ? <p className="notif-empty field-note">Nothing needs your attention.</p>
        : <ul>{rows.map(row => { const Icon = ALERT_ICONS[row.kind] || AlertCircle; return <li key={row.key}>
            <button type="button" className={`notif-row${row.urgent ? ' is-urgent' : ''}`} role="menuitem" onClick={() => { onNavigate(row.notification); setOpen(false); }}>
              <span className="notif-icon" aria-hidden="true"><Icon size={17}/></span>
              <span className="notif-text"><strong>{row.title}</strong>{row.sub && <small>{row.sub}</small>}</span>
              <span className="notif-side">{row.fresh && <i className="notif-dot" role="img" aria-label="New"/>}{row.time && <time>{row.time}</time>}</span>
            </button></li>; })}</ul>}
    </div>}
  </div>;
}

function BottomNav({ session, workspace, inHub = false, onSwitchWorkspace, profile, onProfile, onSignIn, authReady, sellGlow = '', messagesGlow = '', accountGlow = '' }) {
  const tabs = [
    { key: 'collector', label: 'Discover', Icon: Compass },
    { key: 'seller', label: 'Sell', Icon: Store },
    { key: 'auditor', label: 'Rewards', Icon: Gift },
    { key: 'messages', label: 'Messages', Icon: MessageCircle },
  ];
  return <nav className="bottom-nav" aria-label="Main navigation">
    {tabs.map(tab => { const active = !inHub && workspace === tab.key; return (
      <button key={tab.key} type="button" className={`${active ? 'bottom-nav-item active' : 'bottom-nav-item'}${tab.key === 'seller' && !active ? sellGlow : tab.key === 'messages' && !active ? messagesGlow : ''}`} aria-current={active ? 'page' : undefined} onClick={() => onSwitchWorkspace(tab.key)}>
        <span className="bottom-nav-indicator"><tab.Icon size={22}/></span><span>{tab.label}</span>
      </button>
    ); })}
    {session ? <>
      <button type="button" className={`bottom-nav-item${inHub ? ' active' : accountGlow}`} aria-current={inHub ? 'page' : undefined} onClick={onProfile}>
        <span className="bottom-nav-indicator"><span className={`avatar bottom-nav-avatar${profile?.avatar_path ? ' has-photo' : ''}`}>{profile?.avatar_path ? <Avatar name={profile.display_name} url={service.avatarUrl(profile.avatar_path)} size={28}/> : profile?.display_name?.slice(0,1) || 'C'}</span></span><span>Hub</span>
      </button>
    </> : <button type="button" className="bottom-nav-item" disabled={!authReady} onClick={onSignIn}>
      <span className="bottom-nav-indicator"><User size={22}/></span><span>Sign in</span>
    </button>}
  </nav>;
}

const THEME_KEY = 'credabilia-theme';
const THEME_OPTIONS = [
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
  { value: 'system', label: 'System', Icon: Monitor },
];

// The dark palette in theme.css already applies itself via `@media(prefers-color-scheme:dark)`
// for "System" -- this only needs to touch the DOM for an *explicit* light/dark override, and to
// keep the address-bar theme-color tag honest (which CSS alone can't drive).
function applyTheme(pref) {
  const root = document.documentElement;
  if (pref === 'system') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', pref);
  const isDark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#12181b' : '#173f36');
}

function ThemeToggle() {
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch { return 'system'; } });
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDocClick = event => { if (wrap.current && !wrap.current.contains(event.target)) setOpen(false); };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);
  // Keep the theme-color tag honest if the OS preference flips while this tab is open and the
  // user hasn't overridden it -- the CSS itself already updates on its own via the media query.
  useEffect(() => {
    if (theme !== 'system') return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyTheme('system');
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [theme]);
  function choose(value) {
    setTheme(value); setOpen(false);
    try { localStorage.setItem(THEME_KEY, value); } catch {}
    applyTheme(value);
  }
  const Current = THEME_OPTIONS.find(o => o.value === theme)?.Icon || Monitor;
  return <div className="notif-wrap" ref={wrap}>
    <button className="icon-button" aria-label={`Theme: ${theme}`} title="Theme" onClick={() => setOpen(o => !o)}>
      <Current size={18}/>
    </button>
    {open && <div className="notif-panel theme-panel" role="menu">
      {THEME_OPTIONS.map(({ value, label, Icon }) => <button key={value} type="button" className="notif-row" role="menuitemradio" aria-checked={theme === value} onClick={() => choose(value)}>
        <Icon size={16}/><span>{label}</span>{theme === value && <Check size={14} className="theme-check"/>}
      </button>)}
    </div>}
  </div>;
}

// Cascading state/region -> station select rather than one 498-row dropdown. `value`/`onSelect`
// are controlled from the parent so a saved draft's chosen station can be restored (the region
// auto-derives from it once the station list loads).
function PickupStationPicker({ value, onSelect, disabled }) {
  const [stations, setStations] = useState([]);
  const [region, setRegion] = useState('');
  useEffect(() => { service.pickupStations().then(setStations).catch(() => {}); }, []);
  useEffect(() => {
    if (!value || !stations.length || region) return;
    const match = stations.find(s => s.id === value);
    if (match) setRegion(`${match.country}|${match.state || ''}`);
  }, [value, stations]);
  const regions = [...new Set(stations.map(s => `${s.country}|${s.state || ''}`))].sort();
  const regionLabel = key => { const [country, state] = key.split('|'); return state ? `${state}, ${country}` : country; };
  const stationsInRegion = stations.filter(s => `${s.country}|${s.state || ''}` === region);
  return <div className="form-row">
    <label>State / region<select value={region} onChange={event => { setRegion(event.target.value); onSelect(''); }} disabled={disabled}>
      <option value="">Choose a state or region</option>
      {regions.map(key => <option key={key} value={key}>{regionLabel(key)}</option>)}
    </select></label>
    <label>Pickup location<select name="pickup_station_id" value={value || ''} onChange={event => onSelect(event.target.value)} disabled={disabled || !region} required>
      <option value="">Choose a station</option>
      {stationsInRegion.map(s => <option key={s.id} value={s.id}>{s.jurisdiction}{s.city ? ` — ${s.city}` : ''}</option>)}
    </select></label>
  </div>;
}

function assembleListingDescription(sections) {
  const groups=[['item','Item details'],['certificate','Certificate details']];
  return groups.flatMap(([kind,heading])=>{
    const bullets=[...new Set(Object.values(sections).filter(section=>section.kind===kind).map(section=>section.text.trim()).filter(Boolean))];
    return bullets.length?[heading,...bullets.map(text=>'• '+text.replace(/^[•–-]\s*/,''))]:[];
  }).join('\n');
}

function ListingDescription({text}) {
  const lines=String(text||'').split('\n');
  if(!lines.some(line=>line==='Item details' || line==='Certificate details')) return <p>{text}</p>;
  return <div className="listing-description">{lines.map((line,index)=>line==='Item details'||line==='Certificate details'?<p key={index}><strong>{line}</strong></p>:<p key={index}>{line}</p>)}</div>;
}

function CreateListing({ onClose, onCreated, relistFrom, bulkPhoto, bulkProgress, onPause, previousItems, onEditPrevious }) {
  const [step,setStep]=useState(relistFrom || bulkPhoto ? 'form' : 'photo');
  const [processingPhoto,setProcessingPhoto]=useState(false);
  const [draftPrompt,setDraftPrompt]=useState(() => relistFrom || bulkPhoto ? null : loadListingDraft());
  const [resuming,setResuming]=useState(false);
  const [discarding,setDiscarding]=useState(false);
  const [pendingResume,setPendingResume]=useState(null);
  const [listingCategory, setListingCategory] = useState(relistFrom?.category || CATEGORIES[0]);
  const [listingType, setListingType] = useState('fixed');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [media,setMedia]=useState([]), [uploading,setUploading]=useState(false), [analyzing,setAnalyzing]=useState(false);
  const [certificate,setCertificate]=useState({}),[suggestion,setSuggestion]=useState(null),[confirmed,setConfirmed]=useState(false),[attested,setAttested]=useState(false);
  const [notes,setNotes]=useState(''),[drafting,setDrafting]=useState(false),[pendingDraft,setPendingDraft]=useState(null);
  const [draftApplied,setDraftApplied]=useState(false),[draftNote,setDraftNote]=useState('');
  const [copyingPhotos,setCopyingPhotos]=useState(false);
  const [pickupEnabled,setPickupEnabled]=useState(false),[pickupStationId,setPickupStationId]=useState('');
  const [weightOz,setWeightOz]=useState('');
  const [dims,setDims]=useState({length_in:'',width_in:'',height_in:''});
  const sizeHint=value=>formatLength(value) && <small className="weight-readout">= {formatLength(value)}</small>;
  const [fit,setFit]=useState(null); // {fit:'clear'|'unsure'|'unrelated', reason} from the last AI draft, or null if never drafted
  const formRef=useRef(null);
  const lastAiDescription=useRef(null);
  const descriptionSections=useRef({});
  const working=busy||uploading||analyzing||drafting||copyingPhotos||processingPhoto||resuming||discarding;
  // While something is still running the publish button is off. Say what, so a click that does nothing is never a mystery.
  const waitingReason=busy?'':uploading?'Photos are still uploading':processingPhoto?'King Credion is scanning your item':drafting?'AI is drafting the details':copyingPhotos?'Photos are being copied':analyzing?'The certificate is being read':(resuming||discarding)?'One moment':'';
  const [tried,setTried]=useState(false), errorRef=useRef(null);
  // A form error appears next to the publish button, which can be off screen after scrolling: bring it into view, and put the cursor on the field it is about.
  useEffect(()=>{ if(error) errorRef.current?.scrollIntoView?.({block:'center',behavior:'smooth'}); },[error]);
  const errorField={'Choose the issuer':'certificate_issuer','Confirm the certificate details':'cert-confirm-check','Confirm the statement':'attest-check','Enter who signed it':'attribute:subject'};
  function pointAtField(message){ const key=Object.keys(errorField).find(prefix=>message.startsWith(prefix)); if(!key) return; const target=document.getElementById(errorField[key])||formRef.current?.elements?.namedItem(errorField[key]); target?.focus?.({preventScroll:false}); }
  const certificates=media.filter(asset=>asset.kind==='certificate');
  const signaturePhoto=media.find(asset=>asset.kind==='signature');
  async function analyze() {
    setAnalyzing(true);setError('');setSuggestion(null);
    try {const result=await service.extractCertificate(certificates[0].path);setSuggestion(certificateSuggestion(result));}
    catch(err){setError(err.message);}finally{setAnalyzing(false);}
  }
  // Vision models are consistently better at pointing at roughly *where* something is than at
  // drawing a tight, correctly-centered box around it -- so instead of trusting the box's own
  // (often lopsided) edges, take its center and build a fixed, padded window symmetrically
  // around that point ourselves. That guarantees a centered crop by construction regardless of
  // how imprecise the model's edges were, padded 35% so a slightly loose crop (a much smaller
  // problem than a cut-off signature) covers for underestimated size too.
  async function cropSignatureFromPhoto(photo, box) {
    let source=photo;
    if(typeof photo==='string') {
      const response=await fetch(photo);
      if(!response.ok) throw new Error('The item photo could not be read.');
      source=await response.blob();
    }
    const bitmap=await createImageBitmap(source);
    const {x0,y0,x1,y1}=box;
    const cx=(x0+x1)/2, cy=(y0+y1)/2;
    const halfW=Math.max((x1-x0)/2,0.02)*1.35, halfH=Math.max((y1-y0)/2,0.02)*1.35;
    const clamp=(c,half)=>{let lo=c-half,hi=c+half; if(lo<0){hi-=lo;lo=0;} if(hi>1){lo-=(hi-1);hi=1;} return [Math.max(0,lo),Math.min(1,hi)];};
    const [px0,px1]=clamp(cx,halfW), [py0,py1]=clamp(cy,halfH);
    const sx=Math.round(px0*bitmap.width), sy=Math.round(py0*bitmap.height);
    const sw=Math.max(1,Math.round((px1-px0)*bitmap.width)), sh=Math.max(1,Math.round((py1-py0)*bitmap.height));
    const canvas=document.createElement('canvas'); canvas.width=sw; canvas.height=sh;
    canvas.getContext('2d').drawImage(bitmap,sx,sy,sw,sh,0,0,sw,sh);
    bitmap.close();
    const cropped=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));
    if(!cropped) throw new Error('Could not crop the signature close-up.');
    return cropped;
  }
  // Stages an AI draft result for the form: title/description/attributes/tags go through the
  // pendingDraft effect below (deferred, since the form may not be mounted yet -- the photo step
  // has no text fields at all), category is applied directly since it drives which category-specific
  // attribute inputs even exist to fill in.
  function applyDraftResult(result) {
    if(result.category && CATEGORIES.includes(result.category)) setListingCategory(result.category);
    // "Signed by" is always typed by the seller: the AI never names who signed an item.
    const { subject: _aiSigner, ...draftAttributes } = result.attributes || {};
    setPendingDraft({title:result.title||'',description:result.description||'',attributes:draftAttributes,tags:result.tags||[]});
    const hasContent=result.title||result.description||result.category||Object.keys(result.attributes||{}).length||result.tags?.length||result.signature?.found;
    setDraftApplied(!!(result.title||result.description||result.category||Object.keys(result.attributes||{}).length||result.tags?.length));
    setDraftNote(hasContent ? '' : "Our analysis didn't bring back much from this photo — fill in the details below.");
    setFit(result.fit && result.fit!=='clear' ? {fit:result.fit,reason:result.fit_reason} : null);
  }
  // AI drafting and background removal run in parallel right after a main photo lands (whether from
  // the manual single-item upload below, or a bulk-queued photo already uploaded by BulkListing) --
  // Photoroom availability still isn't required to publish (see submit()'s own fallback below), this
  // is just the first, best-effort attempt, done up front instead of silently mid-form.
  async function processMainPhoto(asset, startNotes='') {
    setMedia([asset]);
    // The signature box is measured on this photo, and the cutout below is trimmed and replaces it, so keep a copy of it to crop from.
    const original=fetch(asset.url).then(response=>response.ok?response.blob():null).catch(()=>null);
    const [draftResult,bgResult]=await Promise.allSettled([
      service.draftListing({notes:startNotes,photoPath:asset.path}),
      service.removeBackground(asset.path),
    ]);
    let currentPhoto=asset;
    if(bgResult.status==='fulfilled') { currentPhoto=bgResult.value; setMedia([currentPhoto]); }
    if(draftResult.status==='fulfilled') {
      const result=draftResult.value;
      descriptionSections.current={[currentPhoto.path]:{kind:'item',text:result.description||''}};
      applyDraftResult({...result,description:assembleListingDescription(descriptionSections.current)});
      if(result.signature?.found && result.signature.box) {
        // Best-effort and silent -- a failed auto-crop just means no signature photo got added,
        // same as if none was detected; the seller can still add one manually.
        try {
          const cropped=await cropSignatureFromPhoto(await original || currentPhoto.url,result.signature.box);
          const sigAsset=await service.uploadImage(cropped,'signature');
          setMedia(prev=>[...prev.filter(x=>x.kind!=='signature'),sigAsset]);
        } catch {}
      }
    } else {
      setDraftNote("Our analysis didn't bring back much from this photo — fill in the details below.");
    }
  }
  // Step 1 of the single-item flow: pick a main photo, then run the shared pipeline above.
  async function uploadMainPhoto(event) {
    const file=event.target.files?.[0]; event.target.value='';
    if(!file || processingPhoto) return;
    setProcessingPhoto(true);setError('');
    try {
      const asset=await service.uploadImage(await prepareImage(file),'item');
      await processMainPhoto(asset);
    } catch(err) { setError(err.message); }
    finally { setProcessingPhoto(false); setStep('form'); }
  }
  // Someone who started on /sell/start already picked a photo there (and maybe said what it is). It is waiting in this browser, so go straight to the scan.
  // An unfinished draft keeps its place: the waiting photo is used once that draft is discarded.
  useEffect(() => {
    if(relistFrom || bulkPhoto || draftPrompt || step!=='photo') return;
    let gone=false;
    readWaiting('list').then(async waiting => {
      if(!waiting || gone) return;
      setProcessingPhoto(true);setError('');setNotes(waiting.note);
      try {
        const asset=await service.uploadImage(waiting.files[0],'item');
        await clearWaiting('list');
        await processMainPhoto(asset,waiting.note);
        setStep('form');
      } catch(err) { setError(err.message); }
      finally { setProcessingPhoto(false); }
    });
    return () => { gone=true; };
  }, [draftPrompt]);
  // Bulk mode: BulkListing already uploaded this photo and hands it straight in -- run the same
  // drafting/background-removal pipeline once, on mount, instead of waiting for a file input.
  useEffect(() => {
    if(!bulkPhoto) return;
    setProcessingPhoto(true); setError('');
    processMainPhoto(bulkPhoto).catch(err=>setError(err.message)).finally(()=>setProcessingPhoto(false));
  }, []);
  // Manual re-run from inside the full form (after adding notes, or swapping the main photo) --
  // failures surface like any other action here, unlike the quiet step-1 attempt above.
  async function draftListing() {
    await refreshDescription(media, true);
  }
  async function refreshDescription(nextMedia, regenerate=false) {
    const field=formRef.current?.elements.namedItem('description');
    const photo=nextMedia.find(asset=>asset.kind==='item');
    if(!field || !photo) return;
    const previous=field.value;
    if(!regenerate && previous && previous!==lastAiDescription.current) {
      setDraftNote('Your edited description is preserved. Use Regenerate with AI to incorporate the updated photos.');
      return;
    }
    setDrafting(true);
    try {
      const sections=regenerate?{}:{...descriptionSections.current};
      const currentPaths=new Set(nextMedia.map(asset=>asset.path));
      for(const path of Object.keys(sections)) if(!currentPaths.has(path)) delete sections[path];
      if(!regenerate && !sections[photo.path] && media[0]?.kind==='item' && media[0].path!==photo.path && photo.path.endsWith('.png') && descriptionSections.current[media[0].path]) {
        sections[photo.path]=descriptionSections.current[media[0].path];
      }
      for(const asset of nextMedia.filter(asset=>asset.kind!=='signature')) {
        if(sections[asset.path]) continue;
        const primary=asset.path===photo.path;
        const result=await service.draftListing({notes,photoPath:asset.path,sectionKind:primary?undefined:asset.kind,itemContext:primary?undefined:assembleListingDescription(sections)});
        sections[asset.path]={kind:asset.kind,text:result.description||''};
        if(primary && regenerate) {
          applyDraftResult({...result,description:''});
        }
      }
      const description=assembleListingDescription(sections);
      if(field.value===previous) {
        field.value=description;
        descriptionSections.current=sections;
        lastAiDescription.current=description;
        setDraftNote('');
        setDraftApplied(!!description);
      } else {
        setDraftNote('Your edited description is preserved. Use Regenerate with AI to incorporate the updated photos.');
      }
    } catch {
      setDraftNote('AI could not update the description. Use Regenerate with AI to try again.');
    } finally { setDrafting(false); }
  }
  // Resuming re-signs the saved paths (a stored signed URL could easily be past its 1-hour expiry
  // by the time someone comes back) rather than trusting whatever was saved alongside them.
  async function resumeDraft() {
    if(!draftPrompt) return;
    setResuming(true);setError('');
    try {
      const signed=await service.signMediaUrls(draftPrompt.media);
      setMedia(signed);
      if(draftPrompt.listingCategory && CATEGORIES.includes(draftPrompt.listingCategory)) setListingCategory(draftPrompt.listingCategory);
      setListingType(draftPrompt.listingType==='auction' ? 'auction' : 'fixed');
      setNotes(draftPrompt.notes || '');
      setCertificate(draftPrompt.certificate || {});
      lastAiDescription.current=draftPrompt.lastAiDescription ?? null;
      descriptionSections.current=draftPrompt.descriptionSections || {};
      setPendingResume(draftPrompt.form || {});
      setDraftPrompt(null);
      setStep('form');
    } catch(err){ setError(err.message); } finally { setResuming(false); }
  }
  async function discardDraft() {
    if(!draftPrompt) return;
    setDiscarding(true);
    await Promise.all(draftPrompt.media.map(asset=>service.removeImage(asset.path).catch(()=>{})));
    clearListingDraft();
    setDraftPrompt(null);setDiscarding(false);
  }
  // Only fires once the form (title/description/attribute inputs) actually exists -- during the
  // photo step there is nothing to write into yet, so a pendingDraft set there waits here until
  // step flips to 'form' (bundled into the same batched update as setStep, so this re-fires right
  // after that render commits).
  useEffect(() => {
    if(!pendingDraft || step!=='form') return;
    const form=formRef.current;
    if(pendingDraft.title) form.elements.namedItem('title').value=pendingDraft.title;
    if(pendingDraft.description) {
      form.elements.namedItem('description').value=pendingDraft.description;
      lastAiDescription.current=pendingDraft.description;
    }
    for(const [key,value] of Object.entries(pendingDraft.attributes)) { const field=form?.elements.namedItem('attribute:'+key); if(field) field.value=value; }
    const tagsField=form?.elements.namedItem('tags');
    if(tagsField && pendingDraft.tags.length) tagsField.value=pendingDraft.tags.join(', ');
    setPendingDraft(null);
  }, [pendingDraft, step]);
  useEffect(() => {
    if(!pendingResume || step!=='form') return;
    const form=formRef.current;
    const set=(name,value)=>{ const el=form?.elements.namedItem(name); if(el && value) el.value=value; };
    set('title',pendingResume.title); set('description',pendingResume.description); set('price',pendingResume.price);
    set('evidence',pendingResume.evidence); set('tags',pendingResume.tags);
    set('weight_oz',pendingResume.weight_oz); setWeightOz(pendingResume.weight_oz||''); set('length_in',pendingResume.length_in);
    set('width_in',pendingResume.width_in); set('height_in',pendingResume.height_in);
    setDims({length_in:pendingResume.length_in||'',width_in:pendingResume.width_in||'',height_in:pendingResume.height_in||''});
    const shippingEl=form?.elements.namedItem('free_shipping'); if(shippingEl) shippingEl.checked=!!pendingResume.free_shipping;
    setPickupEnabled(!!pendingResume.pickup_enabled); setPickupStationId(pendingResume.pickup_station_id || '');
    for(const [key,value] of Object.entries(pendingResume.attributes||{})) { const field=form?.elements.namedItem('attribute:'+key); if(field && value) field.value=value; }
    setPendingResume(null);
  }, [pendingResume, step]);
  useEffect(() => {
    if(!relistFrom) return;
    const form=formRef.current;
    if(relistFrom.title) form.elements.namedItem('title').value=relistFrom.title;
    if(relistFrom.description) form.elements.namedItem('description').value=relistFrom.description;
    if(relistFrom.evidence) form.elements.namedItem('evidence').value=relistFrom.evidence;
    // Prefill the previous package measurements for review; repackaging may change them.
    // Start at the recorded item price, with optional markup shortcuts below.
    if(relistFrom.weight_oz) { form.elements.namedItem('weight_oz').value=relistFrom.weight_oz; setWeightOz(String(relistFrom.weight_oz)); }
    if(relistFrom.length_in) form.elements.namedItem('length_in').value=relistFrom.length_in;
    if(relistFrom.width_in) form.elements.namedItem('width_in').value=relistFrom.width_in;
    if(relistFrom.height_in) form.elements.namedItem('height_in').value=relistFrom.height_in;
    setDims({length_in:String(relistFrom.length_in||''),width_in:String(relistFrom.width_in||''),height_in:String(relistFrom.height_in||'')});
    if(relistFrom.price_cents) form.elements.namedItem('price').value=(relistFrom.price_cents/100).toFixed(2);
    if(relistFrom.certificate_issuer) setCertificate({certificate_issuer:relistFrom.certificate_issuer,certificate_number:relistFrom.certificate_number,certificate_company:relistFrom.certificate_company});
    setPendingDraft({attributes:relistFrom.attributes||{},tags:relistFrom.tags||[]});
    const photos=(relistFrom.media||[]).filter(asset=>asset.url);
    if(!photos.length) return;
    setCopyingPhotos(true);
    (async () => {
      try {
        const copied=[];
        for(const asset of photos) { const blob=await fetch(asset.url).then(r=>r.blob()); copied.push(await service.uploadImage(blob,asset.kind)); }
        setMedia(copied);
      } catch(err){ setError('Some photos could not be copied over. Add them manually if needed. '+err.message); }
      finally { setCopyingPhotos(false); }
    })();
  }, []);
  async function close() {
    if(working) return;
    // Unlike before, closing no longer deletes the uploaded photos -- it saves them as a resumable
    // draft instead, so an accidental exit doesn't cost a re-upload and a re-paid AI draft/
    // background-removal call. Relist is excluded: it re-copies a fresh set of photos every time
    // it's opened (its own useEffect above) and never gets a resume prompt, so its copies would
    // just orphan silently in storage instead -- keep the original delete-on-close for that path.
    if(!relistFrom && !bulkPhoto && media.length) saveListingDraft({media,listingCategory,listingType,notes,certificate,form:readFormValues(formRef.current),lastAiDescription:lastAiDescription.current,descriptionSections:descriptionSections.current});
    else if(relistFrom || bulkPhoto) for(const asset of media) await service.removeImage(asset.path).catch(()=>{});
    onClose();
  }
  async function submit(event) {
    event.preventDefault(); if (working) return;
    // The browser resets event.currentTarget to null once the handler yields past its synchronous
    // dispatch (e.g. at the first await below), so the form element must be captured here, up front,
    // rather than read off the event later -- reading it after an await throws "parameter 1 is not
    // of type 'HTMLFormElement'" on almost every publish, since background removal always awaits.
    const formEl = event.currentTarget;
    setBusy(true); setError('');
    try {
      if(certificates.length && !certificate.certificate_issuer) throw new Error('Choose the issuer for your certificate photos.');
      if(certificate.certificate_issuer && !confirmed) throw new Error('Confirm the certificate details before publishing.');
      if(!attested) throw new Error('Confirm the statement about this item before publishing.');
      let finalMedia=media;
      const mainPhoto=finalMedia.find(asset=>asset.kind==='item');
      if(!mainPhoto) throw new Error('Add at least one item photo.');
      if(!mainPhotoBackgroundRemoved(finalMedia)) {
        try {
          const replaced=await service.removeBackground(mainPhoto.path);
          finalMedia=finalMedia.map(asset=>asset.path===mainPhoto.path?replaced:asset);
          setMedia(finalMedia);
        } catch { /* Photoroom unavailable right now -- publish with the original photo; the retry-background-removal job picks it up automatically. */ }
      }
      const form = Object.fromEntries(new FormData(formEl));
      const attributes = Object.fromEntries(Object.entries(form).filter(([key])=>key.startsWith('attribute:')).map(([key,value])=>[key.slice(10),value]));
      const signedBy = String(attributes.subject || '').trim();
      if (signaturePhoto && !signedBy) throw new Error('Enter who signed it. A name is needed for every signed item.');
      const id = await service.createListing({ ...form, attributes, ...certificate, media: finalMedia, price_cents: priceInCents(form.price), listing_type: listingType, auction_days: form.auction_days, needs_review: fit?.fit==='unrelated' || fit?.fit==='unsure', needs_review_reason: fit?.reason||null });
      clearListingDraft();
      // Best-effort: the seller's statement is recorded against the new listing.
      service.attestAuthenticity(id).catch(err => console.warn('Could not record the seller statement:', err.message));
      // Tell Google Ads a seller listed something -- but not listings held for review, so junk can't teach it the wrong audience.
      if (!(fit?.fit==='unrelated' || fit?.fit==='unsure')) trackItemListed(id);
      trackEvent('listing_published', { sale_type: listingType, category: form.category || 'none' });
      // Best-effort: the listing is already published, so a failure here shouldn't block the seller — but it should be visible for debugging.
      if (relistFrom?.purchase_id) service.markListingRelisted(id, relistFrom.purchase_id).catch(err => console.warn('Could not record relist provenance:', err.message));
      onCreated(id, fit);
    } catch (err) { setError(err.message); setBusy(false); pointAtField(err.message); }
  }
  if (!relistFrom && !bulkPhoto && draftPrompt) return <Modal title="Resume your listing?" onClose={close}>
    <div className="ai-photo-step">
      <p className="muted">You have an unfinished listing from earlier, with its photo and any AI-drafted details already saved. Pick up where you left off, or discard it and start fresh.</p>
      <div className="submit-row">
        <button type="button" className="primary" onClick={resumeDraft} disabled={working}>{resuming ? 'Resuming…' : 'Resume draft'}</button>
        <button type="button" className="text-button" onClick={discardDraft} disabled={working}>{discarding ? 'Discarding…' : 'Discard and start over'}</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  </Modal>;
  if (!relistFrom && !bulkPhoto && step==='photo') return <Modal title="Create a listing" onClose={close}>
    {processingPhoto ? <ScanCard/> : <div className="ai-photo-step">
      <img src="/brand/king-credion-listing-photo-scan-v1-480.webp" srcSet="/brand/king-credion-listing-photo-scan-v1-240.webp 240w, /brand/king-credion-listing-photo-scan-v1-480.webp 480w" sizes="240px" width="480" height="480" alt="" className="ai-photo-step-hero"/>
      <p className="muted">AI reads your photo and drafts the listing for you — title, description, category, even a signature close-up if it spots one. Add a photo to get started; you can always fill in details yourself. Signed and unsigned collectibles are both welcome.</p>
      <img src="/brand/credabilia-jersey-photo-guide-v1-optimized.webp" alt="Example: a photo cropped too close to the item versus one showing the full item with space around it" className="ai-photo-guide"/>
      <label>Add your main photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadMainPhoto}/></label>
      {error && <p role="alert" className="error">{error}</p>}
    </div>}
  </Modal>;
  // Bulk mode no longer blocks the form behind a separate "scanning" screen -- the form is always
  // present and fully visible underneath; just the King Credion PNG (its own transparent
  // background, no card/backdrop behind it) floats centered over the card while AI drafts this
  // item, clearing on its own once processMainPhoto's effect finishes. Deliberately still blocks
  // interaction while it's up (not pointer-events:none) so a seller can't type into a field the
  // instant before the AI draft overwrites it.
  return <Modal title={relistFrom ? (relistFrom.purchase_id ? 'Relist this item' : 'Sell this item') : bulkPhoto ? `Create a listing (${bulkProgress.index+1} of ${bulkProgress.total})` : 'Create a listing'} onClose={close}>
    {bulkPhoto && <div className="bulk-progress-bar" aria-hidden="true"><div className="bulk-progress-fill" style={{width:`${(bulkProgress.index/bulkProgress.total)*100}%`}}/></div>}
    {bulkPhoto && previousItems?.length>0 && <div className="bulk-back-nav"><span className="field-note">Already published in this session: </span>{previousItems.map(p => <button key={p.id} type="button" className="text-button" onClick={()=>onEditPrevious(p.id)}>Edit item {p.n}{p.fit ? ' (needs review)' : ''}</button>)}</div>}
    <p className="muted">{relistFrom ? (relistFrom.purchase_id ? 'Details, tags and certificate info carried over from your purchase. Review everything and set your own price.' : 'The name, note and photo are carried over from your collection. Add the details buyers need and set your price.') : bulkPhoto ? "King Credion is scanning this photo in the background — fields fill in as they're ready. Set a price and package size, then publish and move to the next item. Closing this (X) skips just this item — its photo won't be published. To stop here and come back later, use \"Save and exit\" below instead." : 'Review what AI filled in and add anything it missed.'}</p>
    {copyingPhotos && <p role="status" className="field-note">Copying photos to your own listing…</p>}
    {draftApplied && <p className="field-note bg-removed-ok draft-ready">AI filled in the details from your photo — review everything before publishing. <button type="button" className="text-button" onClick={()=>setDraftApplied(false)}>Dismiss</button></p>}
    {draftNote && <p className="field-note">{draftNote} <button type="button" className="text-button" onClick={()=>setDraftNote('')}>Dismiss</button></p>}
    <form ref={formRef} onSubmit={submit} onInvalidCapture={()=>{ setTried(true); setError(current=>current||'Some details are missing. Fill in the highlighted fields, then publish again.'); }} className={`form-stack${tried?' tried':''}`}>
      <div className="bulk-form-wrap">
      {bulkPhoto && processingPhoto && <div className="bulk-scan-overlay"><div className="bulk-scan-card"><ScanCard/></div></div>}
      <label>Item title<input name="title" placeholder="What are you sharing?" minLength={4} maxLength={120} required autoFocus/></label>
      <label>Signed by <span className="optional">{signaturePhoto?'required':'optional'}</span><SignedByInput required={!!signaturePhoto}/></label>
      <MediaPicker service={service} media={media} onChange={next=>{setMedia(next);setSuggestion(null);setConfirmed(false);void refreshDescription(next);}} busy={working} onBusy={setUploading} onError={setError}/>
      {signaturePhoto ? <div className="evidence-box"><h3 className="king-heading"><img className="king-icon" src="/brand/king-credion-assistant-v4-192.webp" alt="" width="32" height="32"/>Signature spotted</h3>
        <p className="field-note-caution">If AI spotted this automatically and it isn't actually a signature, remove the photo above in the Signature close-up section.</p>
        <SignatureLibraryNotice/>
      </div> : <p className="field-note">Signed and unsigned collectibles are both welcome — leave the signature close-up blank if this item isn't signed.</p>}
      {fit && <p className="field-note">This may need a quick review before it's visible to buyers — {fit.reason || "it didn't clearly look like a collectible."} You can still publish; add more detail above first if that would help.</p>}
      </div>
      <label>Notes for AI <span className="optional">optional</span><textarea value={notes} onChange={event=>setNotes(event.target.value)} rows={3} maxLength={2000} placeholder="Add anything the photo won't show — who made it, when, condition, provenance…" disabled={working}/></label>
      <button type="button" className="text-button" onClick={draftListing} disabled={working || !media.some(asset=>asset.kind==='item')}>{drafting ? 'Drafting…' : 'Regenerate with AI'}</button>
      {!relistFrom && <div className="categories" aria-label="Listing type"><button type="button" aria-pressed={listingType==='fixed'} className={listingType==='fixed' ? 'active' : ''} onClick={()=>setListingType('fixed')}>Fixed price</button><button type="button" aria-pressed={listingType==='auction'} className={listingType==='auction' ? 'active' : ''} onClick={()=>setListingType('auction')}>Auction</button></div>}
      <div className="form-row">
        <label>Category<select name="category" value={listingCategory} onChange={event=>setListingCategory(event.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>{listingType==='auction' ? 'Starting bid (USD)' : 'Price (USD)'}<input name="price" type="number" min="1" max="1000000" step="0.01" placeholder="125.00" required/></label>
      </div>
      {relistFrom && Number.isFinite(relistFrom.price_cents) && <div className="categories" aria-label="Add a markup">
        <span className="field-note">Original item price: {money(relistFrom.price_cents)} · Add a markup: </span>
        {[0,10,25,50].map(pct => <button key={pct} type="button" onClick={()=>{const field=formRef.current.elements.namedItem('price'); field.value=(Math.round(relistFrom.price_cents*(100+pct)/100)/100).toFixed(2);}}>{pct===0 ? 'Same price' : `+${pct}%`}</button>)}
      </div>}
      {relistFrom && <p className="field-note">Markup is based on the original item price, before selling fees, shipping, and other costs. You can enter any price above.</p>}
      {listingType==='auction' && <label>Auction length<select name="auction_days" defaultValue="5"><option value="3">3 days</option><option value="5">5 days</option><option value="7">7 days</option></select></label>}
      <label>Description<textarea name="description" minLength={20} maxLength={4000} rows={3} placeholder="Condition, history, and the details a collector should know…" required/></label>
      {service.detailsEnabled && <ListingDetailFields key={listingCategory} category={listingCategory} exclude={['subject']}/>}
      <p className="field-note">Package weight and size, once packed — this lets buyers see a real shipping cost at checkout instead of guessing. Carriers need a package at least 6 × 3 inches and ¼ inch thick, so measure the box you'll actually ship in.</p>
      <div className="form-row">
        <label>Weight (oz)<input name="weight_oz" type="number" min="1" step="0.1" required onChange={e => setWeightOz(e.target.value)}/>{formatWeight(weightOz) && <small className="weight-readout">= {formatWeight(weightOz)}</small>}</label>
        <label>Length (in)<input name="length_in" type="number" min="1" step="0.1" required onChange={e => setDims({ ...dims, length_in: e.target.value })}/>{sizeHint(dims.length_in)}</label>
      </div>
      <div className="form-row">
        <label>Width (in)<input name="width_in" type="number" min="1" step="0.1" required onChange={e => setDims({ ...dims, width_in: e.target.value })}/>{sizeHint(dims.width_in)}</label>
        <label>Height (in)<input name="height_in" type="number" min="1" step="0.1" required onChange={e => setDims({ ...dims, height_in: e.target.value })}/>{sizeHint(dims.height_in)}</label>
      </div>
      {relistFrom && <label className="certificate-confirm"><input type="checkbox" required disabled={working}/>I checked the weight and dimensions for my current packaging.</label>}
      <label className="certificate-confirm"><input type="checkbox" name="free_shipping"/>Offer free shipping (you cover the cost)</label>
      {service.detailsEnabled && <label className="certificate-confirm"><input type="checkbox" name="pickup_enabled" checked={pickupEnabled} onChange={event=>setPickupEnabled(event.target.checked)} disabled={working}/>Offer local pickup at a safe-trade station</label>}
      {service.detailsEnabled && pickupEnabled && <PickupStationPicker value={pickupStationId} onSelect={setPickupStationId} disabled={working}/>}
      <label>Evidence notes <span className="optional">optional</span><textarea name="evidence" rows={2} maxLength={2000} placeholder="Provenance, certificate details, or what is still unknown…"/></label>
      {certificates.length>0 && <><button type="button" className="text-button" onClick={analyze} disabled={working}>{analyzing?'Reading certificate…':'Read certificate with AI'}</button><p className="field-note">Sends the first certificate photo to our AI provider to suggest the company and number. Review the suggestions before publishing.</p></>}
      {suggestion && <div className="evidence-box"><h3>Suggested certificate details</h3><p>Issuer: {suggestion.certificate_issuer} · Number: {suggestion.certificate_number || 'Not readable'}</p><button type="button" className="text-button" onClick={()=>{setCertificate(suggestion);setConfirmed(false);setSuggestion(null);}}>Use these details and review</button><button type="button" className="text-button" onClick={()=>setSuggestion(null)}>Dismiss suggestion</button></div>}
      <CertificateFields value={certificate} onChange={value=>{setCertificate(value);setConfirmed(false);}} disabled={working}/>
      {certificate.certificate_issuer && <label className="certificate-confirm"><input id="cert-confirm-check" type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)} required disabled={working}/>I checked the company and number against my certificate.</label>}
      <label className="certificate-confirm"><input id="attest-check" type="checkbox" checked={attested} onChange={event=>setAttested(event.target.checked)} required disabled={working}/>I own this item, it is what this listing says it is, and any certificate I attached is genuine. I understand that misleading buyers can lead to removal and a ban.</label>
      {error && <p role="alert" className="error" ref={errorRef}>{error}</p>}
      {working && !busy && waitingReason && <p role="status" className="field-note publish-wait">{waitingReason}…  The publish button turns on when it is done.</p>}
      <div className="submit-row">
        <button className="primary" disabled={working} aria-busy={busy}>{busy ? 'Publishing…' : relistFrom ? 'Publish relisted item' : bulkPhoto ? 'Publish and next' : 'Publish listing'}<ArrowRight size={17}/></button>
        {bulkPhoto && onPause && <button type="button" className="text-button" disabled={working} onClick={()=>onPause(bulkPhoto)}>Save and exit</button>}
      </div>
    </form>
  </Modal>;
}

// Bulk listing: upload one photo per item up front, then step through the exact same CreateListing
// form once per photo (full reuse -- AI drafting, background removal, validation, publish -- nothing
// duplicated), advancing to the next item on publish instead of closing. Closing an individual item's
// card mid-review skips just that one photo; the queue and progress live here, one level up.
function BulkListing({ onClose, onAllDone }) {
  const [phase,setPhase]=useState(() => loadBulkDraft() ? 'resume-prompt' : 'pick');
  const [resuming,setResuming]=useState(false), [discarding,setDiscarding]=useState(false);
  const [queue,setQueue]=useState([]);
  const [index,setIndex]=useState(0);
  const [uploadProgress,setUploadProgress]=useState({done:0,total:0});
  const [published,setPublished]=useState(0), [skipped,setSkipped]=useState(0);
  const [error,setError]=useState('');
  // Lets a seller jump back mid-session to fix an already-published item without losing their place
  // in the queue -- tracks just {id,n} per publish (n = 1-based position) since that's all the nav
  // needs; the full listing is only fetched on demand when "Edit item N" is actually clicked.
  const [publishedItems,setPublishedItems]=useState([]);
  const [editingId,setEditingId]=useState(null), [editItem,setEditItem]=useState(null), [editError,setEditError]=useState('');
  async function editPrevious(id) {
    setEditingId(id); setEditItem(null); setEditError('');
    try {
      const list=await service.listings();
      const found=list.find(item=>item.id===id);
      if(!found) throw new Error('Could not load that listing right now -- try again in a moment.');
      setEditItem(found);
    } catch(err) { setEditError(err.message); }
  }
  async function pickFiles(event) {
    const files=Array.from(event.target.files||[]); event.target.value='';
    if(!files.length) return;
    setPhase('uploading'); setError(''); setUploadProgress({done:0,total:files.length});
    const uploaded=[];
    for(const file of files) {
      try { uploaded.push(await service.uploadImage(await prepareImage(file),'item')); }
      catch(err) { setError(`Could not upload ${file.name}: ${err.message}`); }
      setUploadProgress(p=>({...p,done:p.done+1}));
    }
    if(!uploaded.length) { setPhase('pick'); return; }
    setQueue(uploaded); setIndex(0); setPublished(0); setSkipped(0); setPhase('review');
  }
  // Reads `index` from this render's closure rather than a functional setIndex updater -- advance()
  // only ever runs from a click-driven callback (onCreated/onClose below), never rapid-fire, so
  // there's no stale-closure risk, and this avoids calling setPhase as a side effect *inside*
  // another setter's updater function (an impure updater that could let `index` reach queue.length
  // in a render where `phase` hasn't flipped to 'done' yet, crashing the final `queue[index].path`
  // read below with exactly the "Cannot read properties of undefined" bug this replaces).
  function advance() {
    const next = index + 1;
    if (next >= queue.length) { clearBulkDraft(); setPhase('done'); }
    else setIndex(next);
  }
  // "Save and exit" (vs. the X on an item card, which skips+deletes just that one photo): persists
  // the current item plus everything still queued behind it -- their photos stay in storage
  // untouched, ready to re-sign and re-draft (same cost model as a fresh upload) on resume.
  function pause(currentAsset) {
    const remaining=[currentAsset, ...queue.slice(index+1)];
    saveBulkDraft({items:remaining,published,skipped});
    onClose();
  }
  async function resumeBulkDraft() {
    const draft=loadBulkDraft();
    if(!draft) return;
    setResuming(true); setError('');
    try {
      const signed=await service.signMediaUrls(draft.items);
      setQueue(signed); setIndex(0); setPublished(draft.published||0); setSkipped(draft.skipped||0); setPhase('review');
    } catch(err) { setError(err.message); } finally { setResuming(false); }
  }
  async function discardBulkDraft() {
    const draft=loadBulkDraft();
    if(!draft) return;
    setDiscarding(true);
    await Promise.all(draft.items.map(asset=>service.removeImage(asset.path).catch(()=>{})));
    clearBulkDraft();
    setDiscarding(false); setPhase('pick');
  }
  if(phase==='resume-prompt') return <Modal title="Resume bulk listing?" onClose={onClose}>
    <div className="ai-photo-step">
      <p className="muted">You have an unfinished bulk listing session from earlier, with its photos already uploaded. Pick up where you left off, or discard it and start fresh.</p>
      <div className="submit-row">
        <button type="button" className="primary" onClick={resumeBulkDraft} disabled={resuming||discarding}>{resuming ? 'Resuming…' : 'Resume'}</button>
        <button type="button" className="text-button" onClick={discardBulkDraft} disabled={resuming||discarding}>{discarding ? 'Discarding…' : 'Discard and start over'}</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  </Modal>;
  if(phase==='pick') return <Modal title="Bulk list items" onClose={onClose}>
    <div className="ai-photo-step">
      <img src="/brand/king-credion-listing-photo-scan-v1-480.webp" srcSet="/brand/king-credion-listing-photo-scan-v1-240.webp 240w, /brand/king-credion-listing-photo-scan-v1-480.webp 480w" sizes="240px" width="480" height="480" alt="" className="ai-photo-step-hero"/>
      <p className="muted">AI reads each photo and drafts the listing for you — title, description, category, even a signature close-up if it spots one. Each photo becomes its own listing, and you can review and edit anything before publishing it. Signed and unsigned collectibles are both welcome.</p>
      <img src="/brand/credabilia-jersey-photo-guide-v1-optimized.webp" alt="Example: a photo cropped too close to the item versus one showing the full item with space around it" className="ai-photo-guide"/>
      <label>Add photos<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={pickFiles}/></label>
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  </Modal>;
  if(phase==='uploading') return <Modal title="Bulk list items" onClose={()=>{}}>
    <div className="ai-photo-step"><p role="status" className="field-note">Uploading photo {uploadProgress.done} of {uploadProgress.total}…</p>{error && <p role="alert" className="error">{error}</p>}</div>
  </Modal>;
  if(phase==='done') return <Modal title="Bulk listing complete" onClose={onAllDone}>
    <div className="ai-photo-step">
      <p className="muted">{published} {published===1 ? 'item' : 'items'} published{skipped ? `, ${skipped} skipped` : ''}.</p>
      <button className="primary" onClick={onAllDone}>Done<ArrowRight size={16}/></button>
    </div>
  </Modal>;
  // Defensive: index should never reach here out of range (advance() checks before setting it),
  // but rendering nothing for one frame beats a hard crash if some future change reintroduces the gap.
  if (!queue[index]) return null;
  return <>
    <CreateListing key={queue[index].path} bulkPhoto={queue[index]} bulkProgress={{index,total:queue.length}}
      onClose={()=>{setSkipped(n=>n+1);advance();}}
      onCreated={(id,itemFit)=>{setPublishedItems(list=>[...list,{id,n:index+1,fit:itemFit}]);setPublished(n=>n+1);advance();}}
      onPause={pause} previousItems={publishedItems} onEditPrevious={editPrevious}/>
    {editingId && !editItem && <Modal title="Loading listing…" onClose={()=>{setEditingId(null);setEditError('');}}>
      <div className="ai-photo-step">
        {!editError && <p role="status" className="field-note">Loading…</p>}
        {editError && <p role="alert" className="error">{editError}</p>}
      </div>
    </Modal>}
    {editItem && <EditListing key={editItem.id} item={editItem} onClose={()=>{setEditingId(null);setEditItem(null);}} onSaved={()=>{setEditingId(null);setEditItem(null);}}/>}
  </>;
}

function EditListing({item:currentItem,onClose,onSaved}) {
  const item=useRef(currentItem).current;
  const [saving,setSaving]=useState(false),[saved,setSaved]=useState(false),[error,setError]=useState(''),[uploading,setUploading]=useState(false);
  const [media,setMedia]=useState(item.media||[]),[mediaTouched,setMediaTouched]=useState(false);
  const [certificate,setCertificate]=useState({certificate_issuer:item.certificate_issuer||'',certificate_number:item.certificate_number||'',certificate_company:item.certificate_company||''});
  const [confirmed,setConfirmed]=useState(true);
  const reviewed=item.audit_count>0;
  const working=saving||uploading;
  const signaturePhoto=media.find(asset=>asset.kind==='signature');
  const certificateChanged=certificate.certificate_issuer!==(item.certificate_issuer||'')||certificate.certificate_number!==(item.certificate_number||'')||certificate.certificate_company!==(item.certificate_company||'');
  async function submit(event) {
    event.preventDefault();if(working)return;
    const form=Object.fromEntries(new FormData(event.currentTarget));
    const attributes = Object.fromEntries(Object.entries(form).filter(([key])=>key.startsWith('attribute:')).map(([key,value])=>[key.slice(10),value]));
    setSaving(true);setError('');
    try{
      if(signaturePhoto && !String(attributes.subject||'').trim()) throw new Error('Enter who signed it. A name is needed for every signed item.');
      if(certificate.certificate_issuer && certificateChanged && !confirmed) throw new Error('Confirm the certificate details before saving.');
      let finalMedia=media;
      if(mediaTouched) {
        const mainPhoto=finalMedia.find(asset=>asset.kind==='item');
        if(!mainPhoto) throw new Error('Add at least one item photo.');
        if(!mainPhotoBackgroundRemoved(finalMedia)) {
          try {
            const replaced=await service.removeBackground(mainPhoto.path);
            finalMedia=finalMedia.map(asset=>asset.path===mainPhoto.path?replaced:asset);
            setMedia(finalMedia);
          } catch { /* Photoroom unavailable right now -- save with the original photo; the retry-background-removal job picks it up automatically. */ }
        }
      }
      // A held listing is checked again by the server after this save; the app has no say in the result.
      await service.editListing(item,{...form,attributes,...certificate,media:finalMedia,price_cents:priceInCents(form.price)},mediaTouched,null);
      setSaving(false); await showSavedThen(setSaved,onSaved);
    }
    catch(err){setError(err.message);setSaving(false);}
  }
  return <Modal title="Edit listing" onClose={()=>{if(!working)onClose();}}>
    <p className="muted">Update any detail — title, category, price, description, evidence, certificate or photos.</p>
    {item.status==='needs_review' && <p className="field-note">This listing is held from public view pending review — {item.needs_review_reason || "it didn't clearly look like a collectible."} Saving sends it to be checked again, which usually takes under a minute.</p>}
    {reviewed && <p className="field-note">This listing has been audited. Changing anything other than price will archive the current reviews in the item's history and reset the score to neutral — nothing is deleted.</p>}
    <form className="form-stack" onSubmit={submit}>
      <label>Item title<input name="title" defaultValue={item.title} required minLength={4} maxLength={120}/></label>
      <label>Signed by <span className="optional">{signaturePhoto?'required':'optional'}</span><SignedByInput defaultValue={item.attributes?.subject||''} required={!!signaturePhoto}/></label>
      <label>Category<select name="category" defaultValue={item.category}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select></label>
      {(() => { const locked = item.listing_type === 'auction' && (item.bid_count > 0 || new Date(item.auction_ends_at) <= new Date());
        return <label>{item.listing_type === 'auction' ? 'Starting bid (USD)' : 'Price (USD)'}<input name="price" type="number" min="1" max="1000000" step="0.01" defaultValue={(item.price_cents/100).toFixed(2)} required readOnly={locked}/>{locked && <small className="field-note">This auction has bids, so its price and end time can no longer be changed.</small>}</label>; })()}
      <SaleFormatSwitch item={item} onChanged={onSaved}/>
      <label>Description<textarea name="description" defaultValue={item.description} required minLength={20} maxLength={4000}/></label>
      <label>Evidence notes<textarea name="evidence" defaultValue={item.evidence} maxLength={2000}/></label>
      <MediaPicker service={service} media={media} onChange={next=>{setMedia(next);setMediaTouched(true);}} busy={working} onBusy={setUploading} onError={setError}/>
      {signaturePhoto && <div className="evidence-box"><h3 className="king-heading"><img className="king-icon" src="/brand/king-credion-assistant-v4-192.webp" alt="" width="32" height="32"/>Signature close-up</h3>
        {item.signature_ai_label ? <KingOpinion label={item.signature_ai_label} note={item.signature_ai_note}/> : <SignatureLibraryNotice/>}
      </div>}
      <CertificateFields value={certificate} onChange={value=>{setCertificate(value);setConfirmed(false);}} disabled={working}/>
      {certificate.certificate_issuer && certificateChanged && <label className="certificate-confirm"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)} required disabled={working}/>I checked the company and number against my certificate.</label>}
      {error&&<p role="alert" className="error">{error}</p>}
      <SaveButton saving={saving} saved={saved} disabled={working||saved}>Save changes</SaveButton>
    </form>
  </Modal>;
}

function StorefrontSettings({ profile }) {
  const [slug, setSlug] = useState(chosenStoreName(profile?.slug));
  // Tracked locally (not just re-read from `profile`) so saving shows the new link immediately
  // without closing the surrounding modal — the parent's onSaved is for the display-name form only.
  const [savedSlug, setSavedSlug] = useState(profile?.slug || '');
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [copied, setCopied] = useState(false), [saved, flashSaved] = useSavedFlash();
  async function submit(event) {
    event.preventDefault(); if (saving) return;
    setSaving(true); setError('');
    try { await service.updateStoreSlug(slug); setSavedSlug(slug.trim().toLowerCase()); flashSaved(); }
    catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch (err) { setError('Could not copy automatically. Copy the link above manually.'); }
  }
  const link = savedSlug ? `${publicOrigin()}/${savedSlug}` : '';
  return <div className="evidence-box"><h3>Your profile link</h3>
    <p className="field-note">Your public profile page. Anyone can visit and share it, no sign-in required. A store name makes the link easier to remember.</p>
    {link && <p><a href={link} target="_blank" rel="noreferrer">{link}</a> <button type="button" className="text-button" onClick={copyLink}>{copied ? 'Copied!' : 'Copy link'}</button></p>}
    <form className="form-row" onSubmit={submit}>
      <label>{hasChosenStoreName(profile?.slug) ? 'Change store name' : 'Choose a store name'}<input value={slug} onChange={event=>setSlug(event.target.value)} minLength={3} maxLength={30} placeholder="mystore" required/></label>
      <SaveButton saving={saving} saved={saved}>Save</SaveButton>
    </form>
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

// Persistent nudge on the seller's Active-listings tab (not just buried in account settings) --
// shown right where a seller checks on their inventory, since that's when they're most likely to
// want to share it. navigator.share opens the phone/browser's own share sheet (Messages,
// Instagram, WhatsApp, X, whatever's installed) pre-filled with the link -- no per-platform API
// integration, and it degrades to just the copy button wherever Web Share isn't supported (most
// desktop browsers besides Chrome/Edge/Safari).
function SellerStorefrontBanner({ slug, onSetup }) {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;
  if (!slug) return <div className="community-note storefront-note"><div className="note-icon"><Store size={20}/></div><div><h3>Set up your storefront link</h3><p>Get a public link to your whole collection you can share anywhere.</p></div><button type="button" className="text-button" onClick={onSetup}>Set up<ArrowUpRight size={14}/></button></div>;
  const link = `${publicOrigin()}/${slug}`;
  async function copyLink() { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {} }
  async function share() { try { await navigator.share({ title: 'My Credabilia storefront', url: link }); } catch {} /* includes the user simply cancelling the share sheet -- nothing to show for that */ }
  return <div className="community-note storefront-note"><div className="note-icon"><Store size={20}/></div><div><h3>Your storefront is live</h3><p>{link}</p></div>
    {canShare && <button type="button" className="text-button" onClick={share}><Share2 size={16}/>Share</button>}
    <button type="button" className="text-button" onClick={copyLink}><Copy size={16}/>{copied ? 'Copied!' : 'Copy link'}</button>
  </div>;
}

const REQUIRED_ADDRESS_FIELDS = ['street1', 'city', 'state', 'zip', 'country'];

function ShippingAddressFields({ value, onChange, disabled, onVerifiedChange }) {
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verification, setVerification] = useState(null);
  const [resolved, setResolved] = useState(false);
  useEffect(() => { onVerifiedChange?.(resolved); }, [resolved]);
  const set = key => event => { onChange({ ...value, [key]: event.target.value }); setVerification(null); setResolved(false); };
  const canVerify = REQUIRED_ADDRESS_FIELDS.every(key => value[key]?.trim());
  const needsVerify = canVerify && !resolved && !verifying && !verification;
  const differs = verification && REQUIRED_ADDRESS_FIELDS.concat('street2').some(key => (verification.suggested[key] || '').trim().toLowerCase() !== (value[key] || '').trim().toLowerCase());
  async function verify() {
    setVerifying(true); setVerifyError(''); setVerification(null); setResolved(false);
    try {
      const result = await service.validateAddress(value);
      setVerification(result);
      const stillDiffers = REQUIRED_ADDRESS_FIELDS.concat('street2').some(key => (result.suggested[key] || '').trim().toLowerCase() !== (value[key] || '').trim().toLowerCase());
      if (!stillDiffers) setResolved(true);
    }
    catch (err) { setVerifyError(err.message); }
    finally { setVerifying(false); }
  }
  function useSuggested() { onChange({ ...value, ...verification.suggested }); setVerification(null); setResolved(true); }
  function keepAsEntered() { setVerification(null); setResolved(true); }
  return <div className="clarity-contents" data-clarity-mask="True">
    <label>Full name<input value={value.name || ''} onChange={set('name')} maxLength={100} required disabled={disabled}/></label>
    <div className="form-row">
      <label>Street address<input value={value.street1 || ''} onChange={set('street1')} maxLength={200} required disabled={disabled}/></label>
      <label>Apt/suite <span className="optional">optional</span><input value={value.street2 || ''} onChange={set('street2')} maxLength={200} disabled={disabled}/></label>
    </div>
    <div className="form-row">
      <label>City<input value={value.city || ''} onChange={set('city')} maxLength={100} required disabled={disabled}/></label>
      <label>State<input value={value.state || ''} onChange={set('state')} maxLength={100} required disabled={disabled}/></label>
      <label>ZIP<input value={value.zip || ''} onChange={set('zip')} maxLength={20} required disabled={disabled}/></label>
    </div>
    <div className="form-row">
      <label>Country<input value={value.country || ''} onChange={set('country')} maxLength={2} placeholder="US" required disabled={disabled}/></label>
      <label>Phone <span className="optional">optional</span><input value={value.phone || ''} onChange={set('phone')} maxLength={30} disabled={disabled}/></label>
    </div>
    {/* The step buyers missed in testing: shipping options and the Continue button stay locked until the address is verified, so once the
        form is complete this button glows and says so. */}
    <button type="button" className={`verify-address-button${needsVerify ? ' needs-attention' : ''}${resolved ? ' done' : ''}`} onClick={verify} disabled={disabled || verifying || !canVerify}><ShieldCheck size={18}/>{verifying ? 'Checking…' : resolved ? 'Address verified' : 'Verify address'}</button>
    {verifyError && <p role="alert" className="error">{verifyError}</p>}
    {verification && !differs && <p className="field-note bg-removed-ok">{verification.is_valid ? '✓ Address verified.' : 'Checked — no standardized match found. Double-check for typos, or continue if you\'re sure it\'s correct.'}</p>}
    {resolved && !verification && <p className="field-note bg-removed-ok">✓ Ready to continue.</p>}
    {verification && differs && <div className="evidence-box">
      <p className="field-note">{verification.is_valid ? 'We found a standardized match:' : 'Closest match found (unconfirmed) — double-check before using it:'}</p>
      <p>{verification.suggested.street1}{verification.suggested.street2 ? `, ${verification.suggested.street2}` : ''}<br/>{verification.suggested.city}, {verification.suggested.state} {verification.suggested.zip}</p>
      <div className="form-row">
        <button type="button" className="primary" disabled={disabled} onClick={useSuggested}>Use this address</button>
        <button type="button" className="text-button" disabled={disabled} onClick={keepAsEntered}>Keep as entered</button>
      </div>
    </div>}
    {!resolved && !verifying && !verification && <p className={`verify-callout${needsVerify ? ' ready' : ''}`} role="status">{needsVerify ? 'Next step: tap Verify address. We check it with the carrier, then show your shipping options and prices.' : 'Fill in your address, then tap Verify address to see shipping options and prices.'}</p>}
  </div>;
}

function ShippingSettings({ profile }) {
  // Country has no real default -- its input only shows "US" as a placeholder, which looks filled
  // but leaves value.country empty until typed, silently disabling "Verify address" (canVerify
  // requires every REQUIRED_ADDRESS_FIELDS entry, country included). Defaulting it here means a
  // first-time saver never hits that trap; Credabilia is US-only today anyway (see Terms).
  const [address, setAddress] = useState({ country: 'US', ...(profile?.shipping_address || {}) });
  const [saving, setSaving] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  const [verified, setVerified] = useState(false);
  async function submit(event) {
    event.preventDefault(); if (saving || !verified) return;
    setSaving(true); setError(''); setSaved(false);
    try { await service.saveShippingAddress(address); setSaved(true); }
    catch (err) { setError(err.message); } finally { setSaving(false); }
  }
  return <div className="evidence-box" data-clarity-mask="True"><h3>Shipping address</h3>
    <p className="field-note">Used as your return address when you sell, and to pre-fill checkout when you buy. You can still edit it for any specific order.</p>
    <form className="form-stack" onSubmit={submit}>
      <ShippingAddressFields value={address} onChange={value => { setAddress(value); setSaved(false); }} disabled={saving} onVerifiedChange={setVerified}/>
      {error && <p role="alert" className="error">{error}</p>}
      <SaveButton saving={saving} saved={saved} disabled={!verified}>Save address</SaveButton>
    </form>
  </div>;
}

// The buyer's shipping choice at checkout: the real services for this package and address, what each costs, and a pick. The price
// shown is what create-checkout-session charges (it asks the carrier again and charges the service picked here).
function ShippingChoice({ itemId, address, wantInsurance, verified, onChoice }) {
  const [state, setState] = useState({ status: 'idle', options: [], locked: false, free: false });
  const [picked, setPicked] = useState(null);
  useEffect(() => {
    if (!verified) { setState({ status: 'idle', options: [], locked: false, free: false }); onChoice(null, false); return undefined; }
    let alive = true;
    setState(current => ({ ...current, status: 'loading' }));
    service.shippingOptions(itemId, address, wantInsurance)
      .then(result => {
        if (!alive) return;
        const options = result?.options || [];
        setState({ status: 'ready', options, locked: !!result?.locked, free: !!result?.free_shipping });
        const first = options[0] ? { provider: options[0].provider, service: options[0].service } : null;
        setPicked(first); onChoice(first, !!first);
      })
      .catch(() => { if (alive) { setState({ status: 'error', options: [], locked: false, free: false }); setPicked(null); onChoice(null, false); } });
    return () => { alive = false; };
  }, [verified, itemId, wantInsurance, address.street1, address.city, address.state, address.zip, address.country]);
  if (!verified) return <p className="field-note">Verify your address to see shipping options and prices.</p>;
  if (state.status === 'loading') return <p role="status" className="field-note">Finding shipping options…</p>;
  if (state.status === 'error') return <p role="alert" className="error">We couldn't load shipping options just now. Please try again in a moment.</p>;
  if (!state.options.length) return <p role="alert" className="error">No shipping service is available for this item to that address. Check the address, or message the seller.</p>;
  const isPicked = option => picked && picked.provider === option.provider && picked.service === option.service;
  return <fieldset className="shipping-choice">
    <legend>{state.locked ? 'Shipping' : 'Choose how it ships'}</legend>
    {state.options.map(option => <label key={`${option.provider}-${option.service}`} className={`shipping-option${isPicked(option) ? ' picked' : ''}`}>
      <input type="radio" name="shipping-option" disabled={state.locked} checked={!!isPicked(option)} onChange={() => { const next = { provider: option.provider, service: option.service }; setPicked(next); onChoice(next, true); }}/>
      <span className="shipping-option-text"><strong>{option.provider} {option.name}</strong><small>{option.estimated_days ? `About ${option.estimated_days} day${option.estimated_days === 1 ? '' : 's'}` : 'Delivery time varies'}</small></span>
      <span className="shipping-option-price">{state.free ? 'Free' : money(option.shipping_cents)}</span>
    </label>)}
    {state.options[0]?.insurance_cents > 0 && <p className="field-note">Insurance: {money(state.options.find(isPicked)?.insurance_cents ?? state.options[0].insurance_cents)} (added at payment)</p>}
    {state.locked && <p className="field-note">The seller is covering shipping on this item.</p>}
  </fieldset>;
}

function CheckoutAddress({ item, profile, busy, onClose, onConfirm }) {
  const [fulfillmentMethod, setFulfillmentMethod] = useState('ship');
  // Same country-placeholder trap as ShippingSettings -- default it so a buyer typing a fresh
  // address for the first time doesn't hit a silently-disabled "Verify address" button.
  const [address, setAddress] = useState({ country: 'US', ...(profile?.shipping_address || {}) });
  const [error, setError] = useState('');
  const [balance, setBalance] = useState(null);
  const [applyCredit, setApplyCredit] = useState(false);
  const [wantInsurance, setWantInsurance] = useState(true);
  const [verified, setVerified] = useState(false);
  const [shippingChoice, setShippingChoice] = useState(null);
  const [shippingReady, setShippingReady] = useState(false);
  // null while loading; the server decides whether this item needs a notice and supplies its exact wording.
  const [disclosure, setDisclosure] = useState(null);
  useEffect(() => { service.myCreditBalance().then(setBalance).catch(() => {}); }, []);
  useEffect(() => { let alive = true; service.checkoutDisclosure(item.listing_id || item.id).then(d => { if (alive) setDisclosure(d || {}); }).catch(() => { if (alive) setDisclosure({}); }); return () => { alive = false; }; }, [item.listing_id, item.id]);
  const needsNotice = !!disclosure?.requires_acknowledgement;
  const isPickup = fulfillmentMethod === 'pickup';
  // Mirrors reserve_listing_checkout()'s own cap -- the server re-validates and clamps this
  // regardless, this is just so the buyer sees an accurate number before submitting.
  const coinCap = Math.round(item.price_cents * 0.5);
  const creditToApply = applyCredit && balance ? Math.min(balance, coinCap) : 0;
  function submit(event) {
    event.preventDefault();
    if (!isPickup) {
      const required = ['name', 'street1', 'city', 'state', 'zip', 'country'];
      if (required.some(key => !address[key]?.trim())) { setError('Fill in all required address fields.'); return; }
      if (!verified) { setError('Verify your address before continuing.'); return; }
    }
    onConfirm(isPickup ? null : address, creditToApply, wantInsurance, fulfillmentMethod, isPickup ? null : shippingChoice, needsNotice ? true : undefined);
  }
  return <Modal title={isPickup ? 'Confirm pickup' : 'Confirm shipping address'} onClose={onClose}>
    {item.pickup_enabled && <div className="categories" aria-label="How you'll get this item">
      <button type="button" aria-pressed={fulfillmentMethod === 'ship'} className={fulfillmentMethod === 'ship' ? 'active' : ''} onClick={() => setFulfillmentMethod('ship')}>Ship to me</button>
      <button type="button" aria-pressed={isPickup} className={isPickup ? 'active' : ''} onClick={() => setFulfillmentMethod('pickup')}>Local pickup</button>
    </div>}
    {isPickup
      ? <div className="muted pickup-safety-copy"><p>Meet the seller in person to pick up "{item.title}" — no shipping needed.</p><p><strong>Recommended:</strong> use the designated safe-exchange location below. You may arrange another public meeting place with the seller through Credabilia messages, but Credabilia does not verify or supervise alternate locations.</p><p>Payment stays online through Credabilia so the transaction record and buyer protections remain in place. Never send payment outside Credabilia.</p></div>
      : <p className="muted">Where should "{item.title}" be shipped? This is for this order only — your saved default lives in Account, under Payouts and shipping.</p>}
    <form className="form-stack" onSubmit={submit}>
      {isPickup
        ? <div className="evidence-box"><h3>Recommended safe-exchange location</h3><p>{item.pickup_station?.jurisdiction}</p><p>{[item.pickup_station?.city, item.pickup_station?.state, item.pickup_station?.country].filter(Boolean).join(', ')}</p>{item.pickup_station?.notes && <p className="field-note">{item.pickup_station.notes}</p>}<p className="field-note">This is a recommended public meeting location. Confirm the details with the seller in Credabilia messages before meeting.</p></div>
        : <ShippingAddressFields value={address} onChange={setAddress} disabled={busy} onVerifiedChange={setVerified}/>}
      {!!balance && <label className="certificate-confirm"><input type="checkbox" checked={applyCredit} onChange={event => setApplyCredit(event.target.checked)} disabled={busy}/><img src="/brand/king-coin-v4-96.webp" alt="" className="coin-icon"/>Apply {money(Math.min(balance, coinCap))} in Credion Coins to this order (you have {money(balance)} available)</label>}
      {!isPickup && <label className="certificate-confirm"><input type="checkbox" checked={wantInsurance} onChange={event => setWantInsurance(event.target.checked)} disabled={busy}/>Insure this item for shipping (covers loss or damage in transit — exact cost shown at payment)</label>}
      {!isPickup && <ShippingChoice itemId={item.listing_id || item.id} address={address} wantInsurance={wantInsurance} verified={verified} onChoice={(choice, ready) => { setShippingChoice(choice); setShippingReady(!!ready); }}/>}
      {needsNotice && <div className="evidence-box authenticity-note" role="note"><h3>Before you buy</h3><p>{disclosure.text}</p></div>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy || disclosure === null || (!isPickup && (!verified || !shippingReady))}>{busy ? 'Processing…' : needsNotice ? 'I understand — continue to payment' : 'Continue to payment'}<ArrowRight size={16}/></button>
    </form>
  </Modal>;
}

function ReportModal({ targetType, targetId, onClose }) {
  const [reason, setReason] = useState('Prohibited or misleading item');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [done, setDone] = useState(false);
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await service.reportContent(targetType, targetId, reason, details); setDone(true); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <Modal title={targetType === 'listing' ? 'Report this listing' : 'Report this user'} onClose={onClose}>
    {done ? <p role="status">Thanks — our team will review this.</p> : <form className="form-stack" onSubmit={submit}>
      <label>Reason<select value={reason} onChange={event => setReason(event.target.value)} disabled={busy}>
        <option>Prohibited or misleading item</option><option>Suspected counterfeit</option><option>Harassment or abuse</option><option>Spam</option><option>Something else</option>
      </select></label>
      <label>Details (optional)<textarea value={details} onChange={event => setDetails(event.target.value)} rows={3} maxLength={2000} disabled={busy}/></label>
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Submit report'}</button>
    </form>}
  </Modal>;
}

function ReportButton({ targetType, targetId, label }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="text-button" onClick={() => setOpen(true)}><Flag size={16}/>{label}</button>
    {open && <ReportModal targetType={targetType} targetId={targetId} onClose={() => setOpen(false)}/>}
  </>;
}

function BlockSellerButton({ sellerId, noun = 'seller' }) {
  const [blocked, setBlocked] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { let alive = true; service.myBlockedUsers().then(list => { if (alive) setBlocked(list.some(b => b.user_id === sellerId)); }).catch(() => { if (alive) setBlocked(false); }); return () => { alive = false; }; }, [sellerId]);
  async function toggle() {
    setBusy(true); setError('');
    try { if (blocked) { await service.unblockUser(sellerId); setBlocked(false); } else { await service.blockUser(sellerId); setBlocked(true); } }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <span>
    <button type="button" className="text-button" onClick={toggle} disabled={busy || blocked === null}>{blocked ? 'Unblock ' + noun : 'Block ' + noun}</button>
    {error && <span role="alert" className="error">{error}</span>}
  </span>;
}

function SellerRefundPanel({ sale, onResolved }) {
  const [choice, setChoice] = useState('full');
  const [contesting, setContesting] = useState(false);
  const [amount, setAmount] = useState('');
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!sale.refund_status) return null;
  if (sale.refund_status !== 'pending') {
    const labels = {
      contested: 'Refund request contested — awaiting review',
      partial_offered: `You offered a ${money(sale.offered_amount_cents)} refund — awaiting the buyer's response`,
      return_required: sale.return_shipped_at ? 'Return shipped — refund fires automatically once it arrives' : 'Awaiting the buyer to ship the item back',
      accepted: 'Refund accepted — processing…',
      refunded: sale.offered_amount_cents ? `Partially refunded — ${money(sale.offered_amount_cents)} returned to the buyer` : 'Refunded',
      denied: 'Refund request denied',
    };
    return <p className="field-note">{labels[sale.refund_status] || sale.refund_status}</p>;
  }
  async function confirm(event) {
    event.preventDefault(); if (busy) return;
    setError('');
    if (choice === 'partial') {
      const cents = Math.round(parseFloat(amount) * 100);
      if (!Number.isFinite(cents) || cents <= 0 || cents >= sale.price_cents) { setError('Enter an amount less than the item price.'); return; }
      setBusy(true);
      try { await service.offerPartialRefund(sale.refund_request_id, cents); onResolved(); }
      catch (err) { setError(err.message); setBusy(false); }
      return;
    }
    setBusy(true);
    try {
      if (choice === 'return') await service.requireReturn(sale.refund_request_id);
      else await service.acceptRefundRequest(sale.refund_request_id);
      onResolved();
    } catch (err) { setError(err.message); setBusy(false); }
  }
  async function contest(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await service.contestRefundRequest(sale.refund_request_id, response); onResolved(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <div className="evidence-box">
    <h3><AlertCircle size={18}/>Refund requested</h3>
    <p>{sale.refund_reason}</p>
    {!contesting ? <form className="form-stack" onSubmit={confirm}>
        <fieldset><legend>How do you want to resolve this?</legend>
          <label><input type="radio" name={`refund-choice-${sale.id}`} checked={choice === 'full'} onChange={() => setChoice('full')} disabled={busy}/>Refund in full</label>
          <label><input type="radio" name={`refund-choice-${sale.id}`} checked={choice === 'partial'} onChange={() => setChoice('partial')} disabled={busy}/>Offer a partial refund</label>
          <label><input type="radio" name={`refund-choice-${sale.id}`} checked={choice === 'return'} onChange={() => setChoice('return')} disabled={busy}/>Require the item back first</label>
        </fieldset>
        {choice === 'partial' && <label>Refund amount (item is {money(sale.price_cents)})<input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} disabled={busy} required/></label>}
        <div className="form-row">
          <button className="primary" disabled={busy}>{busy ? 'Processing…' : 'Confirm'}</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setContesting(true)}>Contest</button>
        </div>
      </form>
      : <form className="form-stack" onSubmit={contest}>
          <label>Explain why you're contesting this<textarea value={response} onChange={e => setResponse(e.target.value)} rows={2} maxLength={2000} disabled={busy}/></label>
          <button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Submit'}</button>
          <button type="button" className="text-button" onClick={() => setContesting(false)}>Cancel</button>
        </form>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

function BuyerRefundPanel({ item, onRequested }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gettingLabel, setGettingLabel] = useState(false);
  const [rates, setRates] = useState(null);
  async function submit(event) {
    event.preventDefault(); if (busy || !reason.trim()) return;
    setBusy(true); setError('');
    try { await service.requestRefund(item.purchase_id, reason); onRequested(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  async function respondToOffer(accept) {
    setBusy(true); setError('');
    try { await service.respondToPartialOffer(item.refund_request_id, accept); onRequested(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  async function startLabel() {
    setGettingLabel(true); setBusy(true); setError(''); setRates(null);
    try { setRates(await service.getReturnLabelRates(item.refund_request_id)); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function buyLabel(rateId) {
    setBusy(true); setError('');
    try { await service.buyReturnLabel(item.refund_request_id, rateId); onRequested(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (item.refund_status === 'partial_offered') return <div className="evidence-box">
    <h3><AlertCircle size={18}/>Partial refund offered</h3>
    <p>The seller offered a {money(item.offered_amount_cents)} refund{item.refund_seller_response ? `: "${item.refund_seller_response}"` : '.'}</p>
    <div className="form-row">
      <button type="button" className="primary" disabled={busy} onClick={() => respondToOffer(true)}>{busy ? 'Processing…' : 'Accept'}</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => respondToOffer(false)}>Decline</button>
    </div>
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
  if (item.refund_status === 'return_required') return <div className="evidence-box">
    <h3><Package size={18}/>Return required</h3>
    {item.return_shipped_at
      ? <p className="field-note">Return shipped{item.return_tracking_number ? <> · <a href={item.return_tracking_url} target="_blank" rel="noreferrer">Track {item.return_tracking_number}</a></> : ''}{item.return_label_url && <> · <a href={item.return_label_url} target="_blank" rel="noreferrer">Print label</a></>}. Your refund is issued automatically once it arrives.</p>
      : <>
        <p>{item.refund_seller_response || 'Ship the item back to get your refund — a prepaid label is on us.'}</p>
        {!gettingLabel ? <button type="button" className="text-button" onClick={startLabel}><Package size={16}/>Get a return label</button>
          : rates ? <div className="form-stack">
              <p className="field-note">Choose a carrier to buy the label.</p>
              {rates.map(rate => <button key={rate.rate_id} type="button" className="text-button" disabled={busy} onClick={() => buyLabel(rate.rate_id)}>{rate.provider} {rate.servicelevel} — {money(rate.amount_cents)}{rate.estimated_days ? ` · ${rate.estimated_days}d` : ''}</button>)}
              <button type="button" className="text-button" onClick={() => setRates(null)}>Back</button>
            </div>
          : <p role="status" className="field-note">{busy ? 'Checking rates…' : error || 'Could not get rates.'}</p>}
      </>}
    {error && rates && <p role="alert" className="error">{error}</p>}
  </div>;
  if (item.refund_status) {
    const labels = {
      pending: 'Refund requested — awaiting the seller',
      contested: 'Seller contested your refund request — under review',
      accepted: 'Refund accepted — processing…',
      refunded: item.offered_amount_cents ? `Partially refunded — ${money(item.offered_amount_cents)} returned to you` : 'Refunded',
      denied: 'Refund request denied',
    };
    return <p className="field-note">{labels[item.refund_status] || item.refund_status}</p>;
  }
  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}><AlertCircle size={16}/>Request a refund</button>;
  return <form className="form-stack" onSubmit={submit}>
    <label>What went wrong?<textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={2000} placeholder="Explain the issue…" disabled={busy}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy || !reason.trim()}>{busy ? 'Sending…' : 'Submit request'}</button>
    <button type="button" className="text-button" onClick={() => setOpen(false)}>Cancel</button>
  </form>;
}

// A seller who has not finished Stripe payout setup cannot be paid, so their listings stay visible but locked: nobody can buy or bid until it
// opens, which happens automatically when Stripe confirms the account.
const listingLocked = item => service.mode === 'live' && item.seller_charges_enabled === false;

function auctionTimeLeft(endsAt) {
  const ms = new Date(endsAt) - new Date();
  if (ms <= 0) return 'Auction ended';
  const days = Math.floor(ms / 86400000), hours = Math.floor((ms % 86400000) / 3600000);
  if (days > 0) return `${days}d ${hours}h left`;
  const minutes = Math.floor((ms % 3600000) / 60000);
  if (hours > 0) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

// A card is one link with small controls inside it: Enter or Space on a control presses that control, not the card.
const pressOnKey = event => { if (event.key !== 'Enter' && event.key !== ' ') return; event.preventDefault(); event.stopPropagation(); event.currentTarget.click(); };

// What an auction says under its price. A locked one has no deadline: its clock starts over, at full length, when the seller can be paid.
const auctionClock = item => listingLocked(item) ? 'Bidding starts when the seller finishes setup' : auctionTimeLeft(item.auction_ends_at);

// The purchase actions on an item page: the main buy/bid step with "Message seller" right beside it, so a buyer with a
// question doesn't have to hunt for it. Signed-out visitors see the same buttons; each one opens sign-in.
function ItemActions({ item, session, service, busy, request, onCheckout, onRequestToBuy, onMessage, onSignIn, onBid }) {
  const payReady = service.mode !== 'live' || item.seller_charges_enabled;
  const auction = item.listing_type === 'auction';
  let note = null, bidBox = null, primary = null;
  // King's Collection items are bought outright (no "seller confirms" step), but an auction is still won by bidding.
  if (item.king_collection && !auction) {
    primary = <button className="primary" disabled={busy || !payReady} onClick={session ? onCheckout : onSignIn}>{busy ? 'Processing…' : 'Buy now'}<ArrowRight size={16}/></button>;
  } else if (request?.status === 'confirmed') {
    note = <p className="field-note">{auction ? 'You won this auction!' : 'The seller confirmed this is still available.'}</p>;
    primary = <button className="primary" disabled={busy} onClick={onCheckout}>Continue to checkout<ArrowRight size={16}/></button>;
  } else if (request?.status === 'pending') {
    note = <p role="status" className="field-note">Waiting for the seller to confirm this item is still available…</p>;
  } else if (auction) {
    if (!payReady) bidBox = null;
    else if (session) bidBox = <AuctionBidBox item={item} onBid={onBid}/>;
    else primary = <button className="primary" onClick={onSignIn}>Sign in to bid<ArrowRight size={16}/></button>;
  } else {
    primary = <button className="primary" disabled={busy || !payReady} onClick={() => onRequestToBuy(item.id)}>{busy ? 'Processing…' : 'Ask to buy'}<ArrowRight size={16}/></button>;
  }
  return <>
    {!payReady && <p role="status" className="field-note lock-note"><Lock size={14}/> Locked: the seller is finishing payment setup. It opens for {auction ? 'bidding' : 'sale'} automatically as soon as they're done{auction ? ', and the auction clock starts then' : ''}. Save it to your collection to find it again.</p>}
    {note}{bidBox}
    <div className="item-actions">{primary}<button type="button" className="secondary-action" aria-label="Message seller" disabled={busy} onClick={() => onMessage(item.id)}><MessageCircle size={16}/><span>Message<span className="msg-suffix"> seller</span></span></button></div>
  </>;
}

// Maximum-bid (proxy) bidding: the member enters the most they will pay and the system bids for them, only as high as needed. A bid is
// a binding commitment to buy, and a bidder needs a card on file (not charged) -- both are said plainly here.
function AuctionBidBox({ item, onBid }) {
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState(null);
  const [agree, setAgree] = useState(false);
  const [result, setResult] = useState(null);
  const [cardBusy, setCardBusy] = useState(false);
  const ended = new Date(item.auction_ends_at) <= new Date();
  const minimum = minimumNextBid(item);
  const returnedFromCard = new URLSearchParams(window.location.search).get('bidcard') === 'success';
  function loadStatus() { return service.myBidStatus(item.id).then(setStatus).catch(() => setStatus(null)); }
  useEffect(() => { loadStatus(); }, [item.id, item.price_cents, item.bid_count]);
  // Stripe confirms a saved card to us a few seconds after the member returns, so check again for a short while.
  useEffect(() => {
    if (!returnedFromCard || !status || status.can_bid) return undefined;
    const timer = setTimeout(loadStatus, 3000);
    return () => clearTimeout(timer);
  }, [returnedFromCard, status]);
  async function submit(event) {
    event.preventDefault(); if (busy || !agree) return;
    setBusy(true); setError(''); setResult(null);
    try { const placed = await service.placeBid(item.id, priceInCents(amount)); setResult(placed); setAmount(''); setAgree(false); onBid(); loadStatus(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function addCard() {
    setCardBusy(true); setError('');
    try { const { url } = await service.setupBiddingCard(); window.location.href = url; }
    catch (err) { setError(err.message); setCardBusy(false); }
  }
  if (ended) return <p role="status" className="field-note">This auction has ended and is being settled. If you won, we will let you know shortly.</p>;
  if (status && !status.can_bid) {
    const needsCard = /^Add a card/.test(status.reason || '');
    return <div className="form-stack">
      <p className="field-note">{returnedFromCard && needsCard ? 'Saving your card… this takes a few seconds.' : status.reason}</p>
      {needsCard && !returnedFromCard && <button type="button" className="primary" disabled={cardBusy} onClick={addCard}>{cardBusy ? 'Opening…' : 'Add a card to bid'}<ArrowRight size={16}/></button>}
      {error && <p role="alert" className="error">{error}</p>}
    </div>;
  }
  const step = auctionIncrement(item.price_cents);
  return <form className="form-stack" onSubmit={submit}>
    {status?.is_high_bidder && <p role="status" className="field-note">You are the highest bidder. Your maximum is {money(status.my_max_cents)}.</p>}
    {status && !status.is_high_bidder && status.my_max_cents && <p role="status" className="field-note">You have been outbid. Your maximum was {money(status.my_max_cents)}.</p>}
    <div className="form-row">
      <label>Your maximum bid <span className="optional">{status?.is_high_bidder ? 'raise it' : `at least ${money(minimum)}`}</span><input type="number" min={status?.is_high_bidder ? undefined : (minimum/100).toFixed(2)} step="0.01" value={amount} onChange={event=>setAmount(event.target.value)} required disabled={busy}/></label>
      <button className="primary" disabled={busy || !agree}>{busy ? 'Placing…' : 'Place bid'}<ArrowRight size={16}/></button>
    </div>
    <p className="field-note">We bid for you, only as much as needed to keep you in the lead, up to your maximum. Bids go up in steps of {money(step)} at this price. A bid in the last 5 minutes extends the auction by 5 minutes.</p>
    <label className="certificate-confirm"><input type="checkbox" checked={agree} onChange={event => setAgree(event.target.checked)} disabled={busy}/>I understand a bid is a binding commitment to buy this item if I win. If I win and do not pay within 48 hours, I may lose the ability to bid.</label>
    {result && <p role="status" className="field-note">{result.outbid_by_existing_maximum ? `Another bidder's maximum is higher, so you were outbid. The current bid is ${money(result.amount_cents)}.` : `You are the highest bidder at ${money(result.amount_cents)}, with a maximum of ${money(result.my_max_cents)}.`}{result.extended ? ' The auction was extended by 5 minutes.' : ''}</p>}
    {error && <p role="alert" className="error">{error}</p>}
  </form>;
}

function SellerRatingForm({ item, onRated }) {
  const [rating, setRating] = useState(item.my_rating || 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(item.my_rating_comment || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(!item.my_rating);
  async function submit(event) {
    event.preventDefault(); if (busy || !rating) return;
    setBusy(true); setError('');
    try { await service.rateSeller(item.purchase_id, rating, comment); setEditing(false); onRated(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (!editing) return <div className="evidence-box">
    <h3><Star size={18}/>Your rating</h3>
    <p className="saved-note" role="status"><Check size={15} aria-hidden="true"/>Rating saved</p>
    <RatingStars value={item.my_rating} size={18}/>
    {item.my_rating_comment && <p>{item.my_rating_comment}</p>}
    <button type="button" className="text-button" onClick={() => setEditing(true)}>Edit your rating</button>
  </div>;
  return <form className="form-stack evidence-box" onSubmit={submit}>
    <h3><Star size={18}/>Rate this seller</h3>
    <div className="star-picker" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={rating === n}
        onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => setRating(n)}>
        <Star size={22} fill={n <= (hover || rating) ? 'currentColor' : 'none'}/>
      </button>)}
    </div>
    <label>Comment (optional)<textarea value={comment} onChange={e => setComment(e.target.value)} rows={2} maxLength={500} placeholder="How was your experience with this seller?" disabled={busy}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-row">
      <button className="primary" disabled={busy || !rating}>{busy ? 'Saving…' : 'Submit rating'}</button>
      {item.my_rating ? <button type="button" className="text-button" onClick={() => setEditing(false)}>Cancel</button> : null}
    </div>
  </form>;
}

function BuyRequestCard({ request, onResolved }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function respond(available) {
    setBusy(true); setError('');
    try { await service.respondToBuyRequest(request.id, available); onResolved(request.id); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="item-card"><ItemArt photo={request.media?.find(asset => asset.kind === 'item')?.url}/><div className="item-card-content">
    <div className="card-meta"><span>{request.buyer_name} wants to buy this</span></div>
    <h3>{request.title}</h3>
    <div className="card-bottom"><strong>{money(request.price_cents)}</strong></div>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="submit-row">
      <button type="button" className="primary" disabled={busy} onClick={() => respond(true)}>{busy ? 'Working…' : 'Still available'}</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => respond(false)}>No longer available</button>
    </div>
  </div></div>;
}

// The order itself (inspection checklist, handoff code) lives in the order's conversation, where buyer and seller already are; this
// is the item page's short status with a way into it.
function PurchasedItemFulfillment({ item, payout, onOpenMessages }) {
  const pickup = item.fulfillment_method === 'pickup';
  const released = item.escrow_status === 'released' || payout?.escrow_status === 'released';
  const status = payout?.handoff_verified_at ? 'Handoff completed.'
    : payout?.has_open_dispute ? 'You reported a problem. Our team and the seller will follow up.'
    : pickup && payout?.pickup_code ? 'You accepted the item. Your handoff code is waiting in messages.'
    : pickup && payout?.escrow_status === 'held' ? 'Inspect the item at the meetup, then accept it to get your handoff code.'
    : !pickup && payout?.escrow_status === 'held' && payout.delivered_at && !payout.inspection_accepted_at ? 'Delivered. Check the item and accept it, or report a problem.'
    : null;
  const payoutLine = released ? null : payout?.release_after && !payout.has_open_dispute ? `The seller is paid on ${payoutDate(payout.release_after)} unless you report a problem before then.` : null;
  const canOpen = !!item.conversation_id && onOpenMessages;
  return <div className="evidence-box"><h3><Package size={18}/>{pickup ? 'Pickup' : 'Shipping'}</h3>
    {pickup ? <><p>Meet at {item.pickup_station?.jurisdiction}{item.pickup_station?.city ? ` — ${item.pickup_station.city}` : ''}</p>{item.pickup_station?.notes && <p className="field-note">{item.pickup_station.notes}</p>}</>
      : item.shipped_at ? <><p>Shipped {new Date(item.shipped_at).toLocaleDateString()}</p>{item.tracking_number && <p><a href={item.tracking_url} target="_blank" rel="noreferrer">Track: {item.tracking_number}</a></p>}{item.tracking_status && item.tracking_status !== 'UNKNOWN' && <p className="field-note">Status: {item.tracking_status}</p>}</>
      : <p className="field-note">The seller hasn't shipped this yet.</p>}
    {status && <p>{status}</p>}
    {payoutLine && <p className="field-note">{payoutLine}</p>}
    {canOpen && status && <button type="button" className="text-button" onClick={() => onOpenMessages(item.conversation_id)}><MessageCircle size={16}/>Open in messages</button>}
    <p className="field-note">{released ? 'Payment released to the seller' : pickup ? 'We hold your payment until the handoff is complete' : 'We hold your payment until delivery is confirmed'}{item.insured ? ' · Insured' : ''}</p></div>;
}

function SoldItemCard({ sale, payout, session, onShipped, onRefundChanged, focusConversationId, onFocused, onOpenMessages }) {
  const [shipping, setShipping] = useState(false);
  const [needsParcel, setNeedsParcel] = useState(false);
  const [parcel, setParcel] = useState({ weight_oz: '', length_in: '', width_in: '', height_in: '' });
  const [rates, setRates] = useState(null), [ratesError, setRatesError] = useState('');
  const [busy, setBusy] = useState(false);
  const sellerPayoutLine = payout?.escrow_status === 'released' || sale.escrow_status === 'released' ? `Payment released${sale.funds_released_at ? ' ' + new Date(sale.funds_released_at).toLocaleDateString() : ''}`
    : payout?.has_open_dispute ? 'Payout paused while a refund request is open'
    : payout?.under_review ? 'Your payout is being reviewed by our team'
    : payout?.release_after ? `Payout available ${payoutDate(payout.release_after)}`
    : sale.fulfillment_method === 'pickup' ? 'Payment is held until you complete the handoff'
    : sale.shipped_at ? 'Payment is held until delivery is confirmed. Your payout date shows here after that' : null;
  // The listing already has package dimensions from when it was created, so this usually skips
  // straight to real rates — the manual form only appears as a fallback for older listings that
  // predate that requirement.
  async function startShipping() {
    setShipping(true); setBusy(true); setRatesError(''); setRates(null); setNeedsParcel(false);
    try { setRates(await service.getShippingRates(sale.id)); }
    catch (err) { if (/weight and size/.test(err.message)) setNeedsParcel(true); else setRatesError(err.message); }
    finally { setBusy(false); }
  }
  async function getRatesWithParcel(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setRatesError(''); setRates(null);
    try { setRates(await service.getShippingRates(sale.id, parcel)); setNeedsParcel(false); }
    catch (err) { setRatesError(err.message); } finally { setBusy(false); }
  }
  async function buyLabel(rateId) {
    setBusy(true); setRatesError('');
    try { const shipped = await service.buyShippingLabel(sale.id, rateId); onShipped({ ...sale, ...shipped }); setShipping(false); }
    catch (err) { setRatesError(err.message); } finally { setBusy(false); }
  }
  return <div className={`item-card static${sale.refund_status === 'pending' ? ' attention-glow attention-glow-blue' : ''}`}>
    <div className={`ended-photo${sale.escrow_status === 'refunded' ? ' has-stamp' : ''}`}><ItemArt category={sale.category} photo={sale.media?.[0]?.url}/>{sale.escrow_status === 'refunded' && <span className="lock-overlay ended-stamp"><img src="/brand/king-refunded-v4-384.webp" alt="Refunded" width="170" height="167"/></span>}</div>
    <div className="item-card-content">
      <div className="card-meta"><span>{sale.category}</span><span>SOLD {new Date(sale.created_at).toLocaleDateString()}</span></div>
      <h3>{sale.title}</h3>
      <div className="card-bottom"><strong>{money(sale.price_cents)}</strong></div>
      {sellerPayoutLine && <p className="field-note">{sellerPayoutLine}</p>}
      {sale.fulfillment_method === 'pickup' ? <>
          <p className="field-note">Meet at {sale.pickup_station?.jurisdiction}{sale.pickup_station?.city ? ` — ${sale.pickup_station.city}` : ''}</p>
          <p className="field-note">{payout?.handoff_verified_at ? `Handoff completed ${new Date(payout.handoff_verified_at).toLocaleDateString()}.` : payout?.has_open_dispute ? 'The buyer reported a problem, so this handoff is paused.' : payout?.inspection_accepted_at ? 'The buyer accepted the item. Enter their handoff code in messages.' : 'Waiting for the buyer to inspect the item. They will give you a code to enter in messages.'}</p>
          {sale.conversation_id && !payout?.handoff_verified_at && <button type="button" className="text-button" onClick={() => onOpenMessages(sale.conversation_id)}><MessageCircle size={16}/>Open in messages</button>}
        </>
      : sale.shipped_at ? <p className="field-note">Shipped · {sale.tracking_number ? <a href={sale.tracking_url} target="_blank" rel="noreferrer">Track {sale.tracking_number}</a> : 'Tracking pending'}{sale.label_url && <> · <a href={sale.label_url} target="_blank" rel="noreferrer">Print label</a></>}</p>
        : sale.escrow_status && sale.escrow_status !== 'held' ? null
        : !shipping ? (['pending', 'contested', 'partial_offered', 'return_required', 'accepted'].includes(sale.refund_status)
            ? <p className="field-note">Hold off shipping while the refund request below is open.</p>
            : <button type="button" className="text-button attention-glow" onClick={startShipping}><Package size={16}/>Ship now</button>)
        : needsParcel ? <form className="form-stack" onSubmit={getRatesWithParcel}>
            <p className="field-note">This listing predates saved package sizes — enter it once here.</p>
            <div className="form-row">
              <label>Weight (oz)<input type="number" min="1" required value={parcel.weight_oz} onChange={e => setParcel({ ...parcel, weight_oz: e.target.value })}/>{formatWeight(parcel.weight_oz) && <small className="weight-readout">= {formatWeight(parcel.weight_oz)}</small>}</label>
              <label>Length (in)<input type="number" min="1" required value={parcel.length_in} onChange={e => setParcel({ ...parcel, length_in: e.target.value })}/>{formatLength(parcel.length_in) && <small className="weight-readout">= {formatLength(parcel.length_in)}</small>}</label>
            </div>
            <div className="form-row">
              <label>Width (in)<input type="number" min="1" required value={parcel.width_in} onChange={e => setParcel({ ...parcel, width_in: e.target.value })}/>{formatLength(parcel.width_in) && <small className="weight-readout">= {formatLength(parcel.width_in)}</small>}</label>
              <label>Height (in)<input type="number" min="1" required value={parcel.height_in} onChange={e => setParcel({ ...parcel, height_in: e.target.value })}/>{formatLength(parcel.height_in) && <small className="weight-readout">= {formatLength(parcel.height_in)}</small>}</label>
            </div>
            {ratesError && <p role="alert" className="error">{ratesError}</p>}
            <button className="primary" disabled={busy}>{busy ? 'Checking rates…' : 'Get shipping rates'}</button>
            <button type="button" className="text-button" onClick={() => setShipping(false)}>Cancel</button>
          </form>
        : rates ? <div className="form-stack">
            {rates.some(rate => rate.affordable !== undefined) ? <>
              <p className="field-note">You offered free shipping, so you choose the service and the label cost comes out of your payout. Buy the label, then print it and attach it to the package.</p>
              {rates.map(rate => <button key={rate.rate_id} type="button" className="primary" disabled={busy || !rate.affordable} onClick={() => buyLabel(rate.rate_id)}>{busy ? 'Buying label…' : `${rate.provider} ${rate.servicelevel} — ${money(rate.amount_cents)} from your payout${rate.estimated_days ? ` · about ${rate.estimated_days}d` : ''}${rate.affordable ? '' : ' (more than this sale pays out)'}`}</button>)}
            </> : <>
              <p className="field-note">{rates.length === 1 ? 'Your buyer chose this shipping service and paid for it. Buy the label, then print it and attach it to the package.' : 'Buy the label for this order.'}</p>
              {rates.map(rate => <button key={rate.rate_id} type="button" className="primary" disabled={busy} onClick={() => buyLabel(rate.rate_id)}>{busy ? 'Buying label…' : `Buy label — ${rate.provider} ${rate.servicelevel}`}</button>)}
              {rates.length === 1 && <p className="field-note">{rates[0].estimated_days ? `About ${rates[0].estimated_days} day${rates[0].estimated_days === 1 ? '' : 's'} in transit. ` : ''}The label cost comes out of the shipping your buyer paid.</p>}
            </>}
            {ratesError && <p role="alert" className="error">{ratesError}</p>}
            <button type="button" className="text-button" onClick={() => setRates(null)}>Back</button>
          </div>
        : <p role="status" className="field-note">{busy ? 'Checking rates…' : ratesError || 'Could not get rates.'}</p>}
      <SellerRefundPanel sale={sale} onResolved={onRefundChanged}/>
      {sale.conversation_id && <button type="button" className="text-button message-buyer" onClick={() => onOpenMessages(sale.conversation_id)}><MessageCircle size={16}/>Message buyer{sale.message_count > 0 ? ` (${sale.message_count})` : ''}</button>}
    </div>
  </div>;
}

// A click that should open the page in place; a modified click (new tab, new window, download) is left to the browser, which is what makes these real links.
const isPlainClick = event => event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

function inboxSubtitle(c) {
  if (c.kind === 'direct') {
    if (c.status === 'pending') return c.incoming ? 'Message request' : 'Waiting for a reply';
    return c.status === 'declined' ? 'Not accepted' : 'Direct message';
  }
  const status = c.listing_status === 'sold' ? ' · Sold' : c.listing_status && c.listing_status !== 'active' ? ' · Unavailable' : '';
  return (c.role === 'seller' ? 'Buyer · ' : '') + (c.listing_title || 'Listing') + status;
}

function MessagesInbox({ onOpenProfile, inbox, session, service, focusConversationId, onFocused, selectedConversationId,
  onSelect, onOpenListing, onRead, onClear, purchases, sales, payoutByPurchase, actionLabels, onOrderChanged,
  onSignIn, onBrowse, openedListing }) {
  useEffect(() => {
    if (focusConversationId) { onSelect(focusConversationId); onFocused(); }
  }, [focusConversationId]);
  // Only the seller side of a managed listing has replies handled by Credabilia.
  const [dealer, setDealer] = useState(service.mode === 'live' ? 'loading' : 'regular');
  useEffect(() => {
    if (!session || service.mode !== 'live' || dealer !== 'loading') return;
    let active = true;
    service.myDealerHome().then(home => { if (active) setDealer(home ? 'managed' : 'regular'); })
      .catch(() => { if (active) setDealer('error'); });
    return () => { active = false; };
  }, [session?.user?.id, dealer, service]);

  // A buyer may reopen a cleared thread before it has a new message to put it back in the list.
  const fallback = openedListing?.owner === session?.user.id && openedListing?.id === selectedConversationId ? openedListing : null;
  const conversations = fallback && !inbox.rows.some(c => c.id === fallback.id) ? [fallback, ...inbox.rows] : inbox.rows;
  const selected = conversations.find(c => c.id === selectedConversationId);
  const bought = selected && purchases.find(p => p.conversation_id === selected.id);
  const sold = selected && sales.find(p => p.conversation_id === selected.id);
  const order = bought || sold;
  const payout = order && payoutByPurchase[bought ? bought.purchase_id : sold.id];
  const profile = selected?.counterparty_slug ? {
    href: profilePath(selected.counterparty_slug),
    onClick: event => { if (isPlainClick(event)) { event.preventDefault(); onOpenProfile(selected.counterparty_slug); } }
  } : null;
  const tools = selected && selected.kind === 'direct' && selected.counterparty_id && <>
    <ReportButton targetType="user" targetId={selected.counterparty_id} label="Report"/>
    <BlockSellerButton sellerId={selected.counterparty_id} noun="user"/>
  </>;
  const seller = selected?.kind !== 'direct' && selected?.role === 'seller';
  const managed = !seller || dealer === 'regular' ? null : dealer === 'managed' ? <DealerDmCard service={service}/>
    : dealer === 'loading' ? <p role="status">Checking seller settings…</p>
      : <p role="alert">Couldn’t load seller settings. <button type="button" className="text-button" onClick={() => setDealer('loading')}>Retry</button></p>;
  function answered(accept) {
    if (!accept) onSelect(null);
    inbox.update(list => accept ? list.map(c => c.id === selected.id ? { ...c, status: 'accepted' } : c)
      : list.filter(c => c.id !== selected.id));
  }
  function sent(message, id) {
    inbox.update(list => {
      const row = list.find(c => c.id === id) || selected;
      const accepted = row.kind === 'direct' && row.status === 'pending' && row.incoming;
      return [{ ...row, ...(accepted ? { status: 'accepted' } : {}), last_message_at: message.created_at,
        last_message_body: message.body, unread: false }, ...list.filter(c => c.id !== id)];
    });
  }
  const firstName = selected?.counterparty_name?.trim().split(/\s+/)[0];
  return <InboxLayout conversations={conversations} inbox={inbox} selected={selected} onSelect={onSelect}
    onSignIn={session ? null : onSignIn} onBrowse={onBrowse} subtitle={inboxSubtitle} actionLabels={actionLabels}
    profile={profile} tools={tools} onClear={() => onClear(selected.id)}
    canClear={!actionLabels.has(selected?.id) && (payout?.escrow_status || order?.escrow_status) !== 'held'}>
    {selected && <>
      {selected.kind === 'direct' && <DirectRequestBar key={selected.id} thread={selected} onAnswered={answered}/>}
      {order && <OrderActionCard key={selected.id} role={bought ? 'buyer' : 'seller'} order={order} payout={payout} service={service} onChanged={onOrderChanged}/>}
      <MessageThread key={selected.id} conversationId={selected.id} service={service} session={session}
        counterpartyLabel={selected.counterparty_name || (seller ? 'Buyer' : 'Seller')} forceOpen
        pinnedListing={selected.kind === 'direct' ? null : selected} onOpenListing={onOpenListing}
        latestAt={selected.last_message_at} onRead={() => onRead(selected.id)} onSent={sent}
        pickupStation={selected.pickup_enabled ? selected.pickup_station : null}
        locked={selected.kind === 'direct' ? directLockedNote(selected) : null} lockedCard={managed}
        placeholder={selected.kind === 'direct' && selected.status === 'pending' && selected.incoming
          ? 'Reply to accept and start chatting…' : firstName ? 'Message ' + firstName + '…' : 'Write a message…'}/>
    </>}
  </InboxLayout>;
}

// What a direct conversation says when you cannot write yet (waiting for the other person to accept, or they did not).
function directLockedNote(thread) {
  if (thread.status === 'pending' && !thread.incoming) return `Waiting for ${thread.counterparty_name} to accept your request. They need to accept before you can keep chatting.`;
  if (thread.status === 'declined' && !thread.incoming) return `${thread.counterparty_name} is not accepting messages from you.`;
  return null;
}

// A message request you received: accept it (or just reply), decline it, or decline and block the sender.
function DirectRequestBar({ thread, onAnswered }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (thread.status !== 'pending' || !thread.incoming) return null;
  async function answer(accept, block) {
    setBusy(true); setError('');
    try { await service.respondDirectRequest(thread.id, accept); if (block && thread.counterparty_id) await service.blockUser(thread.counterparty_id); onAnswered?.(accept); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box dm-request"><h3>{thread.counterparty_name} wants to message you</h3>
    <p className="field-note">This is their one message until you accept. Accept to start chatting, or just reply. Decline and they cannot send you another request.</p>
    <div className="dm-request-actions"><button type="button" className="primary compact" onClick={() => answer(true)} disabled={busy}>Accept</button><button type="button" className="text-button" onClick={() => answer(false)} disabled={busy}>Decline</button><button type="button" className="text-button" onClick={() => answer(false, true)} disabled={busy}>Decline and block</button></div>
    {error && <p role="alert" className="error">{error}</p>}</div>;
}

// The Message button on someone's profile: the first message is a request they have to accept.
function MessageMemberButton({ store, onStarted }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const problem = text.trim() ? messageProblem(text.trim()) : null;
  async function send(event) {
    event.preventDefault(); if (busy || problem || !text.trim()) return;
    setBusy(true); setError('');
    try { const result = await service.startDirectThread(store.id, text.trim()); setOpen(false); setText(''); onStarted(result.thread_id, result.status); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="primary compact" onClick={() => setOpen(true)}><MessageCircle size={15}/>Message</button>
    {open && <Modal title={`Message ${store.display_name}`} onClose={() => setOpen(false)}>
      <form className="form-stack" onSubmit={send} data-clarity-mask="True">
        <p className="field-note">Your first message is a request. {store.display_name} has to accept before you can keep chatting, so make it a good hello.</p>
        <label>Your message<textarea value={text} onChange={event => setText(event.target.value)} rows={4} maxLength={FIRST_MESSAGE_MAX} placeholder="Hi! I saw your collection and…" disabled={busy}/></label>
        <p className="field-note">{text.length}/{FIRST_MESSAGE_MAX} · {MESSAGE_RULES_NOTE}</p>
        {problem && <p role="alert" className="error">{problem}</p>}
        {error && <p role="alert" className="error">{error}</p>}
        <button className="primary" disabled={busy || !!problem || !text.trim()}>{busy ? 'Sending…' : 'Send request'}</button>
      </form></Modal>}
  </>;
}

// Account > Privacy: who may start a new conversation with you from your profile (messages about your listings always work).
function MessagePrivacy({ profile, onChanged }) {
  const [value, setValue] = useState(profile?.dm_setting || 'everyone'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, flashSaved] = useSavedFlash();
  async function choose(next) {
    setBusy(true); setError('');
    try { await service.setDmSetting(next); setValue(next); flashSaved(); onChanged?.(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box"><h3>Who can message you</h3>
    <p className="field-note">This is about starting a new conversation from your profile. Buyers can always message you about your listings.</p>
    <div role="radiogroup" aria-label="Who can message you" className="dm-settings">{DM_SETTINGS.map(option => <label key={option.value} className="dm-setting"><input type="radio" name="dm-setting" checked={value === option.value} onChange={() => choose(option.value)} disabled={busy}/><span><strong>{option.label}</strong><em>{option.note}</em></span></label>)}</div>
    {saved && <p role="status" className="field-note">Saved.</p>}{error && <p role="alert" className="error">{error}</p>}</div>;
}

function NotificationSettings() {
  const [status, setStatus] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => { service.pushSubscriptionStatus().then(setStatus).catch(() => setStatus({ supported: false, subscribed: false })); }, []);
  async function toggle() {
    setBusy(true); setError('');
    try {
      if (status.subscribed) { await service.disableNotifications(); setStatus({ ...status, subscribed: false }); }
      else { await service.enableNotifications(); setStatus({ ...status, subscribed: true }); }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (!status || !status.supported) return null;
  return <div className="evidence-box"><h3>Notifications</h3>
    {status.subscribed && <p className="saved-note" role="status"><Check size={15} aria-hidden="true"/>Notifications are on for this device</p>}
    <p className="field-note">{status.subscribed ? 'You’ll get a notification here for messages, sales, shipping, bids and refunds.' : 'Get a notification on this device for messages, sales, shipping, bids and refunds.'}</p>
    {status.blocked && !status.subscribed && <p className="field-note">Notifications are turned off for Credabilia in your phone’s Settings. Turn them on there first.</p>}
    {error && <p role="alert" className="error">{error}</p>}
    <button type="button" className="text-button" onClick={toggle} disabled={busy}>{busy ? 'Working…' : status.subscribed ? 'Turn off notifications' : 'Enable notifications'}</button>
  </div>;
}

// Opt-in only (checkbox defaults unchecked) -- carrier/TCPA compliance requires explicit consent,
// not a pre-checked box. The consent copy here is also what gets screenshotted/linked for
// Twilio's toll-free verification as "documentation of how users opt in to messaging".
function SmsNotificationSettings({ profile }) {
  const [phone, setPhone] = useState(profile?.phone_number || '');
  const [optIn, setOptIn] = useState(!!profile?.sms_opt_in);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [saved, setSaved] = useState(false);
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError(''); setSaved(false);
    try { await service.updateSmsPreferences(phone, optIn); setSaved(true); setTimeout(() => setSaved(false), 2000); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box"><h3>Text message alerts</h3>
    <p className="field-note">Get a text when a buyer wants to purchase your item, when you win or get outbid on an auction, or when a seller confirms your order.</p>
    <form className="form-stack" onSubmit={submit}>
      <label>Phone number<input type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+1 555 555 5555" disabled={busy} required={optIn}/></label>
      <label className="certificate-confirm"><input type="checkbox" checked={optIn} onChange={event => setOptIn(event.target.checked)} disabled={busy}/>Text me about my orders and bids. Message frequency varies. Msg &amp; data rates may apply. Reply STOP to opt out, HELP for help.</label>
      {error && <p role="alert" className="error">{error}</p>}
      <SaveButton saving={busy} saved={saved}>Save</SaveButton>
    </form>
  </div>;
}

function AdminDisputeRow({ request, onResolve }) {
  const [amount, setAmount] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [evidence, setEvidence] = useState(null);
  useEffect(() => { service.adminPurchaseEvidence(request.purchase_id).then(setEvidence).catch(() => {}); }, [request.purchase_id]);
  async function act(action) {
    setBusy(true); setError('');
    const cents = action === 'partial' ? Math.round(parseFloat(amount) * 100) : undefined;
    try { await onResolve(request.id, action === 'partial' ? 'approve' : action, cents, note); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box">
    <div className="admin-row-head"><span>{request.title} · {money(request.price_cents)}</span><span>{request.status}</span></div>
    <p><strong>{request.buyer_name}</strong> (buyer) vs <strong>{request.seller_name}</strong> (seller)</p>
    <p>{request.reason}</p>
    {request.seller_response && <p className="field-note">Seller said: {request.seller_response}</p>}
    {evidence?.inspection_accepted_at && <p className="field-note">Buyer inspected and accepted on {new Date(evidence.inspection_accepted_at).toLocaleString()} (confirmed: {Object.keys(evidence.inspection_checks || {}).map(key => ({ certificate_matches: 'certificate number', matches_photos: 'matches photos', signature_ok: 'signature' }[key] || key)).join(', ')}).</p>}
    {evidence?.inspection_issue && <p className="field-note">Problem reported at the pickup inspection: {evidence.inspection_issue}</p>}
    {evidence && <p className="field-note">{evidence.fulfillment_method === 'pickup'
      ? (evidence.handoff_verified_at ? `Pickup handoff code was verified ${new Date(evidence.handoff_verified_at).toLocaleString()}.` : 'Pickup handoff code was never entered.')
      : [evidence.shipped_at ? `Shipped ${new Date(evidence.shipped_at).toLocaleDateString()}` : 'Not shipped', evidence.tracking_status ? `tracking ${evidence.tracking_status}` : null, evidence.delivered_at ? `delivered ${new Date(evidence.delivered_at).toLocaleDateString()}` : null].filter(Boolean).join(' · ')}</p>}
    {request.status === 'accepted' ? <p role="status" className="field-note">Refund approved — it is being issued to the buyer now.</p> : <>
    <label>Refund amount — leave blank to refund everything the buyer paid (item, shipping and tax). For a partial refund, enter an amount under the {money(request.price_cents)} item price; tax is refunded in proportion, shipping is not.<input type="number" min="0.01" step="0.01" value={amount} onChange={event => setAmount(event.target.value)} disabled={busy} placeholder="Everything the buyer paid"/></label>
    <label>Note (optional, kept on the record)<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={2000} disabled={busy}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-row">
      <button type="button" className="primary" disabled={busy} onClick={() => act(amount ? 'partial' : 'approve')}>{busy ? 'Working…' : 'Approve refund'}</button>
      <button type="button" className="text-button danger-button" disabled={busy} onClick={() => act('deny')}>Deny</button>
    </div>
    </>}
  </div>;
}

function AdminDisputes() {
  const [list, setList] = useState(undefined), [error, setError] = useState('');
  function load() { service.adminListRefundRequests().then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  const [notice, setNotice] = useState('');
  // Approving queues the Stripe refund (it is issued a few seconds later), so say so and look again once it has had time to finish.
  async function resolve(id, action, amountCents, note) {
    await service.adminResolveRefundRequest(id, action, amountCents, note);
    setNotice(action === 'deny' ? 'Denied. The buyer and the seller have both been emailed.' : 'Approved. The refund is being sent to the buyer’s card now, and the buyer and the seller are being emailed.');
    load(); setTimeout(load, 5000); setTimeout(load, 12000);
  }
  if (error) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading disputes…</p>;
  const open = list.filter(r => !['refunded', 'denied'].includes(r.status));
  return <>
    {notice && <p role="status" className="field-note">{notice}</p>}
    {!open.length ? <p className="field-note">No open disputes.</p> : <div className="admin-list">{open.map(r => <AdminDisputeRow key={r.id} request={r} onResolve={resolve}/>)}</div>}
  </>;
}

function AdminReportRow({ report, onResolve }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function act(status, removeListing) {
    setBusy(true); setError('');
    try { await onResolve(report.id, status, note, removeListing); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box">
    <div className="admin-row-head"><span>{report.target_type} · reported by {report.reporter_name}</span><span>{report.status}</span></div>
    <p><strong>{report.reason}</strong></p>
    {report.details && <p className="field-note">{report.details}</p>}
    {report.listing && <div className="field-note">
      <p><strong>{report.listing.title}</strong> · {money(report.listing.price_cents)} · {report.listing.status}{report.listing.category ? ' · ' + report.listing.category : ''}</p>
      <p>Seller: {report.listing.seller_slug ? <a href={'/' + report.listing.seller_slug} target="_blank" rel="noopener noreferrer">{report.listing.seller_name}</a> : report.listing.seller_name} · <a href={'/item/' + report.listing.id} target="_blank" rel="noopener noreferrer">Open listing ↗</a></p>
    </div>}
    {report.target_type === 'listing' && !report.listing && <p className="field-note">This listing no longer exists.</p>}
    {report.member && <p className="field-note">Member: {report.member.slug ? <a href={'/' + report.member.slug} target="_blank" rel="noopener noreferrer">{report.member.name}</a> : report.member.name}{report.member.banned ? ' · banned' : ''}{report.member.deleted ? ' · deleted' : ''}</p>}
    {report.target_type === 'user' && !report.member && <p className="field-note">This member no longer exists.</p>}
    {report.direct_messages?.length > 0 && <div className="field-note"><p><strong>Direct messages between them</strong> (shared by the reporter, latest 20):</p>{report.direct_messages.map((m, i) => <p key={i}><em>{m.from === 'reporter' ? 'Reporter' : 'Reported member'}:</em> {m.body}</p>)}</div>}
    {report.message && <div className="field-note">
      <p>“{report.message.body}”</p>
      <p>Sent by {report.message.sender_name} · {new Date(report.message.sent_at).toLocaleString()} · about <a href={'/item/' + report.message.listing_id} target="_blank" rel="noopener noreferrer">{report.message.listing_title} ↗</a></p>
    </div>}
    {report.target_type === 'message' && !report.message && <p className="field-note">This message no longer exists.</p>}
    {report.review && <div className="field-note"><p><RatingStars value={report.review.rating} size={14}/> {report.review.comment || <em>No comment.</em>}</p><p>By {report.review.reviewer_name} about {report.review.seller_name}{report.review.item_title ? ` · ${report.review.item_title}` : ''}{report.review.hidden ? ' · already hidden' : ''}</p></div>}
    <label>Note (optional)<textarea value={note} onChange={event => setNote(event.target.value)} rows={2} maxLength={2000} disabled={busy}/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="form-row">
      <button type="button" className="text-button danger-button" disabled={busy} onClick={() => act('resolved', report.target_type === 'listing' || report.target_type === 'review')}>{report.target_type === 'listing' ? 'Remove listing' : report.target_type === 'review' ? 'Hide review' : 'Resolve'}</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => act('dismissed', false)}>Dismiss</button>
    </div>
  </div>;
}

function AdminReports() {
  const [list, setList] = useState(undefined), [error, setError] = useState('');
  function load() { service.adminListReports('open').then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  async function resolve(id, status, note, removeListing) { await service.adminResolveReport(id, status, note, removeListing); load(); }
  if (error) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading reports…</p>;
  if (!list.length) return <p className="field-note">No open reports.</p>;
  return <div className="admin-list">{list.map(r => <AdminReportRow key={r.id} report={r} onResolve={resolve}/>)}</div>;
}

// The weekly SEO review: this week against last week from Google Search Console, what to fix first, and which listings are too thin to rank.
function AdminSeo() {
  const [report, setReport] = useState(undefined), [error, setError] = useState(''), [refreshed, setRefreshed] = useState(0);
  useEffect(() => { service.adminSeoReport().then(setReport).catch(err => refreshed || setError(err.message)); }, [refreshed]);
  if (error) return <p role="alert" className="error">{error}</p>;
  if (report === undefined) return <p role="status">Loading the SEO report…</p>;
  const { sync, last_7_days: now, previous_7_days: before } = report;
  const change = (a, b) => (b ? `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}% vs the week before` : 'first week of data');
  const list = (rows, line) => rows.length ? <ul className="field-note seo-list">{rows.map((row, i) => <li key={i}>{line(row)}</li>)}</ul> : <p className="field-note">Nothing here yet.</p>;
  const path = url => String(url).replace('https://credabilia.com', '') || '/';
  return <div className="form-stack">
    <div className="evidence-box"><h3>Search Console data</h3>
      {!sync ? <p className="field-note">Waiting for the first sync. It runs daily once Google access is connected.</p>
        : sync.status === 'ok' ? <p className="field-note saved-note"><Check size={15} aria-hidden="true"/>Last sync {new Date(sync.ran_at).toLocaleString()} · {sync.rows_saved} rows · data through {report.newest_day}</p>
        : sync.status === 'not_configured' ? <p className="field-note">Google access is not connected yet, so there is no data. Add the Search Console service account to turn this on.</p>
        : <p role="alert" className="error">The last sync failed: {sync.note}</p>}
      <SeoRefresh service={service} onDone={() => setRefreshed(n => n + 1)}/>
    </div>
    {now && <div className="stat-grid">
      <div className="evidence-box"><span className="field-note">Clicks, last 7 days</span><strong>{now.clicks}</strong><span className="field-note">{change(now.clicks, before?.clicks)}</span></div>
      <div className="evidence-box"><span className="field-note">Views in search</span><strong>{now.impressions}</strong><span className="field-note">{change(now.impressions, before?.impressions)}</span></div>
      <div className="evidence-box"><span className="field-note">Average position</span><strong>{now.position ?? '–'}</strong><span className="field-note">Lower is better · averaged across search results</span></div>
    </div>}
    <SeoBrief service={service} report={report} refreshed={refreshed}/>
    <SeoAutopilot service={service} refreshed={refreshed}/>
    <div className="evidence-box"><h3>Pages seen without a click</h3><p className="field-note">Whole pages with at least 20 impressions and no clicks in 28 days, across all searches.</p>{list(report.no_clicks || [], r => <>{path(r.page)} · {r.impressions} impressions · position {r.avg_position}</>)}</div>
    <div className="evidence-box"><h3>Search phrases with low click rates</h3><p className="field-note">One phrase on one page, with at least 20 impressions, under 2% clicks and average position 15 or better in 28 days.</p>{list(report.low_ctr, r => <>{path(r.page)} · “{r.query}” · {r.impressions} impressions, {r.clicks} clicks, position {r.avg_position}</>)}</div>
    <div className="evidence-box"><h3>Within reach</h3><p className="field-note">Phrases in positions 8–20 with at least 10 impressions over 28 days.</p>{list(report.striking_distance, r => <>{path(r.page)} · “{r.query}” · position {r.avg_position}, {r.impressions} impressions</>)}</div>
    <div className="evidence-box"><h3>Top search phrases · 28 days</h3>{list(report.top_queries, r => <>“{r.query}” · {r.clicks} clicks, {r.impressions} impressions, position {r.avg_position}</>)}</div>
    <div className="evidence-box"><h3>Listing details to review</h3>{list(report.listing_issues, l => <><a href={`/item/${l.id}`} target="_blank" rel="noreferrer">{l.title}</a> · {l.issues.join(', ')}</>)}</div>
  </div>;
}

function AdminSupportThread({ userId, onClosed }) {
  const [messages, setMessages] = useState(undefined), [body, setBody] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  function load() { service.adminGetSupportThread(userId).then(setMessages).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, [userId]);
  async function submit(event) {
    event.preventDefault(); if (busy || !body.trim()) return;
    setBusy(true); setError('');
    try { await service.adminReplyToSupport(userId, body); setBody(''); load(); onClosed(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="evidence-box">
    <div className="support-thread">
      {messages === undefined ? <p role="status" className="field-note">Loading…</p>
        : messages.map(message => <div key={message.id} className="support-message"><div className="recorded"><div><strong>{message.role === 'user' ? 'Member' : message.role === 'operator' ? 'Credabilia Team' : 'King Credion'}{message.kind === 'bug' && message.role === 'user' ? ' · BUG REPORT' : ''}</strong><p>{message.body}</p>{message.page_url && <p className="field-note">Page: {message.page_url}</p>}{message.user_agent && <p className="field-note">Browser: {message.user_agent}</p>}</div></div></div>)}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    <form className="form-row" onSubmit={submit}>
      <label>Reply<textarea value={body} onChange={event => setBody(event.target.value)} rows={2} maxLength={4000} disabled={busy}/></label>
      <button className="primary" disabled={busy || !body.trim()}>{busy ? 'Sending…' : 'Reply'}</button>
    </form>
  </div>;
}

function AdminSupport() {
  const [list, setList] = useState(undefined), [error, setError] = useState(''), [openUserId, setOpenUserId] = useState(null);
  function load() { service.adminListSupportConversations().then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  if (error) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading conversations…</p>;
  if (!list.length) return <p className="field-note">No support conversations yet.</p>;
  return <div className="admin-list">{list.map(c => <div key={c.user_id} className="evidence-box">
    <div className="admin-row-head"><span>{c.display_name}{c.has_bug ? ' · BUG REPORT' : ''}</span><span>{new Date(c.last_created_at).toLocaleString()}</span></div>
    <p className="field-note">{c.last_body}</p>
    <button type="button" className="text-button" onClick={() => setOpenUserId(openUserId === c.user_id ? null : c.user_id)}>{openUserId === c.user_id ? 'Hide thread' : 'Open thread'}</button>
    {openUserId === c.user_id && <AdminSupportThread userId={c.user_id} onClosed={load}/>}
  </div>)}</div>;
}

function AdminMemberActions({ member, flag, onChanged }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [banning, setBanning] = useState(false), [reason, setReason] = useState('');
  async function run(action) {
    setBusy(true); setError('');
    try { await action(); setBanning(false); setReason(''); onChanged(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="form-stack">
    {flag?.banned_at && <p className="error">Banned {new Date(flag.banned_at).toLocaleDateString()}{flag.ban_reason ? ` — ${flag.ban_reason}` : ''}</p>}
    {flag?.payout_review && !flag?.banned_at && <p className="field-note">Payouts are on hold for review.</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {banning && <form className="form-stack" onSubmit={event => { event.preventDefault(); if (!busy && reason.trim()) run(() => service.adminBanUser(member.id, reason)); }}>
      <label>Reason for the ban<textarea value={reason} onChange={event => setReason(event.target.value)} rows={2} maxLength={500} required/></label>
      <p className="field-note">This signs them out, takes their listings down, freezes their payouts and blocks the cards and bank accounts they used.</p>
      <div className="submit-row"><button className="primary" disabled={busy || !reason.trim()}>{busy ? 'Banning…' : 'Ban this member'}</button><button type="button" className="text-button" onClick={() => setBanning(false)}>Cancel</button></div>
    </form>}
    {!banning && <div className="submit-row">
      {flag?.banned_at
        ? <button type="button" className="text-button" disabled={busy} onClick={() => run(() => service.adminUnbanUser(member.id))}>Lift ban</button>
        : <>
            <button type="button" className="text-button" disabled={busy} onClick={() => run(() => service.adminSetPayoutReview(member.id, !flag?.payout_review))}>{flag?.payout_review ? 'Clear payout hold' : 'Hold payouts for review'}</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => setBanning(true)}>Ban…</button>
          </>}
    </div>}
  </div>;
}

function AdminUsers() {
  const [search, setSearch] = useState(''), [list, setList] = useState(undefined), [error, setError] = useState(''), [flags, setFlags] = useState([]);
  const loadFlags = () => service.adminMemberFlags().then(setFlags).catch(() => {});
  useEffect(() => { const timer = setTimeout(() => { service.adminListUsers(search || null).then(setList).catch(err => setError(err.message)); }, 250); return () => clearTimeout(timer); }, [search]);
  useEffect(() => { loadFlags(); }, []);
  const flagFor = id => flags.find(f => f.user_id === id);
  return <div className="form-stack">
    <label>Search by name or email<input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search members…"/></label>
    {error && <p role="alert" className="error">{error}</p>}
    {list === undefined ? <p role="status">Loading members…</p> : <div className="admin-list">{list.map(u => <div key={u.id} className="evidence-box">
      <div className="admin-row-head"><span>{u.display_name}</span><span>Joined {new Date(u.created_at).toLocaleDateString()}</span></div>
      <p className="field-note">{u.email}</p>
      <p className="field-note">{u.listing_count} listings · {u.sales_count} sales · {u.purchase_count} purchases</p>
      <AdminMemberActions member={u} flag={flagFor(u.id)} onChanged={loadFlags}/>
    </div>)}</div>}
  </div>;
}

function AdminSignatureLibrary() {
  const [view, setView] = useState('awaiting');
  const [list, setList] = useState(undefined), [subjects, setSubjects] = useState([]), [error, setError] = useState(''), [busyId, setBusyId] = useState(null);
  const [choice, setChoice] = useState({}), [newNames, setNewNames] = useState({});
  function load() {
    setError('');
    const profiles = service.adminListSignatureSubjects().then(setSubjects);
    if (view === 'profiles') { profiles.catch(err => setError(err.message)); return; }
    Promise.all([service.adminListSignatureReferences(view === 'awaiting' ? 'self_reported' : 'operator_curated'), profiles])
      .then(([items]) => { setList(items); setChoice({}); setNewNames({}); }).catch(err => setError(err.message));
  }
  useEffect(() => { setList(undefined); load(); }, [view]);
  async function run(id, action) { setBusyId(id); setError(''); try { await action(); load(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  // Which profile this signature will be filed under: the one it already matched, else the closest suggestion, else a new profile.
  const choiceOf = ref => choice[ref.id] ?? ref.subject_id ?? ref.suggestions?.[0]?.id ?? 'new';
  const newNameOf = ref => newNames[ref.id] ?? ref.submitted_name ?? ref.subject_name;
  const approve = (ref, certificateBacked) => run(ref.id, () => choiceOf(ref) === 'new'
    ? service.adminPromoteSignatureReference(ref.id, newNameOf(ref).trim(), null, certificateBacked)
    : service.adminPromoteSignatureReference(ref.id, null, choiceOf(ref), certificateBacked));
  const move = ref => run(ref.id, () => choiceOf(ref) === 'new' ? service.adminRenameSignatureReference(ref.id, newNameOf(ref).trim()) : service.adminAssignSignatureReference(ref.id, choiceOf(ref)));
  const discard = id => run(id, () => service.adminDiscardSignatureReference(id));
  const tabs = [['awaiting', 'Awaiting review'], ['curated', 'Approved library'], ['profiles', 'Profiles']];
  return <div className="form-stack">
    <p className="field-note">Every signature with a “signed by” name is captured here. Each one is filed under a signature profile for that person, so all of their signatures sit together however the seller spelled the name. Only approved ones are used for comparisons, and certificate-backed ones are shown to the AI first.</p>
    <div className="categories" role="group" aria-label="Signature library view">
      {tabs.map(([key, label]) => <button key={key} aria-pressed={view === key} className={view === key ? 'active' : ''} onClick={() => setView(key)}>{label}</button>)}
    </div>
    {error && <p role="alert" className="error">{error}</p>}
    {view === 'profiles' ? <AdminSignatureProfiles subjects={subjects} reload={load} setError={setError}/>
      : list === undefined ? <p role="status">Loading…</p>
      : !list.length ? <p className="field-note">{view === 'awaiting' ? 'No signatures awaiting review.' : 'No approved signatures yet.'}</p>
      : <div className="items-grid admin-library-grid">{list.map(ref => {
          const busy = busyId === ref.id, suggested = ref.subject_id ? [] : (ref.suggestions || []);
          return <div key={ref.id} className="item-card evidence-box">
            {ref.url ? <img src={ref.url} alt={`Signature for ${ref.subject_name}`} className="admin-signature-photo"/> : <p className="field-note">Photo unavailable</p>}
            <p className="field-note">Seller typed: <strong>{ref.submitted_name}</strong></p>
            {view === 'curated' && <p className="field-note">{ref.provenance === 'authenticated' ? 'Certificate-backed' : 'Approved'} · filed under <strong>{ref.subject_name}</strong></p>}
            {view === 'awaiting' && (ref.subject_id ? <p className="field-note">Matched to the profile <strong>{ref.subject_name}</strong> automatically.</p> : <p className="field-note">No profile matches that spelling{suggested.length ? ' — closest profiles are listed first.' : ' yet.'}</p>)}
            <label>{view === 'awaiting' ? 'File under' : 'Move to'}
              <select value={choiceOf(ref)} disabled={busy} onChange={event => setChoice(current => ({ ...current, [ref.id]: event.target.value }))}>
                {!!suggested.length && <optgroup label="Suggested">{suggested.map(s => <option key={'s' + s.id} value={s.id}>{s.name}</option>)}</optgroup>}
                <optgroup label="All profiles">{subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>
                <option value="new">＋ New profile…</option>
              </select>
            </label>
            {choiceOf(ref) === 'new' && <label>New profile name<input type="text" value={newNameOf(ref)} maxLength={120} disabled={busy} onChange={event => setNewNames(current => ({ ...current, [ref.id]: event.target.value }))}/></label>}
            {choiceOf(ref) !== 'new' && view === 'awaiting' && choiceOf(ref) !== ref.subject_id && <p className="field-note">“{ref.submitted_name}” will be remembered as another name for that profile.</p>}
            <p className="field-note">From "{ref.listing_title}"</p>
            {ref.certificate && <p className="field-note">Listing's certificate: {[ref.certificate.company || ref.certificate.issuer, ref.certificate.number && '#' + ref.certificate.number].filter(Boolean).join(' ')} (self-reported)</p>}
            {ref.description && <p className="field-note clamp-note" title={ref.description}>{ref.description}</p>}
            <div className="form-row">
              {view === 'awaiting' && <button type="button" className="text-button" disabled={busy || (choiceOf(ref) === 'new' && !newNameOf(ref).trim())} onClick={() => approve(ref, false)}>{busy ? 'Saving…' : 'Approve'}</button>}
              {view === 'awaiting' && ref.certificate && <button type="button" className="text-button" disabled={busy || (choiceOf(ref) === 'new' && !newNameOf(ref).trim())} onClick={() => approve(ref, true)}>Approve as certificate-backed</button>}
              {view === 'curated' && (choiceOf(ref) !== ref.subject_id) && <button type="button" className="text-button" disabled={busy || (choiceOf(ref) === 'new' && !newNameOf(ref).trim())} onClick={() => move(ref)}>{busy ? 'Saving…' : 'Save'}</button>}
              <button type="button" className="text-button danger-button" disabled={busy} onClick={() => discard(ref.id)}>{busy ? 'Working…' : 'Discard'}</button>
            </div>
          </div>;
        })}</div>}
  </div>;
}

// One card per person: how many signatures are filed under them, the other spellings that file to them, and tools to tidy up.
function AdminSignatureProfiles({ subjects, reload, setError }) {
  const [names, setNames] = useState({}), [mergeInto, setMergeInto] = useState({}), [busyId, setBusyId] = useState(null);
  async function run(id, action) { setBusyId(id); setError(''); try { await action(); setNames({}); setMergeInto({}); reload(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  if (!subjects.length) return <p className="field-note">No profiles yet. They are created as signatures are approved.</p>;
  const ordered = [...subjects].sort((x, y) => ((y.merge_suggestions || []).length > 0) - ((x.merge_suggestions || []).length > 0));
  return <div className="items-grid admin-library-grid">{ordered.map(profile => {
    const busy = busyId === profile.id, suggestions = profile.merge_suggestions || [], target = subjects.find(other => other.id === mergeInto[profile.id]);
    const mergeInto_ = other => { if (window.confirm(`Merge “${profile.name}” into “${other.name}”? Their signatures move to “${other.name}” and “${profile.name}” becomes another spelling.`)) run(profile.id, () => service.adminMergeSignatureSubjects(profile.id, other.id)); };
    return <div key={profile.id} className="item-card evidence-box">
      <label>Profile name<input type="text" value={names[profile.id] ?? profile.name} maxLength={120} disabled={busy} onChange={event => setNames(current => ({ ...current, [profile.id]: event.target.value }))}/></label>
      {names[profile.id] !== undefined && names[profile.id].trim() && names[profile.id].trim() !== profile.name && <button type="button" className="text-button" disabled={busy} onClick={() => run(profile.id, () => service.adminRenameSignatureSubject(profile.id, names[profile.id].trim()))}>Save name</button>}
      <p className="field-note">{profile.authenticated} certificate-backed · {profile.curated} approved · {profile.pending} awaiting review</p>
      {!!suggestions.length && <div className="merge-suggestion" role="group" aria-label={`Possible duplicates of ${profile.name}`}><p className="field-note"><strong>Possible duplicate</strong> — might be the same person as:</p>{suggestions.map(other => <button key={other.id} type="button" className="text-button" disabled={busy} onClick={() => mergeInto_(other)}>Merge into {other.name} ({other.signatures} signature{other.signatures === 1 ? '' : 's'})</button>)}</div>}
      {!!profile.aliases?.length && <p className="field-note">Also filed here from: {profile.aliases.map(alias => <span key={alias}>“{alias}” <button type="button" className="text-button" aria-label={`Remove the spelling ${alias}`} disabled={busy} onClick={() => run(profile.id, () => service.adminRemoveSignatureAlias(profile.id, alias))}>×</button> </span>)}</p>}
      {subjects.length > 1 && <label>Same person as another profile?
        <select value={mergeInto[profile.id] || ''} disabled={busy} onChange={event => setMergeInto(current => ({ ...current, [profile.id]: event.target.value }))}>
          <option value="">Merge into…</option>
          {subjects.filter(other => other.id !== profile.id).map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
        </select>
      </label>}
      {target && <button type="button" className="text-button danger-button" disabled={busy} onClick={() => { if (window.confirm(`Merge “${profile.name}” into “${target.name}”? Their signatures move to “${target.name}” and “${profile.name}” becomes another spelling.`)) run(profile.id, () => service.adminMergeSignatureSubjects(profile.id, target.id)); }}>{busy ? 'Merging…' : `Merge into ${target.name}`}</button>}
    </div>;
  })}</div>;
}

// "Signed by" box with suggestions from the existing signature profiles, so sellers pick an existing spelling instead of inventing a new one.
// Apple's sign-in button follows their rules: the Apple logo, "Continue with Apple", black (white text). Hidden until Supabase's Apple provider is set up.
const APPLE_SIGNIN_ENABLED = import.meta.env?.VITE_APPLE_SIGNIN_ENABLED === 'true';
function AppleLogo() { return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>; }

function SignedByInput({ defaultValue = '', required = false, onCommit }) {
  const [options, setOptions] = useState([]), timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  function onInput(event) {
    const value = event.target.value;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { service.searchSignatureSubjects(value).then(setOptions).catch(() => setOptions([])); }, 250);
  }
  return <><input name="attribute:subject" list="signed-by-suggestions" defaultValue={defaultValue} onInput={onInput} placeholder="e.g. Mike Tyson" maxLength={120} autoComplete="off" required={required} onBlur={onCommit}/><datalist id="signed-by-suggestions">{options.map(name => <option key={name} value={name}/>)}</datalist></>;
}

function AdminListingReview() {
  const [list, setList] = useState(undefined), [error, setError] = useState(''), [busyId, setBusyId] = useState(null), [reasonDraft, setReasonDraft] = useState({});
  function load() { service.adminListNeedsReviewListings().then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  async function approve(id) { setBusyId(id); setError(''); try { await service.adminApproveListing(id); load(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  async function reject(id) { setBusyId(id); setError(''); try { await service.adminRejectListing(id, reasonDraft[id]); load(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  if (error) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading…</p>;
  if (!list.length) return <p className="field-note">Nothing pending review.</p>;
  return <div className="items-grid">{list.map(item => <div key={item.id} className="item-card evidence-box">
    {item.media?.some(asset=>asset.url) ? <div className="review-photos"><div>{item.media.filter(asset=>asset.url).map(asset => <a key={asset.path} href={asset.url} target="_blank" rel="noopener noreferrer"><img src={asset.url} alt={`${asset.kind} photo for ${item.title}`}/></a>)}</div></div> : <p className="field-note">Photos unavailable</p>}
    <p><strong>{item.title}</strong></p>
    <p className="field-note">By {item.seller_name} · {item.category}</p>
    <p className="review-text">{item.description}</p>
    <p className="field-note">AI flagged: {item.needs_review_reason || 'No reason given.'}</p>
    <div className="form-row">
      <button type="button" className="text-button" disabled={busyId === item.id} onClick={() => approve(item.id)}>{busyId === item.id ? 'Approving…' : 'Approve'}</button>
      <button type="button" className="text-button danger-button" disabled={busyId === item.id} onClick={() => reject(item.id)}>{busyId === item.id ? 'Rejecting…' : 'Reject'}</button>
    </div>
    <label>Rejection note <span className="optional">optional</span><input value={reasonDraft[item.id] || ''} onChange={event => setReasonDraft(d => ({ ...d, [item.id]: event.target.value }))} maxLength={300}/></label>
  </div>)}</div>;
}

const RISK_FLAG_LABELS = { high_value: 'High value', no_certificate: 'No certificate', cert_unchecked: 'Certificate not checked', signed_unverified: 'Signed, unverified', new_seller: 'New seller', new_buyer_high_value: 'New buyer, high value', no_seller_attestation: 'No seller statement', cert_no_record: 'Certificate has no number or record', cert_number_reused: 'Certificate number used on another listing' };

// Orders worth a second look: risky checkouts, held orders and card chargebacks, with private operator notes (never shown to buyers or sellers).
function AdminOrderRisk() {
  const [list, setList] = useState(undefined), [error, setError] = useState(''), [notes, setNotes] = useState({}), [busyId, setBusyId] = useState(null);
  function load() { service.adminOrderRiskQueue().then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  async function run(id, action) { setBusyId(id); setError(''); try { await action(); load(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  if (error && list === undefined) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading orders…</p>;
  if (!list.length) return <p className="field-note">No orders need a second look.</p>;
  return <div className="admin-list">
    {error && <p role="alert" className="error">{error}</p>}
    {list.map(order => <div key={order.purchase_id} className="evidence-box">
      <div className="admin-row-head"><span><strong>{order.title}</strong> · {money(order.price_cents)}</span><span>{new Date(order.created_at).toLocaleDateString()}</span></div>
      <p className="field-note">Risk: <strong>{order.level}</strong>{order.flags.length ? ' · ' + order.flags.map(flag => RISK_FLAG_LABELS[flag] || flag).join(', ') : ''}</p>
      <p className="field-note">Seller {order.seller_name} · Buyer {order.buyer_name} · {order.fulfillment_method === 'pickup' ? 'pickup' : 'shipped'} · payment {order.escrow_status}{order.review_hold ? ' · ON HOLD' : ''}</p>
      <p className="field-note">Certificate: {order.certificate_state === 'none' ? 'none' : order.certificate_state === 'seller_reported' ? 'seller-entered, not checked' : order.certificate_state === 'no_record' ? 'issuer has no certificate numbers' : order.certificate_state || 'unknown'} · Notice confirmed by buyer: {order.disclosure_acknowledged ? 'yes' : 'no'}{order.signature_required ? ' · signature required' : ''}</p>
      {order.disputes.map(dispute => <div key={dispute.id}>
        <p role="alert" className="error">Chargeback {dispute.id}: {dispute.status} · {money(dispute.amount_cents)} · {dispute.reason}{dispute.evidence_due_by ? ' · respond by ' + new Date(dispute.evidence_due_by).toLocaleDateString() : ''}{dispute.seller_already_paid ? ' · seller already paid' : ''}{dispute.evidence_saved ? ' · evidence draft saved in Stripe' : ''}{dispute.transfer_reversed ? ' · payout taken back' : ''}</p>
        {dispute.seller_already_paid && !dispute.transfer_reversed && <button type="button" className="text-button" disabled={busyId === order.purchase_id} onClick={() => { if (window.confirm("Take this order's payout back from the seller's Stripe account? The seller will see the money removed. This cannot be undone.")) run(order.purchase_id, () => service.adminReverseTransfer(order.purchase_id)); }}>Take the seller's payout back (reverse the transfer)</button>}
      </div>)}
      {order.notes.map(note => <p key={note.id} className="field-note">Note: {note.note} <span className="optional">— {note.author || 'operator'}, {new Date(note.created_at).toLocaleDateString()}</span></p>)}
      <form className="form-row" onSubmit={event => { event.preventDefault(); const note = (notes[order.purchase_id] || '').trim(); if (note) run(order.purchase_id, async () => { await service.adminAddOrderNote(order.purchase_id, note); setNotes(current => ({ ...current, [order.purchase_id]: '' })); }); }}>
        <label>Private note<input value={notes[order.purchase_id] || ''} onChange={event => setNotes(current => ({ ...current, [order.purchase_id]: event.target.value }))} maxLength={1000} disabled={busyId === order.purchase_id}/></label>
        <button className="primary" disabled={busyId === order.purchase_id || !(notes[order.purchase_id] || '').trim()}>Add note</button>
      </form>
      {order.review_hold && <button type="button" className="text-button" disabled={busyId === order.purchase_id} onClick={() => run(order.purchase_id, () => service.adminClearReviewHold(order.purchase_id))}>Clear the hold on this order</button>}
    </div>)}
  </div>;
}

// Numbered certificates on live listings: open the issuer's own lookup, confirm the number and the item match, then mark it checked. A checked
// certificate counts in full in the credibility score and shows a "Checked with the issuer" note; changing the number later clears the check.
function AdminCertificates() {
  const [list, setList] = useState(undefined), [error, setError] = useState(''), [busyId, setBusyId] = useState(null);
  function load() { service.adminListCertificatesToCheck().then(setList).catch(err => setError(err.message)); }
  useEffect(() => { load(); }, []);
  async function toggle(row) { setBusyId(row.listing_id); setError(''); try { await service.adminSetCertificateChecked(row.listing_id, !row.checked_at); load(); } catch (err) { setError(err.message); } finally { setBusyId(null); } }
  if (error && list === undefined) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading certificates…</p>;
  if (!list.length) return <p className="field-note">No live listings carry a certificate number.</p>;
  return <div className="admin-list">
    {error && <p role="alert" className="error">{error}</p>}
    {list.map(row => { const issuer = resolveIssuer(row.issuer); return <div key={row.listing_id} className="evidence-box">
      <div className="admin-row-head"><span><strong>{row.title}</strong></span><span>{row.checked_at ? 'Checked ' + new Date(row.checked_at).toLocaleDateString() : 'Not checked'}</span></div>
      <p className="field-note">{row.issuer === 'other' ? row.company : issuer?.name || row.issuer} · number <code>{row.number}</code>{row.also_on > 0 && <span className="error"> · also on {row.also_on} other {row.also_on === 1 ? 'listing' : 'listings'}</span>}</p>
      <div className="submit-row">
        {issuer?.lookup && <a className="text-button" href={issuer.lookup} target="_blank" rel="noopener noreferrer">Open the issuer's lookup ↗</a>}
        <a className="text-button" href={'/certificate?issuer=' + encodeURIComponent(row.issuer) + '&number=' + encodeURIComponent(row.number)} target="_blank" rel="noopener noreferrer">Credabilia records ↗</a>
        <button type="button" className={row.checked_at ? 'text-button' : 'primary compact'} disabled={busyId === row.listing_id} onClick={() => toggle(row)}>{row.checked_at ? 'Undo check' : 'Mark checked with the issuer'}</button>
      </div>
    </div>; })}
  </div>;
}

// Stripe can pull money back from a seller's bank when their Stripe balance goes negative (after a refund or chargeback), but only if this setting is on.
// Credabilia covers a negative balance, so it should be on for every seller. Reads the setting on each connected account; one button turns it on where it is off.
function AdminSellerAccounts() {
  const [data, setData] = useState(undefined), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  async function run(fix) { setBusy(true); setError(''); try { setData(await service.adminSellerAccountSettings(fix)); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  useEffect(() => { run(false); }, []);
  if (error && data === undefined) return <p role="alert" className="error">{error}</p>;
  if (data === undefined) return <p role="status">Reading seller accounts from Stripe…</p>;
  return <div className="admin-list">
    {error && <p role="alert" className="error">{error}</p>}
    <p className="field-note">{data.accounts.length} connected {data.accounts.length === 1 ? 'account' : 'accounts'}. {data.off ? data.off + ' with "debit negative balances" off.' : 'All have "debit negative balances" on.'}</p>
    {data.off > 0 && <div className="submit-row"><button type="button" className="primary compact" disabled={busy} onClick={() => run(true)}>Turn it on for every account</button></div>}
    {data.accounts.map(account => <div key={account.id} className="evidence-box">
      <div className="admin-row-head"><span><code>{account.id}</code>{account.email ? ' · ' + account.email : ''}</span><span>{account.debit_negative_balances ? (account.changed ? 'Turned on' : 'On') : 'Off'}</span></div>
      {account.error && <p role="alert" className="error">{account.error}</p>}
    </div>)}
  </div>;
}

function AdminDashboard() {
  const [tab, setTabState] = useState(adminPlace.tab);
  const setTab = next => { adminPlace.setTab(next); setTabState(next); };
  return <div className="form-stack" data-clarity-mask="True">
    <div className="categories" role="group" aria-label="Admin sections">
      <button aria-pressed={tab === 'dealers'} className={tab === 'dealers' ? 'active' : ''} onClick={() => setTab('dealers')}>Dealers</button>
      <button aria-pressed={tab === 'disputes'} className={tab === 'disputes' ? 'active' : ''} onClick={() => setTab('disputes')}>Disputes</button>
      <button aria-pressed={tab === 'reports'} className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>Reports</button>
      <button aria-pressed={tab === 'support'} className={tab === 'support' ? 'active' : ''} onClick={() => setTab('support')}>Support</button>
      <button aria-pressed={tab === 'users'} className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')}>Users</button>
      <button aria-pressed={tab === 'signatures'} className={tab === 'signatures' ? 'active' : ''} onClick={() => setTab('signatures')}>Signature library</button>
      <button aria-pressed={tab === 'reviews'} className={tab === 'reviews' ? 'active' : ''} onClick={() => setTab('reviews')}>Item reviews</button>
      <button aria-pressed={tab === 'listings'} className={tab === 'listings' ? 'active' : ''} onClick={() => setTab('listings')}>AI holds</button>
      <button aria-pressed={tab === 'risk'} className={tab === 'risk' ? 'active' : ''} onClick={() => setTab('risk')}>Order risk</button>
      <button aria-pressed={tab === 'certificates'} className={tab === 'certificates' ? 'active' : ''} onClick={() => setTab('certificates')}>Certificates</button>
      <button aria-pressed={tab === 'sellerAccounts'} className={tab === 'sellerAccounts' ? 'active' : ''} onClick={() => setTab('sellerAccounts')}>Seller accounts</button>
      <button aria-pressed={tab === 'giveaway'} className={tab === 'giveaway' ? 'active' : ''} onClick={() => setTab('giveaway')}>Giveaway</button>
      <button aria-pressed={tab === 'seo'} className={tab === 'seo' ? 'active' : ''} onClick={() => setTab('seo')}>SEO</button>
      <button aria-pressed={tab === 'podcast'} className={tab === 'podcast' ? 'active' : ''} onClick={() => setTab('podcast')}>Podcast</button>
    </div>
    {tab === 'disputes' && <AdminDisputes/>}
    {tab === 'reports' && <AdminReports/>}
    {tab === 'support' && <AdminSupport/>}
    {tab === 'users' && <AdminUsers/>}
    {tab === 'signatures' && <AdminSignatureLibrary/>}
    {tab === 'reviews' && <AdminReviewQueue service={service}/>}
    {tab === 'listings' && <AdminListingReview/>}
    {tab === 'risk' && <AdminOrderRisk/>}
    {tab === 'certificates' && <AdminCertificates/>}
    {tab === 'sellerAccounts' && <AdminSellerAccounts/>}
    {tab === 'giveaway' && <GiveawayAdmin service={service}/>}
    {tab === 'seo' && <AdminSeo/>}
    {tab === 'podcast' && <AdminPodcast service={service}/>}
    {tab === 'dealers' && <DealerAdmin service={service}/>}
  </div>;
}

// Greyscale photo with the royal lock on top, for a listing whose seller has not finished Stripe setup (see listingLocked).
// A listing held for a buyer (an auction winner, or someone whose request the seller confirmed) cannot be bought by anyone else for now.
function ReservedPhoto({ reserved, children }) {
  if (!reserved) return children;
  return <div className="reserved-photo">{children}<span className="lock-overlay large ended-stamp"><img src="/brand/king-reserved-v4-384.webp" alt="Reserved" width="170" height="167"/></span></div>;
}

function LockedPhoto({ locked, children }) {
  if (!locked) return children;
  return <div className="locked-photo">{children}<div className="lock-overlay large" role="status"><img src="/brand/royal-lock-v1-optimized.webp" alt="" width="120" height="120"/><span>Locked. The seller has been notified and needs to finish Stripe setup. It opens automatically once they do.</span></div></div>;
}

// Auctions that closed on their own (no bids, or the winner did not pay) wait here so the seller can relist them with one tap, as a fixed
// price or as another auction.
function EndedListings({ items, onChanged }) {
  if (!items.length) return <div className="empty-state"><Layers size={34}/><h3>No ended auctions.</h3><p>When an auction ends with no bids, or the winner does not pay, it lands here so you can relist it with one tap.</p></div>;
  return <div className="items-grid">{items.map(item => <EndedListingCard key={item.id} item={item} onChanged={onChanged}/>)}</div>;
}
function EndedListingCard({ item, onChanged }) {
  const [type, setType] = useState('fixed'), [price, setPrice] = useState((item.price_cents / 100).toFixed(2)), [days, setDays] = useState('5');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await service.relistEndedListing(item.id, type, priceInCents(price), type === 'auction' ? Number(days) : null); onChanged(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  // An auction that closed on its own gets the same treatment as a locked listing: greyscale photo with a stamp on top.
  const stamp = item.reason === 'auction_no_bids' ? { src: '/brand/auction-ended-no-bids-stamp-v1.webp', alt: 'Auction ended, no bids' }
    : item.reason === 'auction_unpaid' ? { src: '/brand/auction-ended-unpaid-stamp-v1.webp', alt: 'Auction ended, not paid' } : null;
  return <div className="item-card static"><div className={`ended-photo${stamp ? ' has-stamp' : ''}`}><ItemArt category={item.category} photo={item.media?.find(asset => asset.kind === 'item')?.url}/>{stamp && <span className="lock-overlay ended-stamp"><img src={stamp.src} alt={stamp.alt} width="170" height="168"/></span>}</div><div className="item-card-content">
    <div className="card-meta"><span>{item.category}</span><span>ENDED</span></div><h3>{item.title}</h3>
    <p className="field-note">{item.reason === 'auction_unpaid' ? 'The winner did not pay and no other bidder took it.' : 'This auction ended with no bids.'}</p>
    <form className="form-stack" onSubmit={submit}>
      <div className="categories" aria-label="Sale format"><button type="button" aria-pressed={type === 'fixed'} className={type === 'fixed' ? 'active' : ''} onClick={() => setType('fixed')}>Fixed price</button><button type="button" aria-pressed={type === 'auction'} className={type === 'auction' ? 'active' : ''} onClick={() => setType('auction')}>Auction</button></div>
      <label>{type === 'auction' ? 'Starting bid (USD)' : 'Price (USD)'}<input type="number" min="1" max="1000000" step="0.01" value={price} onChange={event => setPrice(event.target.value)} required disabled={busy}/></label>
      {type === 'auction' && <label>Auction length<select value={days} onChange={event => setDays(event.target.value)} disabled={busy}><option value="3">3 days</option><option value="5">5 days</option><option value="7">7 days</option></select></label>}
      {error && <p role="alert" className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Relisting…' : 'Relist this item'}<ArrowRight size={16}/></button>
    </form>
  </div></div>;
}

// Switch a live listing between fixed price and auction, only while no one has bid and no buyer is mid-purchase (the server enforces it).
function SaleFormatSwitch({ item, onChanged }) {
  const [days, setDays] = useState('5'), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const auction = item.listing_type === 'auction';
  if (auction && item.bid_count > 0) return <p className="field-note">This auction has bids, so it can't be switched to a fixed price.</p>;
  async function switchFormat() {
    setBusy(true); setError('');
    try { await service.changeListingType(item.id, auction ? 'fixed' : 'auction', auction ? null : Number(days)); onChanged(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <div className="evidence-box"><h3>Sale format</h3>
    <p className="field-note">{auction ? 'No one has bid yet, so you can switch this to a fixed price.' : 'You can run this item as an auction instead. The current price becomes the starting bid.'}</p>
    {!auction && <label>Auction length<select value={days} onChange={event => setDays(event.target.value)} disabled={busy}><option value="3">3 days</option><option value="5">5 days</option><option value="7">7 days</option></select></label>}
    {error && <p role="alert" className="error">{error}</p>}
    <button type="button" className="text-button" disabled={busy} onClick={switchFormat}>{busy ? 'Switching…' : auction ? 'Switch to fixed price' : 'Switch to auction'}</button>
  </div>;
}

function DeleteListingButton({ item, onDeleted }) {
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function confirmDelete() {
    setBusy(true); setError('');
    try { await service.deleteListing(item.id); onDeleted(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <div>
    {!confirming
      ? <button type="button" className="text-button danger-button" onClick={() => setConfirming(true)}>Delete listing</button>
      : <div className="form-row"><button type="button" className="primary danger" disabled={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Yes, delete this listing'}</button><button type="button" className="text-button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button></div>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

function DeleteAccount({ onDeleted }) {
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function confirmDelete() {
    setBusy(true); setError('');
    try { await service.deleteMyAccount(); onDeleted(); }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return <div className="evidence-box">
    <h3>Delete account</h3>
    <p className="field-note">Permanently removes your profile and login. Purchase and sale records are kept for legal and tax purposes but are no longer linked to your name.</p>
    {error && <p role="alert" className="error">{error}</p>}
    {!confirming
      ? <button type="button" className="text-button danger-button" onClick={() => setConfirming(true)}>Delete my account</button>
      : <div className="form-row"><button type="button" className="primary danger" disabled={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Yes, delete my account'}</button><button type="button" className="text-button" disabled={busy} onClick={() => setConfirming(false)}>Cancel</button></div>}
  </div>;
}

// The Payouts box: connect Stripe, check on it, open the Stripe dashboard. Glows until payouts are fully connected, so a seller who has not finished cannot miss it.
function PayoutsSection({ profile, onConnectPayouts }) {
  const payoutPending = service.mode === 'live' && !!profile && !profile.stripe_charges_enabled;
  const payoutBox = useRef(null);
  useEffect(() => { if (payoutPending) payoutBox.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [stripeBusy, setStripeBusy] = useState(false), [stripeError, setStripeError] = useState('');
  async function connectStripe() {
    setStripeBusy(true); setStripeError('');
    try { const { url } = await service.startStripeOnboarding(); await openExternal(url, { onClosed: () => service.refreshStripeOnboardingStatus().catch(() => {}) }); setStripeBusy(false); }
    catch (err) { setStripeError(err.message); setStripeBusy(false); }
  }
  async function openDashboard() {
    setStripeBusy(true); setStripeError('');
    try { const { url } = await service.openStripeDashboard(); if (isNativeApp()) await openExternal(url); else window.open(url, '_blank'); }
    catch (err) { setStripeError(err.message); } finally { setStripeBusy(false); }
  }
  return <div ref={payoutBox} className={`evidence-box${payoutPending ? ' attention-glow' : ''}`}><h3>Payouts</h3>
    {service.mode !== 'live' ? <p className="field-note">Coming soon. You'll be able to add bank details here before real checkout launches — nothing is collected yet.</p>
      : profile?.stripe_charges_enabled ? <><p className="field-note">Payments are connected. Your sales pay out to your own Stripe account.</p><button type="button" className="text-button" onClick={openDashboard} disabled={stripeBusy}>{stripeBusy ? 'Opening…' : 'Open your Stripe dashboard'}</button></>
      : profile?.stripe_details_submitted ? <p className="field-note">Stripe is still reviewing your account. Check back soon.</p>
      : <><p className="field-note">Connect a Stripe account to receive payouts before buyers can purchase your listings.</p><button type="button" className="text-button" onClick={onConnectPayouts || connectStripe} disabled={stripeBusy}>{stripeBusy ? 'Opening…' : 'Connect payouts with Stripe'}</button></>}
    {stripeError && <p role="alert" className="error">{stripeError}</p>}
  </div>;
}

// The Account section: its own pages (not a pop-up), each with its own address under /account. Room for the analytics and tools that will come later.
function AccountSection({ page, profile, session, onNavigate, onSignOut, onConnectPayouts, onChanged, sales, notifications, items, onOpenNotification, onCreate, orders, onOpenRewards }) {
  const isAdmin = session?.user?.email === 'kingcredion@credabilia.com'; // the database also requires an operator for every admin action
  useEffect(() => { setPageHead({ title: 'Your hub | Credabilia', description: 'Your Credabilia hub: orders, profile, rewards summary and settings.' }); const undo = markNoIndex(); return () => { undo(); document.title = 'Credabilia | The Memorabilia Kingdom'; }; }, []);
  if (!session) return <div className="empty-state"><User size={34}/><h3>Sign in to see your hub.</h3><p>Your orders, profile, collection and settings live here.</p></div>;
  const pages = ACCOUNT_PAGES.filter(entry => !entry.operatorOnly || isAdmin);
  const current = pages.find(entry => entry.key === page) || pages[0];
  const go = to => event => { if (isPlainClick(event)) { event.preventDefault(); onNavigate(to); } };
  return <div className="account-section">
    <header className="account-header">
      <Avatar name={profile?.display_name} url={service.avatarUrl(profile?.avatar_path)} size={64}/>
      <div className="account-header-copy"><p className="eyebrow">YOUR HUB</p><h1>{profile?.display_name || 'Your hub'}</h1><p className="field-note">{session.user.email}</p></div>
      {profile?.slug && <a className="text-button" href={profilePath(profile.slug)} onClick={go(profilePath(profile.slug))}>View my public profile <ArrowUpRight size={14}/></a>}
    </header>
    <nav className="categories account-tabs" aria-label="Account sections">{pages.map(entry => <a key={entry.key} href={entry.path} aria-current={entry.key === current.key ? 'page' : undefined} className={entry.key === current.key ? 'active' : ''} onClick={go(entry.path)}>{entry.label}</a>)}</nav>
    <section className="account-page">
      {isAdmin && current.key === 'dashboard' && <button type="button" className="primary hub-dealers" onClick={() => { adminPlace.setTab('dealers'); onNavigate(accountPath('admin')); }}><Store size={18}/>Dealers</button>}
      {current.key === 'orders' ? <><h2>Orders</h2><OrdersPage {...orders}/></>
        : current.key === 'dashboard' ? <><h2>Overview</h2><Dashboard service={service} userId={session.user.id} sales={sales} notifications={notifications} items={items} onOpenNotification={onOpenNotification} onCreate={onCreate} onNavigate={onNavigate} xp={profile?.xp} onOpenRewards={onOpenRewards} profilePath={profile?.slug ? profilePath(profile.slug) : null}/></>
        : current.key === 'profile' ? <><h2>Edit profile</h2><ProfileEditor key={profile?.id || 'me'} service={service} profile={profile} onChanged={onChanged}/><StorefrontSettings profile={profile}/></>
        : current.key === 'payouts' ? <><h2>Payouts and shipping</h2><PayoutsSection profile={profile} onConnectPayouts={onConnectPayouts}/><ShippingSettings profile={profile}/></>
        : current.key === 'notifications' ? <><h2>Notifications</h2><NotificationSettings/><SmsNotificationSettings profile={profile}/></>
        : current.key === 'privacy' ? <><h2>Privacy and account</h2><MessagePrivacy key={profile?.dm_setting || 'everyone'} profile={profile} onChanged={onChanged}/><div className="evidence-box"><h3>Sign-in</h3><p className="field-note">You sign in with {session.user.email}.</p></div><DeleteAccount onDeleted={onSignOut}/></>
        : <><h2>Admin</h2><AdminDashboard/></>}
    </section>
    <button type="button" className="text-button account-signout" onClick={onSignOut}><LogOut size={16}/>Sign out</button>
  </div>;
}

const VERDICT_NOTES = {
  authentic: 'Looks consistent with the description and evidence provided.',
  uncertain: "There isn't enough evidence here to reach a confident conclusion.",
  concerns: "Something here doesn't look right — see below.",
};
const LABELS_AI = { consistent: 'looks consistent', inconclusive: 'inconclusive', concerns: 'flagged a concern' };
// Shared by listing forms, item details, purchases and audits when there's no opinion.
function SignatureLibraryNotice() {
  return <p className="field-note">A possible signature is pictured. King Credion’s reference library is still growing, so signature opinions are limited for now.</p>;
}

// Existing opinions still show the label and the reference library caveat.
function KingOpinion({ label, note }) {
  return <div className="king-opinion"><img className="king-icon" src="/brand/king-credion-assistant-v4-192.webp" alt="King Credion" width="44" height="44"/><p className="field-note">King Credion's opinion: {LABELS_AI[label]} — not verified. {note} <span className="trust-highlight">King Credion's signature library is still growing, so his opinion gets smarter over time.</span></p></div>;
}

function AuditQueue({ items, session, profile, onNeedLogin, onAudited, focusItemId, onFocused }) {
  // Deep-linked from an item's own detail page ("Audit this item") -- move that item to the
  // front of the queue once, so the person lands on the exact item they came from instead of
  // whatever happened to be first. A plain useState(items) would ignore focusItemId entirely.
  const [queue, setQueue] = useState(() => {
    const idx = focusItemId ? items.findIndex(item => item.id === focusItemId) : -1;
    if (idx <= 0) return items;
    const reordered = items.slice();
    const [target] = reordered.splice(idx, 1);
    return [target, ...reordered];
  });
  const [total] = useState(items.length);
  useEffect(() => { if (focusItemId) onFocused?.(); }, []);
  const [verdict, setVerdict] = useState(null);
  const [explanation, setExplanation] = useState('');
  const [busy, setBusy] = useState(false), [recorded, setRecorded] = useState(false);
  const [error, setError] = useState('');
  const [signatureBusy, setSignatureBusy] = useState(false);
  const [signatureError, setSignatureError] = useState('');
  const current = queue[0];

  function advance() { setQueue(list => list.slice(1)); setVerdict(null); setExplanation(''); setError(''); setSignatureError(''); }
  function pickChip(value) { setVerdict(value); setExplanation(VERDICT_NOTES[value]); setError(''); }

  async function submit(event) {
    event.preventDefault(); if (busy || recorded) return;
    if (!session) { onNeedLogin(); return; }
    if (!profile?.can_audit) { setError("Auditing isn't enabled for your account."); return; }
    if (!verdict) { setError('Choose a quick take below.'); return; }
    const clean = explanation.trim();
    if (clean.length < 20 || clean.length > 2000) { setError('Explain your reasoning in 20–2,000 characters.'); return; }
    setBusy(true); setError('');
    try { const result = await service.submitAudit(current.id, { verdict, explanation: clean }); onAudited(result); setBusy(false); await showSavedThen(setRecorded, advance); setRecorded(false); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (!current) return <div className="empty-state"><Layers size={34}/><h3>You're all caught up.</h3><p>New items will show up here as sellers publish them.</p></div>;

  const signaturePhoto = current.media?.find(asset => asset.kind === 'signature');
  // The buyer-audit fallback: only reachable when automation never produced an opinion (API was
  // down at creation, or an older listing predates auto-trigger). Own busy/error state, separate
  // from the audit-submission form's -- this runs independently of submitting a verdict. Patches
  // queue[0] directly since it's seeded once from the items prop and never re-syncs (a parent
  // refresh wouldn't reach an already-mounted instance).
  async function getSignatureOpinion() {
    if (signatureBusy) return;
    setSignatureBusy(true); setSignatureError('');
    try {
      const result = await service.analyzeSignature(signaturePhoto.path, current.attributes?.subject, current.id);
      setQueue(list => [{ ...list[0], signature_ai_label: result.label, signature_ai_note: result.note }, ...list.slice(1)]);
    } catch (err) { setSignatureError(err.message); }
    finally { setSignatureBusy(false); }
  }
  return <div className="form-stack audit-queue">
    <div className="queue-progress"><span>Item {total - queue.length + 1} of {total}</span><div className="queue-progress-bar"><div style={{ width: `${((total - queue.length) / total) * 100}%` }}/></div></div>
    <div className="evidence-box">
      {current.media?.some(asset => asset.kind === 'item') ? <PhotoGallery service={service} key={current.id} media={current.media} title={current.title}/> : <ItemArt kind={current.artwork} category={current.category} large/>}
      <span className="pill">{current.category}</span>
      <h3>{current.title}</h3>
      <p className="detail-price">{money(current.price_cents)}</p>
      <ListingDescription text={current.description}/>
      <p className="field-note">{current.evidence || 'No evidence notes provided.'}</p>
    </div>
    <div className="form-row">
      <div className="evidence-box">
        <p className="field-note">Signature close-up</p>
        {signaturePhoto ? <>
          <PhotoGallery service={service} media={current.media} kind="signature" title={current.title}/>
          {current.signature_ai_label ? <KingOpinion label={current.signature_ai_label} note={current.signature_ai_note}/> : <>
            <SignatureLibraryNotice/>
            {profile?.can_audit && <button type="button" className="text-button" onClick={getSignatureOpinion} disabled={signatureBusy}>{signatureBusy ? 'Reviewing…' : 'Get AI opinion'}</button>}
            {signatureError && <p role="alert" className="error">{signatureError}</p>}
          </>}
        </> : <p className="field-note">No signature photo provided.</p>}
      </div>
      <CertificateDetails item={current}/>
    </div>
    {!session ? <button type="button" className="primary" onClick={onNeedLogin}>Sign in to audit <ArrowRight size={16}/></button>
      : !profile ? <p role="status">Loading your account…</p>
      : !profile.can_audit ? <p className="field-note">Auditing isn't enabled for your account.</p>
      : <form onSubmit={submit} className="form-stack">
          <fieldset><legend>Quick take</legend>
            <div className="verdicts">{Object.entries(LABELS).map(([value, label]) => <label key={value}><input type="radio" name="verdict" checked={verdict === value} onChange={() => pickChip(value)} disabled={busy}/>{label}</label>)}</div>
          </fieldset>
          <label>Explain your reasoning<textarea value={explanation} onChange={event => setExplanation(event.target.value)} rows={3} maxLength={2000} placeholder="Point to a specific detail, explain your concern, or describe what evidence is missing…" disabled={busy}/></label>
          {error && <p role="alert" className="error">{error}</p>}
          <div className="submit-row">
            <button type="button" className="text-button" disabled={busy || recorded} onClick={advance}>Pass</button>
            <SaveButton saving={busy} saved={recorded} savingLabel="Recording…" savedLabel="Audit recorded" disabled={recorded}>Submit and next<ArrowRight size={16}/></SaveButton>
          </div>
        </form>}
  </div>;
}

function EmailLogin() {
  const [busy, setBusy] = useState(false), [sentTo, setSentTo] = useState(''), [error, setError] = useState(''), [resent, setResent] = useState(false);
  // App Review's test account: the button exists only while the review switch is on in the database.
  const [reviewOpen, setReviewOpen] = useState(false);
  // The Review Team button is for Apple and Google's reviewers inside the phone apps only. On the website it would let any visitor, including someone arriving from an ad, sign in as the shared review account.
  useEffect(() => { let alive = true; if (isNativeApp()) service.reviewSignInAvailable?.().then(on => { if (alive) setReviewOpen(!!on); }); return () => { alive = false; }; }, []);
  async function reviewSignIn() { setBusy(true); setError(''); try { await service.signInAsReviewTeam(); } catch (err) { setError(err.message); setBusy(false); } }
  async function send(email) {
    setBusy(true); setError('');
    try { const result = await service.signInWithEmail(email); if (!result?.signedIn) setSentTo(email.trim()); return true; }
    catch (err) { setError(err.message); return false; }
    finally { setBusy(false); }
  }
  function submit(event) { event.preventDefault(); if (!busy) send(new FormData(event.currentTarget).get('email')); }
  async function verify(event) {
    event.preventDefault(); if (busy) return;
    const code = new FormData(event.currentTarget).get('code');
    setBusy(true); setError('');
    try { await service.verifyEmailCode(sentTo, code); }
    catch (err) { setError(/expired|invalid/i.test(err.message) ? 'That code is not right or has expired. Check the newest email, or send a new code.' : err.message); setBusy(false); }
  }
  async function resend() { setResent(false); if (await send(sentTo)) setResent(true); }
  return sentTo ? <form className="form-stack" onSubmit={verify}>
    <div role="status" className="evidence-box"><h3>Check your inbox</h3><p>We emailed a sign-in code to {sentTo}. Enter it below to sign in. It also creates your account if you're new.</p>{!isNativeApp() && <p>You can also open the sign-in link in the email in this browser.</p>}</div>
    <label>Sign-in code<input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 \-]*" maxLength={EMAIL_CODE_MAX + 2} required placeholder="123456" autoFocus /></label>
    {error && <p className="error" role="alert">{error}</p>}
    {resent && !error && <p className="field-note" role="status">A new code is on its way. Only the newest one works.</p>}
    <button className="primary full-width" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}<ArrowRight size={18}/></button>
    <button type="button" className="text-button" onClick={resend} disabled={busy}>Send a new code</button>
    <button type="button" className="text-button" onClick={() => { setSentTo(''); setError(''); setResent(false); }} disabled={busy}>Use a different email</button>
  </form> : <form className="form-stack" onSubmit={submit}>
    <label>Email address<input name="email" type="email" autoComplete="email" required placeholder="you@example.com" autoFocus /></label>
    <p className="field-note">We'll email you a secure sign-in code. No password to remember.</p>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary full-width" disabled={busy}>{busy ? 'Sending code…' : 'Continue with email'}<ArrowRight size={18}/></button>
    {reviewOpen && <button type="button" className="review-team-button" onClick={reviewSignIn} disabled={busy}><ShieldCheck size={16}/> Review Team sign-in</button>}
  </form>;
}

export default function App() {
  // Computed once per load (this app never navigates client-side between routes) so the
  // storefront route can skip the main app's data-fetch effects entirely below.
  const storefrontSlug = null; // a member's page now lives inside the app (see `view` below), so nothing here is skipped for it any more
  // /terms, /privacy, and /help are standalone, no-login-required pages -- checked before
  // storefrontSlug so they can never be shadowed by a seller's store name (also reserved server-side).
  const legalPage = window.location.pathname === '/dealer/agreement' ? 'dealer-agreement' : /^\/sell-for-me\/?$/.test(window.location.pathname) ? 'handled' : /^\/dealer\/upload\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-upload' : /^\/dealer\/payouts\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-payouts' : /^\/dealer\/prices\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-prices' : /^\/dealer\/answer\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-answer' : /^\/dealer\/label\/[^/]+\/?$/.test(window.location.pathname) ? 'dealer-label' : window.location.pathname === '/terms' ? 'terms' : window.location.pathname === '/privacy' ? 'privacy' : window.location.pathname === '/help' ? 'help' : window.location.pathname === '/certificate' ? 'certificate' : window.location.pathname === '/giveaway-rules' ? 'giveaway-rules' : window.location.pathname === '/podcast' ? 'podcast' : /^\/podcast\/[^/]+\/?$/.test(window.location.pathname) ? 'podcast-episode' : (window.location.pathname === '/sell' || window.location.pathname === '/founding' /* the closed Founding 100 page: old links show the seller page */ || (isSellHost(window.location.hostname) && window.location.pathname === '/')) ? 'sell' : null;
  // /item/<id> gives each listing its own shareable, bookmarkable, back-button-friendly URL --
  // parsed once here (same pattern as storefrontSlug/legalPage above) and reconciled against the
  // loaded `items`/`buyRequests` once they're fetched, below.
  const itemPathId = (() => { const segments = window.location.pathname.split('/').filter(Boolean); return segments.length === 2 && segments[0] === 'item' ? segments[1] : null; })();
  useState(captureListIntent); // runs once: a ?list=1 arrival becomes a stored intent for the effect below
  useState(captureGiveawayParam); useState(captureReferralParam); // same idea: ?giveaway=1 and ?ref=code arrivals are remembered through sign-in (see giveaway.js)
  // True while someone who clicked "List your first item" is being taken through sign-in to the listing form: a focused screen covers
  // the marketplace so they never see unrelated content first (see the effect below and .list-handoff).
  const [listHandoff, setListHandoff] = useState(() => !legalPage && !storefrontSlug && hasFreshListIntent());
  useEffect(() => { // never leave the cover up if something stalls
    if (!listHandoff) return;
    const timer = setTimeout(() => setListHandoff(false), 12000);
    return () => clearTimeout(timer);
  }, [listHandoff]);
  const [session, setSession] = useState(null), [authReady, setAuthReady] = useState(false), [profile, setProfile] = useState(null);
  const [workspace, setWorkspace] = useState('collector'), [items, setItems] = useState([]), [audits, setAudits] = useState([]);
  const [cardsShown, setCardsShown] = useState(CARDS_PER_VIEW);
  const [auctionsOnly, setAuctionsOnly] = useState(false);
  const [category, setCategory] = useState(() => categoryFromPath(window.location.pathname) || 'All items'), [query, setQuery] = useState(''), [selectedId, setSelectedId] = useState(null);
  // Pages with their own address inside the app: a member's public profile (credabilia.com/<link>) and the Account section (/account/...). The address and `path` move together.
  const [path, setPath] = useState(() => window.location.pathname);
  const view = routeFromPath(path), viewKey = view ? view.kind + ':' + (view.slug || view.page) : '';
  const softNavs = useRef(0), lastPop = useRef(0);
  const [arrivedOnItemLink] = useState(() => !!itemPathId); // someone who opened an item's own address (a shared link, a search result) gets the "get the app" bar
  function navigate(to) { if (window.location.pathname !== to) { window.history.pushState(null, '', to); softNavs.current += 1; } setPath(to); window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
  function leaveView(target = pathForBrowse(category)) { if (!view) return; if (window.location.pathname !== target) window.history.pushState(null, '', target); setPath(target); }
  function goBack() { if (softNavs.current > 0) { softNavs.current -= 1; window.history.back(); } else { setSelectedId(null); navigate('/'); } }
  const openProfileLink = slug => event => { if (!isPlainClick(event)) return; event.preventDefault(); navigate(profilePath(slug)); };
  const [modal, setModal] = useState(null), [createWhenReady, setCreateWhenReady] = useState(null), [busy, setBusy] = useState(false), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [favoriteIds, setFavoriteIds] = useState([]), [purchases, setPurchases] = useState([]), [collectionFilter, setCollectionFilter] = useState('all');
  useEffect(() => { if (session) Promise.resolve(service.isOperator?.()).then(yes => { if (yes) markStaffDevice(); }).catch(() => {}); }, [session?.user?.id]);
  useEffect(() => { setCardsShown(CARDS_PER_VIEW); }, [category, query, workspace, collectionFilter]); // a new view starts back at the first batch
  const lastShown = useRef({ selectedId, workspace, category });
  useEffect(() => { // an item opened, a workspace or a category chosen while a page is showing: go back to the marketplace (not when the browser's own back/forward did it)
    const before = lastShown.current; lastShown.current = { selectedId, workspace, category };
    if (Date.now() - lastPop.current < 100) return;
    if (view && (before.selectedId !== selectedId || before.workspace !== workspace || before.category !== category)) leaveView();
  }, [selectedId, workspace, category]);
  const [sales, setSales] = useState([]), [sellerTab, setSellerTab] = useState('active'), [endedListings, setEndedListings] = useState([]);
  const [payoutStatus, setPayoutStatus] = useState([]);
  const [giveaway, setGiveaway] = useState(null), [giveawayBusy, setGiveawayBusy] = useState(false), [giveawayWin, setGiveawayWin] = useState(null), [referralInfo, setReferralInfo] = useState(null);
  const payoutByPurchase = Object.fromEntries(payoutStatus.map(entry => [entry.purchase_id, entry]));
  const [buyRequests, setBuyRequests] = useState([]), [sellerBuyRequests, setSellerBuyRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  // Which bell items the member has already looked at (per account, kept in this browser), and a clock that ticks so a deadline getting close can pulse again.
  const [seen, setSeen] = useState({}), [clock, setClock] = useState(() => Date.now());
  const [updateReady, setUpdateReady] = useState(false);
  // Items near me: where the member is (kept in this page only) and how far to look. Never stored.
  const [nearMe, setNearMe] = useState(null), [nearMeOpen, setNearMeOpen] = useState(false), [stationLocations, setStationLocations] = useState(null);
  useEffect(() => { if (nearMeOpen && !stationLocations) loadStationLocations().then(setStationLocations); }, [nearMeOpen]);
  useEffect(() => watchForNewVersion(() => setUpdateReady(true)), []);
  const seenStoreKey = session ? 'credabilia:seen:' + session.user.id : null;
  useEffect(() => { try { setSeen(seenStoreKey ? JSON.parse(localStorage.getItem(seenStoreKey) || '{}') : {}); } catch { setSeen({}); } }, [seenStoreKey]);
  useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 60000); return () => clearInterval(timer); }, []);
  function markSeen(list) {
    if (!seenStoreKey || !list.length) return;
    setSeen(previous => {
      const next = { ...previous }; for (const n of list) next[notificationKey(n)] = { seenAt: Date.now() };
      try { localStorage.setItem(seenStoreKey, JSON.stringify(next)); } catch {}
      return next;
    });
  }
  useEffect(() => { // finished items are forgotten, so the same thing happening again starts fresh
    if (!seenStoreKey) return;
    setSeen(previous => { const kept = pruneSeen(previous, notifications); if (Object.keys(kept).length === Object.keys(previous).length) return previous; try { localStorage.setItem(seenStoreKey, JSON.stringify(kept)); } catch {} return kept; });
  }, [notifications]);
  const notificationsSignature = useRef('');
  useEffect(() => { notificationsSignature.current = notificationSignature(notifications); }, [notifications]);
  const [focusAuditItemId, setFocusAuditItemId] = useState(null);
  const [openedListing, setOpenedListing] = useState(null), [focusConversationId, setFocusConversationId] = useState(null), [selectedConversationId, setSelectedConversationId] = useState(null);
  const [itemsHasMore, setItemsHasMore] = useState(false), [loadingMore, setLoadingMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const inbox = useInbox(service, !legalPage && !storefrontSlug && authReady ? session?.user.id : null, workspace === 'messages', revision);
  const conversations = inbox.rows;
  useEffect(() => { setSelectedConversationId(null); setOpenedListing(null); }, [session?.user.id]);
  const [loadedRevision, setLoadedRevision] = useState(null), [pushTap, setPushTap] = useState(null); // a tapped phone notification waits here until the data is loaded
  const [soldPreview, setSoldPreview] = useState(null);
  const refresh = () => setRevision(v => v + 1);
  // Giveaway (docs/giveaway-and-tickets-spec.md): the pinned card, the member's own ticket numbers, a win banner, and the referral hand-off. Every call is optional so a
  // missing backend (or a stub service) just shows no giveaway.
  const loadGiveaway = () => Promise.resolve().then(() => service.currentGiveaway?.()).then(next => setGiveaway(next || null)).catch(() => {});
  useEffect(() => { if (!authReady || storefrontSlug || legalPage) return; loadGiveaway(); }, [authReady, session?.user?.id, profile?.stripe_charges_enabled]);
  useEffect(() => {
    if (!authReady || !session || storefrontSlug || legalPage) { setGiveawayWin(null); return; }
    Promise.resolve().then(() => service.myGiveawayWin?.()).then(win => setGiveawayWin(win || null)).catch(() => {});
  }, [authReady, session?.user?.id]);
  useEffect(() => {
    if (!session || !giveaway) { setReferralInfo(null); return; }
    Promise.resolve().then(() => service.myReferralInfo?.()).then(info => setReferralInfo(info || null)).catch(() => {});
  }, [session?.user?.id, giveaway?.id]);
  useEffect(() => { // a member who arrived through someone's storefront or invite link: tell the server once they are signed in (it only accepts brand-new members)
    if (!session || !profile) return;
    const ref = readReferral();
    if (!ref) return;
    Promise.resolve().then(() => service.claimReferral?.(ref)).then(() => clearReferral()).catch(() => {});
  }, [session?.user?.id, !!profile]);
  useEffect(() => { // someone who tapped "Enter the giveaway" while signed out lands back on the entry step after sign-in
    if (!session || !profile || !giveaway || giveaway.me?.entered || !hasFreshGiveawayIntent()) return;
    clearGiveawayIntent(); setModal('giveaway-enter');
  }, [session?.user?.id, !!profile, giveaway?.id]);
  // The giveaway welcome card (see src/welcomeCard.js for who sees which card and when). It waits for the page to settle, never opens over another pop-up or the sign-in handoff,
  // and is never shown to the store reviewers' account. In development only, ?welcome=first|share|update|prize shows a card on demand for design checks.
  const [welcome, setWelcome] = useState(null), [welcomeNote, setWelcomeNote] = useState(''), [welcomeLink, setWelcomeLink] = useState(''), [appVersion, setAppVersion] = useState(undefined), forcedWelcomeShown = useRef(false);
  useEffect(() => {
    if (!isNativeApp()) { setAppVersion(null); return; }
    import('@capacitor/app').then(({ App }) => App.getInfo()).then(info => setAppVersion(info?.version || null)).catch(() => setAppVersion(null));
  }, []);
  useEffect(() => {
    if (welcome || legalPage || soldPreview || !authReady || loading || modal || listHandoff || !giveaway || appVersion === undefined) return;
    const native = isNativeApp(), signedIn = !!session, now = Date.now(), state = readWelcomeState(window.localStorage);
    const forced = import.meta.env.DEV ? new URLSearchParams(window.location.search).get('welcome') : null;
    if (forced && forcedWelcomeShown.current) return; // the design-check card shows once per page load, then closes like any other
    const decision = WELCOME_KINDS.includes(forced) ? { kind: forced } : chooseWelcome({ giveaway, signedIn, userId: session?.user?.id || null, userCreatedAt: session?.user?.created_at || null, entered: !!giveaway.me?.entered, isReviewAccount: session?.user?.email === APP_REVIEW_EMAIL, native, appVersion, state, now });
    if (!decision) { writeWelcomeState(window.localStorage, afterWelcomeSkipped(state, { appVersion, giveaway, native, now })); return; }
    if (signedIn && decision.kind !== 'first' && !referralInfo) return; // the card carries the member's invite link: wait for it
    const timer = setTimeout(() => { writeWelcomeState(window.localStorage, afterWelcomeShown(state, { kind: decision.kind, userId: session?.user?.id || null, appVersion, giveaway, now })); setWelcomeNote(''); if (forced) forcedWelcomeShown.current = true; setWelcome(decision.kind); }, 1200);
    return () => clearTimeout(timer);
  }, [welcome, legalPage, soldPreview, authReady, loading, modal, listHandoff, giveaway?.id, session?.user?.id, referralInfo, appVersion]);
  function closeWelcome(optOut = false) { setWelcome(null); setWelcomeNote(''); setWelcomeLink(''); if (optOut) writeWelcomeState(window.localStorage, { ...readWelcomeState(window.localStorage), optOut: true }); }
  // Sharing the member's own invite link (or, for someone with no account yet, a link to the giveaway). Returns what to tell them.
  async function shareLinkNow(generic = false) {
    const link = generic ? publicOrigin() + '/?giveaway=1' : referralLink(referralInfo);
    if (!link) return { note: 'Your invite link is still loading. Try again in a moment.' };
    const result = await shareInvite({ title: 'A free giveaway on Credabilia', text: inviteMessage(prizeShortName(giveaway)), url: link }, { native: isNativeApp() });
    if (result === 'copied') return { note: 'Link copied. Paste it into a message to a friend.' };
    if (result === 'shared') return { done: true, note: 'Thanks for sharing!' };
    if (result === 'failed') return { note: 'Sharing did not open here. Copy your link:', link };
    return {};
  }
  // Share one item: the phone's share sheet with the item's own link (and the member's invite code when they are signed in).
  async function shareItem(item) {
    const link = itemShareLink(item, { origin: publicOrigin(), referral: referralInfo });
    const result = await shareInvite({ title: item.title, text: itemShareText(item), url: link }, { native: isNativeApp() });
    if (result === 'copied') setNotice('Link copied. Paste it into a message.');
    else if (result === 'failed') setNotice('Sharing did not open here. Copy this link: ' + link);
  }
  // Share a profile (your own, to put in an Instagram bio or send to a friend, or someone else's): the profile's own address. It is also the member's invite link, so a friend who joins
  // through it is credited the same way as through the invite link.
  async function shareProfile(store, own) {
    const link = publicOrigin() + '/' + store.slug;
    const result = await shareInvite({ title: store.display_name + ' on Credabilia', text: own ? 'Find me on Credabilia:' : store.display_name + ' on Credabilia. Take a look:', url: link }, { native: isNativeApp() });
    if (result === 'copied') setNotice('Link copied. Paste it anywhere you like.');
    else if (result === 'failed') setNotice('Sharing did not open here. Copy this link: ' + link);
  }
  async function copyProfileLink(store) {
    const link = publicOrigin() + '/' + store.slug;
    try { await navigator.clipboard.writeText(link); setNotice('Link copied. Paste it into your Instagram bio or anywhere you like.'); }
    catch { setNotice('Copy this link: ' + link); }
  }
  async function welcomeAct(which) {
    if (which === 'join' || which === 'enter') { closeWelcome(); openGiveawayEntry(); return; }
    const outcome = await shareLinkNow(which === 'shareGeneric');
    if (outcome.done) { closeWelcome(); setNotice(which === 'shareGeneric' ? 'Thanks for sharing!' : 'Thanks for sharing! Every friend who joins and finishes Stripe setup earns you a ticket.'); }
    else { setWelcomeNote(outcome.note || ''); setWelcomeLink(outcome.link || ''); }
  }
  useEffect(() => listenForExternalLinks(), []); // phone app: outside links open in the in-app browser
  useEffect(() => {
    if (service.mode === 'unconfigured' || storefrontSlug || legalPage) return;
    let alive = true, eventSeen = false;
    // Auth can emit again with the same session object when a tab regains focus.
    // Reload account data whenever it is cleared, even if session identity is unchanged.
    const unsubscribe = service.onAuthChange(next => { eventSeen = true; if (alive) { setSession(next); if (next) { trackSignUpIfNew(next.user); setNotice(''); setError(''); setModal(current => current === 'login' ? null : current); } setAuthReady(true); setProfile(null); setAudits([]); refresh(); } });
    service.getSession().then(value => { if (alive && !eventSeen) setSession(value); }).catch(err => { if (alive) setError(err.message); }).finally(() => { if (alive) setAuthReady(true); });
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('error_description');
    if (authError) { setError(authError); window.history.replaceState({}, '', '/'); }
    // The apps finish Google sign-in in a separate step (see service.js); a failure there arrives as an event.
    const onNativeAuthError = event => { if (alive) setError(event.detail || 'Sign-in did not finish. Please try again.'); };
    window.addEventListener('credabilia:auth-error', onNativeAuthError);
    return () => { alive = false; unsubscribe(); window.removeEventListener('credabilia:auth-error', onNativeAuthError); };
  }, []);
  useEffect(() => {
    if (service.mode === 'unconfigured' || storefrontSlug || legalPage) return;
    let alive = true; setLoading(true);
    Promise.all([service.listings(), session ? service.profile(session.user.id) : null, session ? service.myAudits() : [], session ? service.myFavoriteIds() : [], session ? service.myPurchases() : [], session ? service.mySales() : [], session ? service.myNotifications() : [], session ? service.myOpenBuyRequests() : [], session ? service.myBuyRequests() : [], session ? service.myPayoutStatus().catch(() => []) : [], session ? service.myEndedListings().catch(() => []) : []])
      .then(([listings, account, myAudits, favorites, myPurchases, mySales, myNotifications, myOpenBuyRequests, myBuyRequests, myPayoutStatus, myEnded]) => { if (alive) { setItems(listings); setItemsHasMore(listings.length >= LISTINGS_PAGE_SIZE); setProfile(account); setAudits(myAudits); setFavoriteIds(favorites); setPurchases(myPurchases); setSales(mySales); setNotifications(myNotifications); setBuyRequests(myOpenBuyRequests); setSellerBuyRequests(myBuyRequests); setPayoutStatus(myPayoutStatus); setEndedListings(myEnded); } })
      .catch(err => { if (alive) setError(err.message); }).finally(() => { if (alive) { setLoading(false); setLoadedRevision(revision); } });
    return () => { alive = false; };
  }, [session, revision, authReady]);
  // Photos: the links to them expire, and a phone app can sit in the background for hours. Fetch fresh links, quietly (no loading screen), when the app
  // comes back after a few minutes away, when the connection returns, and when a photo fails to load.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  useEffect(() => {
    if (service.mode === 'unconfigured' || storefrontSlug || legalPage) return;
    let alive = true, busy = false, hiddenAt = 0, last = Date.now();
    async function resign(force) {
      if (busy || (!force && Date.now() - last < 30000)) return;
      busy = true;
      try {
        const assets = itemsRef.current.flatMap(item => item.media || []).filter(asset => asset.path);
        if (!assets.length) return;
        const fresh = await service.signMediaUrls(assets);
        const urls = new Map(fresh.filter(asset => asset.url).map(asset => [asset.path, asset.url]));
        if (alive && urls.size) setItems(current => current.map(item => ({ ...item, media: (item.media || []).map(asset => urls.has(asset.path) ? { ...asset, url: urls.get(asset.path) } : asset) })));
        last = Date.now();
      } catch { /* try again the next time */ } finally { busy = false; }
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      if (hiddenAt && Date.now() - hiddenAt > 5 * 60 * 1000) { hiddenAt = 0; resign(true); }
    };
    const onOnline = () => resign(true);
    const onStale = () => resign(false);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    window.addEventListener('credabilia:media-stale', onStale);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('online', onOnline); window.removeEventListener('credabilia:media-stale', onStale); };
  }, []);
  // Keep the bell live: look again every minute and whenever the tab comes back into view. When something new or finished shows up, the lists the
  // bell points at are reloaded quietly (no loading screen), so clicking an item finds it there.
  useEffect(() => {
    if (service.mode !== 'live' || !session || storefrontSlug || legalPage) return;
    let alive = true, running = false;
    async function look() {
      if (running || document.visibilityState !== 'visible') return;
      running = true;
      try {
        const next = await service.myNotifications();
        if (!alive || notificationSignature(next) === notificationsSignature.current) return;
        const [myPurchases, mySales, myOpenBuyRequests, myBuyRequests, myPayoutStatus, myEnded] = await Promise.all([
          service.myPurchases(), service.mySales(), service.myOpenBuyRequests(), service.myBuyRequests(),
          service.myPayoutStatus().catch(() => []), service.myEndedListings().catch(() => [])]);
        if (!alive) return;
        setNotifications(next); setPurchases(myPurchases); setSales(mySales); setBuyRequests(myOpenBuyRequests); setSellerBuyRequests(myBuyRequests);
        inbox.reload(); setPayoutStatus(myPayoutStatus); setEndedListings(myEnded);
      } catch { /* a missed check is fine; the next one tries again */ } finally { running = false; }
    }
    const timer = setInterval(look, 60000);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('focus', look);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); };
  }, [session]);
  // "Managed by Credabilia" asks for an account first (/?join=handled): sign in or create one, then go back to the request. The note is kept
  // for this tab so it survives a Google or Apple sign-in, which leaves the page and comes back.
  useEffect(() => {
    if (!authReady || storefrontSlug || legalPage) return;
    try {
      if (new URLSearchParams(window.location.search).get('join') === 'handled') { sessionStorage.setItem('credabilia-join-handled', '1'); window.history.replaceState({}, '', window.location.pathname); }
      if (!sessionStorage.getItem('credabilia-join-handled')) return;
      if (!session) { setModal(current => current || 'login'); return; }
      sessionStorage.removeItem('credabilia-join-handled');
    } catch { return; }
    window.location.assign('/sell-for-me');
  }, [authReady, session]);
  // A Trusted dealer's upload page sends them here (/?payouts=setup): sign in with the emailed code if needed, then the usual payout setup opens.
  useEffect(() => {
    if (!authReady || service.mode !== 'live' || storefrontSlug || legalPage) return;
    if (new URLSearchParams(window.location.search).get('payouts') !== 'setup') return;
    if (!session) { setModal(current => current || 'login'); return; }
    if (!profile) return;
    window.history.replaceState({}, '', window.location.pathname);
    beginPayoutSetup();
  }, [authReady, session, profile]);
  useEffect(() => {
    if (!authReady || service.mode !== 'live' || storefrontSlug || legalPage) return;
    const params = new URLSearchParams(window.location.search);
    const checkout = params.get('checkout'), stripeSession = params.get('session');
    const onboarding = params.get('stripe_onboarding');
    if (checkout === 'success' && stripeSession) {
      window.history.replaceState({}, '', window.location.pathname);
      setNotice('Finalizing your purchase…');
      (async () => {
        for (let i = 0; i < 5; i++) {
          try {
            const result = await service.confirmCheckout(stripeSession);
            if (result.status === 'completed') { setNotice('Purchase complete — this item is now in your collection.'); refresh(); return; }
          } catch (err) { setError(err.message); return; }
          await new Promise(resolve => setTimeout(resolve, 1500));
        }
        setNotice('Your payment is still processing. Check your collection shortly.');
      })();
    } else if (checkout === 'cancel' && stripeSession) {
      window.history.replaceState({}, '', window.location.pathname);
      service.cancelCheckout(stripeSession).catch(() => {});
      setNotice('Checkout canceled. The item is available again.');
      refresh();
    } else if (onboarding === 'return' || onboarding === 'refresh') {
      window.history.replaceState({}, '', window.location.pathname);
      service.refreshStripeOnboardingStatus()
        .then(result => { setNotice(result.charges_enabled ? 'Payout details saved.' : 'Stripe is reviewing your details.'); refresh(); })
        .catch(err => setError(err.message));
    }
  }, [authReady]);
  const appliedItemParam = useRef(false), soldLookupStarted = useRef(false);
  // Emails link to /?conversation=<id> (new message, item delivered). Open that conversation once the member is signed in; the id is
  // remembered across the sign-in redirect.
  const conversationParamApplied = useRef(false);
  useEffect(() => {
    if (conversationParamApplied.current || !authReady || loading || storefrontSlug || legalPage) return;
    let id = null;
    try {
      id = new URLSearchParams(window.location.search).get('conversation');
      if (id) { sessionStorage.setItem('credabilia-open-conversation', id); window.history.replaceState({}, '', window.location.pathname); }
      else id = sessionStorage.getItem('credabilia-open-conversation');
    } catch {}
    if (!id || !session) return;
    conversationParamApplied.current = true;
    try { sessionStorage.removeItem('credabilia-open-conversation'); } catch {}
    setFocusConversationId(id); setWorkspace('messages'); setSelectedId(null);
  }, [authReady, loading, session]);
  useEffect(() => {
    if (appliedItemParam.current || soldLookupStarted.current || loading) return;
    const params = new URLSearchParams(window.location.search);
    // Prefer the new /item/<id> path; fall back to the older ?item= query param still used by
    // already-sent push notifications and any bookmarked/shared links from before this existed.
    const itemId = itemPathId || params.get('item');
    if (itemId) {
      appliedItemParam.current = true;
      // A listing under an open buy request is 'pending', not 'active', so it won't be in items --
      // check buyRequests too so a push notification's deep link still resolves after a fresh load.
      if (items.some(item => item.id === itemId) || buyRequests.some(r => r.listing_id === itemId)) {
        setSelectedId(itemId);
        if (!itemPathId) window.history.replaceState({}, '', `/item/${itemId}`); // upgrade an old ?item= link to the real path
      } else if (itemPathId) {
        // Not an active listing -- it may have sold since the link was shared. Show the Sold page if so,
        // otherwise (stale/bad link) fall back to browse rather than a dead detail view.
        appliedItemParam.current = false; soldLookupStarted.current = true;
        service.soldListing(itemPathId).then(sold => {
          if (sold) setSoldPreview(sold); else window.history.replaceState({}, '', '/');
        }).catch(() => window.history.replaceState({}, '', '/')).finally(() => { appliedItemParam.current = true; });
      } else {
        window.history.replaceState({}, '', window.location.pathname); // old behavior: just strip the query param
      }
    } else appliedItemParam.current = true; // arrived somewhere else: nothing to wait for. Without this the address stuck on the first item opened.
  }, [items, loading]);
  // Keeps the address bar in sync with whichever item is open, from every entry point (item-card
  // click, notification, relist redirect, etc.) without touching each of those call sites --
  // they all already just call setSelectedId. Skipped on the storefront/legal-page branches below,
  // which never touch selectedId and would otherwise have this overwrite their own URL with '/'.
  useEffect(() => {
    if (!authReady || storefrontSlug || legalPage || viewKey) return;
    // A direct /item/<id> load must wait for the deep-link effect above to resolve it (items has
    // to fetch first) before this starts managing the URL -- otherwise this fires first with
    // selectedId still null and immediately overwrites the good incoming URL with '/'.
    if (itemPathId && !appliedItemParam.current) return;
    if (soldPreview) return;
    // A category has its own address (/category/sports), so a filtered view can be shared and opened directly.
    const target = selectedId ? `/item/${selectedId}` : pathForBrowse(category);
    if (window.location.pathname !== target) window.history.pushState(null, '', target);
  }, [selectedId, category, authReady, items, soldPreview, viewKey]);
  // Share-link previews (crawlers) get real per-page meta from the Vercel routing middleware --
  // this just keeps the browser tab title honest for an actual visitor, who never sees that HTML.
  // The same title, description and canonical a crawler is given (middleware.js), so the page's head always matches its address. Pages that manage their own head (the seller
  // page, podcast, storefronts) are left to themselves.
  useEffect(() => {
    if (legalPage === 'sell' || legalPage === 'podcast' || legalPage === 'podcast-episode') return;
    if (legalPage) {
      const page = STATIC_PAGES[legalPage];
      if (page) setPageHead({ title: page.title, description: page.description });
      return;
    }
    if (storefrontSlug || viewKey) return; // a member's page and the Account pages set their own
    const item = selectedId && items.find(x => x.id === selectedId);
    if (item) { const seo = listingSeo(item); setPageHead({ title: seo.title, description: seo.description, pathname: '/item/' + item.id }); }
    else if (selectedId || (itemPathId && !appliedItemParam.current)) return; // an item is opening but has not loaded: keep what is there rather than flash the home page's text
    else if (category !== 'All items') setPageHead({ title: categoryPageTitle(category), description: categoryDescription(category, items.filter(x => x.category === category && x.status === 'active').length), pathname: pathForBrowse(category) });
    else setPageHead({ title: 'Credabilia | The Memorabilia Kingdom', description: HOME_DESCRIPTION, pathname: '/' });
  }, [selectedId, items, category, viewKey]);
  // Restores native browser back/forward support for item views.
  useEffect(() => {
    const onPopState = () => {
      lastPop.current = Date.now(); setPath(window.location.pathname);
      const segments = window.location.pathname.split('/').filter(Boolean);
      setSelectedId(segments.length === 2 && segments[0] === 'item' ? segments[1] : null);
      setCategory(categoryFromPath(window.location.pathname) || 'All items'); // back/forward restores the category view too
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  // A visitor who clicked "List your first item" on /sell lands here with a stored intent: send them through
  // sign-in (the flag survives the Google redirect) and straight into the listing form. Expires after a day so an
  // abandoned visit doesn't pop the form open weeks later.
  const loginPrompted = useRef(false);
  useEffect(() => {
    if (!authReady || storefrontSlug || legalPage) return;
    let started = null;
    try { started = Number(localStorage.getItem(LIST_INTENT_KEY)); } catch { setListHandoff(false); return; }
    if (!started) { setListHandoff(false); return; }
    if (Date.now() - started > 24 * 60 * 60 * 1000) { try { localStorage.removeItem(LIST_INTENT_KEY); } catch {} setListHandoff(false); return; }
    // Not signed in: ask straight away. There is no reason to wait for the marketplace to finish loading behind it.
    if (!session) { if (!loginPrompted.current) { loginPrompted.current = true; setModal('login'); } return; }
    if (loading || !profile) return; // signed in: the profile has to be loaded to know whether they can sell
    const which = takeTappedListing();
    try { localStorage.removeItem(LIST_INTENT_KEY); } catch {}
    setListHandoff(false);
    if (profile.can_sell) setModal(which); else setError('Your account does not have selling permission.');
  }, [authReady, loading, session, profile]);
  // /?view=requests (the "Buy Request Received" email's button) opens the seller's Requests tab. Remembered in
  // localStorage like the list intent above, because signing in redirects back to the bare site address.
  useEffect(() => {
    if (!authReady || loading || storefrontSlug || legalPage) return;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('view') === 'requests') {
        localStorage.setItem(REQUESTS_INTENT_KEY, String(Date.now()));
        params.delete('view');
        window.history.replaceState({}, '', window.location.pathname + (params.toString() ? '?' + params : '') + window.location.hash);
      }
      const started = Number(localStorage.getItem(REQUESTS_INTENT_KEY));
      if (!started) return;
      if (Date.now() - started > 24 * 60 * 60 * 1000) { localStorage.removeItem(REQUESTS_INTENT_KEY); return; }
      if (!session) { if (!loginPrompted.current) { loginPrompted.current = true; setModal('login'); } return; }
      localStorage.removeItem(REQUESTS_INTENT_KEY);
      setWorkspace('seller'); setSellerTab('requests'); setSelectedId(null);
    } catch { /* storage unavailable: the link just opens the site */ }
  }, [authReady, loading, session]);
  // The phone apps' notifications. A tap (also the one that opens the app) reloads first, so the new sale, message or bid is there to open.
  useEffect(() => service.onPushTap?.(url => { setPushTap({ url }); refresh(); }), []);
  // Opening the app signed in keeps this phone's registration fresh; if the session ended by itself, this phone is unhooked.
  useEffect(() => {
    if (!authReady) return;
    const job = session ? service.refreshPushDevice?.() : service.forgetPushDevice?.();
    job?.catch(() => {}); // alerts are never a reason to show an error here
  }, [authReady, session?.user?.id]);
  useEffect(() => {
    if (!pushTap || !authReady || !session || !profile || loading || loadedRevision !== revision) return;
    const target = pushLinkTarget(pushTap.url);
    // A listing alert may have to resolve to its conversation after the catalog loads.
    if (target && target.kind !== 'conversation' && !inbox.ready && !inbox.error) return;
    setPushTap(null);
    if (!target) return;
    setModal(null);
    if (target.kind === 'conversation') { setWorkspace('messages'); setSelectedId(null); setFocusConversationId(target.id); return; }
    // The bell already knows where each kind of order alert leads (to ship, requests, ended auctions...).
    const waiting = notifications.find(n => n.listing_id === target.id && n.kind !== 'message') || notifications.find(n => n.listing_id === target.id);
    if (waiting) { focusNotification(waiting); return; }
    if (items.some(item => item.id === target.id) || buyRequests.some(r => r.listing_id === target.id)) { setWorkspace('collector'); setSelectedId(target.id); return; }
    const thread = conversations.find(c => c.listing_id === target.id);
    setWorkspace('messages'); setSelectedId(null); if (thread) setFocusConversationId(thread.id);
  }, [pushTap, authReady, session, profile, loading, loadedRevision, revision, inbox.ready, inbox.error]);
  if (service.mode === 'unconfigured') return <main className="setup"><div className="brand"><Brand/></div><h1>The new foundation is ready to connect.</h1><p>Configure your Supabase project URL and public publishable key to enable email sign-in. Local development also includes a separate sample workspace.</p><p>See README.md for the Supabase setup steps. No real accounts are active in this build yet.</p></main>;
  if (legalPage === 'terms') return <TermsPage/>;
  if (legalPage === 'dealer-agreement') return <DealerAgreementPage/>;
  if (legalPage === 'handled') return <HandledPage service={service}/>;
  if (legalPage === 'dealer-upload') return <DealerUploadPage token={window.location.pathname.split('/')[3]}/>;
  if (legalPage === 'dealer-label') return <DealerLabelPage token={window.location.pathname.split('/')[3]}/>;
  if (legalPage === 'dealer-answer') return <DealerAnswerPage token={window.location.pathname.split('/')[3]} preferred={new URLSearchParams(window.location.search).get('a')}/>;
  if (legalPage === 'dealer-prices') return <DealerPricePage token={window.location.pathname.split('/')[3]}/>;
  if (legalPage === 'dealer-payouts') return <DealerPayoutPage token={window.location.pathname.split('/')[3]} service={service}/>;
  if (legalPage === 'privacy') return <PrivacyPage/>;
  if (legalPage === 'help') return <HelpPage/>;
  if (legalPage === 'certificate') return <CertificateLookupPage service={service}/>;
  if (legalPage === 'giveaway-rules') return <GiveawayRulesPage/>;
  if (legalPage === 'podcast') return <PodcastPage service={service}/>;
  if (legalPage === 'podcast-episode') return <PodcastEpisodePage service={service} slug={window.location.pathname.slice('/podcast/'.length).replace(/\/+$/, '').toLowerCase()}/>;
  if (legalPage === 'sell') return <SellPage/>;
  if (soldPreview) return <SoldItemPage item={soldPreview} onBack={() => { window.location.href = '/'; }}/>;

  const selected = items.find(item => item.id === selectedId);
  const ownedItem = !selected ? purchases.find(item => item.id === selectedId) : null;
  const pendingBuy = !selected && !ownedItem ? buyRequests.find(r => r.listing_id === selectedId) : null;
  const myRequest = buyRequests.find(r => r.listing_id === selected?.id);
  const own = selected?.seller_id === session?.user.id;
  const previousAudit = audits.find(a => a.listing_id === selectedId && a.listing_version === selected?.version);
  const eligible = workspace === 'seller' ? items.filter(item => item.seller_id === session?.user.id)
    : workspace === 'auditor' ? items.filter(item => item.seller_id !== session?.user.id && !audits.some(a => a.listing_id === item.id))
    : collectionFilter === 'saved' ? items.filter(item => favoriteIds.includes(item.id)) : items;
  // Signed-out website visitors get the landing version of Discover (src/DiscoverHero.jsx); members and the apps keep the usual one.
  const landing = !session && !isNativeApp() && workspace === 'collector';
  const liveAuctions = items.filter(item => item.status === 'active' && item.listing_type === 'auction' && new Date(item.auction_ends_at).getTime() > Date.now() && !listingLocked(item) && !(giveaway && item.id === giveaway.listing_id)).length;
  const showListings = auctions => { setAuctionsOnly(auctions); if (showCollectors) setCollectionFilter('all'); setCategory('All items'); requestAnimationFrame(() => document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth' })); };
  // The giveaway prize is shown only on its own pinned card (and its own page), never as a normal item in the grid.
  const filtered = eligible.filter(item => (category === 'All items' || item.category === category) && listingMatches(item, query) && (!auctionsOnly || workspace !== 'collector' || item.listing_type === 'auction') && !(giveaway && item.id === giveaway.listing_id && workspace !== 'seller'));
  // A fully refunded order is not something the member owns any more (it went back to the seller); it stays in `purchases` for its messages and receipt.
  // Near me never hides anything by default: nearby pickup items come first (nearest first) and everything else, which ships to the buyer, follows.
  // The member can tick "only pickup items near me" for the narrow list.
  const showCollectors = workspace === 'collector' && collectionFilter === 'collectors';
  const nearItems = nearMe && workspace === 'collector' && collectionFilter === 'all' ? nearMeListings(filtered, nearMe.origin, nearMe.radius, stationLocations) : null;
  const nearIds = nearItems ? new Set(nearItems.map(item => item.id)) : null;
  const nearOrdered = nearItems ? (nearMe.onlyNear ? nearItems : [...nearItems, ...filtered.filter(item => !nearIds.has(item.id))]) : null;
  const collectionItems = nearOrdered || filtered;
  // The four real items at the top of Discover.
  const heroItems = workspace === 'collector' ? pickFeatured(items, { locked: listingLocked, skipId: giveaway?.listing_id }) : [];
  // Signed-out website visitors get the store badges at the top of the home page (not on item pages, so the buy button stays high, and never inside the apps).
  const showTopBadges = authReady && !session && !isNativeApp() && workspace === 'collector' && !selectedId;
  // What needs the member right now. Nothing here ever hides an item: the badge count and the steady dot stay until it is done. Only the pulse is
  // limited to what is new, newly active, a day old and still open, or close to its deadline (see notifications.js).
  const ORDER_SELLER_KINDS = ['ship_pending', 'pickup_awaiting_handoff', 'refund_pending']; // orders to ship live in Account > Orders
  const SELLER_KINDS = ['buy_request_pending', 'auction_relist', 'payout_setup'];
  const BUYER_ORDER_KINDS = ['pickup_inspect', 'pickup_code_ready', 'inspect_delivered'];
  const MESSAGES_KINDS = ['message', 'pickup_awaiting_handoff', ...BUYER_ORDER_KINDS];
  // New items from people you follow are the mild kind: they sit in the bell as a steady dot and never make it pulse.
  const loud = notifications.filter(n => n.kind !== 'new_listings' && isLoud(n, seen, clock));
  const glow = kinds => glowClass(notifications.some(n => kinds(n)), loud.some(n => kinds(n)));
  const isKind = list => n => list.includes(n.kind);
  const requestsAttention = notifications.some(isKind(['buy_request_pending']));
  const endedAttention = notifications.some(isKind(['auction_relist']));
  const bellGlow = glow(n => n.kind !== 'message');
  const requestsTabGlow = glow(isKind(['buy_request_pending']));
  const endedTabGlow = glow(isKind(['auction_relist']));
  const sellGlow = glow(isKind(SELLER_KINDS));
  const ownedGlow = glow(isKind(BUYER_ORDER_KINDS));
  const accountGlow = glow(isKind([...ORDER_SELLER_KINDS, ...BUYER_ORDER_KINDS]));
  const ordersSellGlow = glow(isKind(ORDER_SELLER_KINDS));
  const messagesGlow = glow(isKind(MESSAGES_KINDS));
  // A buyer's order needs them (inspect and accept, handoff code ready, package arrived): the order lives in its conversation, so Messages glows,
  // and the item glows in Collect > Owned until they have done it. The card and the buttons at the place of action keep glowing for as long as it is open.
  const ownedNeedsAction = id => notifications.some(n => BUYER_ORDER_KINDS.includes(n.kind) && n.listing_id === id);
  const actionLabels = new Map();
  for (const n of notifications) {
    if (BUYER_ORDER_KINDS.includes(n.kind) && n.conversation_id) {
      actionLabels.set(n.conversation_id, n.kind === 'inspect_delivered' ? 'Review delivery' : n.kind === 'pickup_code_ready' ? 'Pickup code ready' : 'Review pickup');
    } else if (n.kind === 'pickup_awaiting_handoff') {
      const thread = sales.find(x => x.id === n.purchase_id)?.conversation_id;
      if (thread) actionLabels.set(thread, 'Confirm handoff');
    }
  }
  const switchWorkspace = value => { leaveView('/'); if (value === 'seller') markSeen(notifications.filter(isKind(SELLER_KINDS))); if (value === 'messages') markSeen(notifications.filter(isKind(MESSAGES_KINDS))); setWorkspace(value); setSelectedId(null); setSelectedConversationId(null); setCategory('All items'); setQuery(''); setAuctionsOnly(false); setNearMe(null); setNearMeOpen(false); setError(''); setCollectionFilter('all'); setSellerTab(value === 'seller' ? (requestsAttention ? 'requests' : endedAttention ? 'ended' : 'active') : 'active'); window.scrollTo({ top: 0 }); };
  function auditItem(id) { setFocusAuditItemId(id); switchWorkspace('auditor'); }
  async function messageSeller(listingId) {
    if (!session) { setModal('login'); return; }
    setBusy(true); setError('');
    try {
      const conv = await service.getOrCreateConversation(listingId);
      const listing = items.find(item => item.id === listingId);
      setOpenedListing({ ...conv, owner: session.user.id, role: 'buyer', counterparty_name: listing?.seller_name || 'Seller',
        counterparty_slug: listing?.seller_slug, pickup_enabled: listing?.pickup_enabled, pickup_station: listing?.pickup_station });
      setFocusConversationId(conv.id);
      switchWorkspace('messages');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function openOrderConversation(conversationId) { setFocusConversationId(conversationId); switchWorkspace('messages'); }
  function openListingFromThread(listingId) { switchWorkspace('collector'); setSelectedId(listingId); }
  function readConversation(id) {
    inbox.update(list => list.map(c => c.id === id ? { ...c, unread: false } : c));
    setNotifications(list => list.filter(n => n.kind !== 'message' || n.conversation_id !== id));
  }
  async function clearConversation(conversationId) {
    try {
      await service.clearConversation(conversationId);
      inbox.update(list => list.filter(c => c.id !== conversationId));
      setOpenedListing(current => current?.id === conversationId ? null : current);
      setSelectedConversationId(current => current === conversationId ? null : current);
    } catch (err) { setError(err.message); }
  }
  async function loadMore() {
    if (!items.length) return;
    setLoadingMore(true);
    try {
      const last = items[items.length - 1];
      const more = await service.listings({ created_at: last.sort_at || last.created_at, id: last.id }); // sort_at is the paging key: placeholder items sort after real sellers' items
      setItems(list => [...list, ...more]);
      setItemsHasMore(more.length >= LISTINGS_PAGE_SIZE);
    } catch (err) { setError(err.message); } finally { setLoadingMore(false); }
  }
  // The "finish payouts" notification and the Set up payouts button go straight to Stripe's setup page (in the in-app browser on the phone), then
  // re-check the account when the member comes back.
  async function finishPayoutSetup() {
    try { const result = await service.refreshStripeOnboardingStatus(); setNotice(result.charges_enabled ? 'Payout details saved. Your listings are open for buyers.' : 'Stripe is reviewing your details.'); refresh(); }
    catch (err) { setError(err.message); }
  }
  async function beginPayoutSetup() {
    setWorkspace('seller'); setSellerTab('active'); setSelectedId(null);
    if (service.mode !== 'live' || profile?.stripe_details_submitted) { if (profile?.stripe_charges_enabled) setNotice('Your payouts are already connected.'); else if (service.mode === 'live') finishPayoutSetup(); else navigate(accountPath('payouts')); return; }
    if (profile?.stripe_charges_enabled) { setNotice('Your payouts are already connected.'); return; }
    setModal('payout-intro'); // a plain-language screen about what Stripe asks for, before the Stripe page opens
  }
  async function startPayoutOnboarding() {
    setNotice('Opening Stripe…');
    try { const { url } = await service.startStripeOnboarding(); await openExternal(url, { onClosed: finishPayoutSetup }); }
    catch (err) { setNotice(''); setError(err.message); }
  }
  // Opening something you bought (from Account > Orders): an order with a message waiting goes to that conversation, otherwise to the order's own page.
  function openPurchase(item) {
    const order = notifications.find(n => BUYER_ORDER_KINDS.includes(n.kind) && n.listing_id === item.id);
    if (order?.conversation_id) { focusNotification(order); return; }
    leaveView('/'); setWorkspace('collector'); setSelectedId(item.id); window.scrollTo({ top: 0 });
  }
  function focusNotification(n) {
    markSeen([n]);
    setModal(null);
    if (n.kind === 'new_listings') { // one new item opens it; several open the member's profile. Either way the alert is done.
      service.markFollowAlertsSeen(n.seller_id).catch(() => {});
      setNotifications(list => list.filter(x => !(x.kind === 'new_listings' && x.seller_id === n.seller_id)));
      if (n.count > 1 && n.seller_slug) navigate('/' + n.seller_slug);
      else { leaveView('/'); setWorkspace('collector'); setSelectedId(n.listing_id); }
      return;
    }
    if (n.kind === 'message') { setWorkspace('messages'); setSelectedId(null); setFocusConversationId(n.conversation_id); return; }
    if (BUYER_ORDER_KINDS.includes(n.kind) && n.conversation_id) { setWorkspace('messages'); setSelectedId(null); setFocusConversationId(n.conversation_id); return; }
    if (n.kind === 'pickup_awaiting_handoff') { const order = sales.find(x => x.id === n.purchase_id); if (order?.conversation_id) { setWorkspace('messages'); setSelectedId(null); setFocusConversationId(order.conversation_id); return; } }
    if (n.role === 'buyer') { leaveView('/'); setSelectedId(n.listing_id); }
    else if (n.kind === 'buy_request_pending') { setWorkspace('seller'); setSellerTab('requests'); setSelectedId(null); }
    else if (n.kind === 'listing_changes') { setWorkspace('collector'); setSelectedId(n.listing_id); }
    else if (n.kind === 'auction_relist') { setWorkspace('seller'); setSellerTab('ended'); setSelectedId(null); }
    else if (n.kind === 'payout_setup') { beginPayoutSetup(); }
    else if (n.role === 'operator') { if (String(n.kind).startsWith('admin_dealer')) adminPlace.setTab('dealers'); navigate(accountPath('admin')); }
    else { navigate(accountPath('orders')); }
  }
  async function signIn(userId) { setBusy(true); setError(''); try { await service.signIn(userId); setModal(null); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  async function signInApple() { setBusy(true); setError(''); try { await service.signInWithApple(); setModal(null); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  // After the first message to someone: show the new conversation in Messages.
  function openDirectThread(threadId, status) { leaveView('/'); setWorkspace('messages'); setSelectedId(null); setSelectedConversationId(null); setFocusConversationId(threadId); setNotice(status === 'accepted' ? 'Message sent.' : 'Your request is sent. They need to accept before you can keep chatting.'); refresh(); }
  const reloadProfile = () => session ? service.profile(session.user.id).then(setProfile).catch(() => {}) : Promise.resolve();
  async function signOut() { try { await service.signOut(); switchWorkspace('collector'); setNotice('You’re signed out.'); } catch (err) { setError(err.message); } }
  const giveawayItem = giveaway ? items.find(item => item.id === giveaway.listing_id) : null;
  // Opening an item replaces the list on the same page, so the browser keeps the old scroll position and the item page used to appear part-way down. Always start at the top.
  useEffect(() => { if (selectedId) window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }, [selectedId]);
  const isAdminUser = session?.user?.email === 'kingcredion@credabilia.com'; // same check as the Admin page in the Account section; the database also requires an operator
  const [firstListingUntil, setFirstListingUntil] = useState(() => firstListingDismissedUntil());
  const [celebratedItemId, setCelebratedItemId] = useState(null);
  // After publishing, a pop-up offers an evidence video once (optional). It waits for the first-listing celebration to close.
  const [videoInviteId, setVideoInviteId] = useState(null);
  const afterPublishPrompt = () => (videoInviteId && service.videoSupported ? 'evidence-video' : null);
  const closeVideoPrompt = () => { setModal(null); setVideoInviteId(null); };
  const showFirstListing = shouldShowFirstListing({ live: service.mode === 'live' || service.mode === 'demo', session, profile, isAdmin: isAdminUser, workspace, hasListed: hasEverListed({ items, endedListings, sales, userId: session?.user.id }), dismissedUntil: firstListingUntil });
  async function enterGiveaway(stateCode) { setGiveawayBusy(true); try { const next = await service.enterGiveaway(stateCode); setGiveaway(next); return next; } finally { setGiveawayBusy(false); } }
  function openGiveawayEntry() { if (!session) { rememberGiveawayIntent(); setModal('login'); return; } setModal('giveaway-enter'); }
  // Right after sign-in the profile is still loading; a tap on "Create a listing" then waits for it instead of reporting a missing permission (Clarity: ad visitor's tap did nothing).
  function openSellForm(which) { if (!session) { rememberTappedListing(which); setModal('login'); } else if (!profile) { setNotice('Getting your account ready…'); setCreateWhenReady(which); } else if (profile.can_sell) setModal(which); else setError('Your account does not have selling permission.'); }
  function openCreate() { openSellForm('create'); }
  // "Sell this" on a collection item (see Collection.jsx): the same relist form, filled in from the item.
  const [collectionRelist, setCollectionRelist] = useState(null);
  useEffect(() => {
    const handler = event => { setCollectionRelist(event.detail); openSellForm('relist-collection'); };
    window.addEventListener('credabilia:sell-from-collection', handler);
    return () => window.removeEventListener('credabilia:sell-from-collection', handler);
  });
  function openBulkCreate() { openSellForm('bulk-create'); }
  useEffect(() => { if (createWhenReady && profile) { const which = createWhenReady; setCreateWhenReady(null); setNotice(''); if (profile.can_sell) setModal(which); else setError('Your account does not have selling permission.'); } }, [createWhenReady, profile]);
  useEffect(() => { if (createWhenReady && !session) setCreateWhenReady(null); }, [createWhenReady, session]);
  async function toggleFavorite(listingId) {
    if (!session) { setModal('login'); return; }
    try { const now = await service.toggleFavorite(listingId); setFavoriteIds(ids => now ? [...ids, listingId] : ids.filter(id => id !== listingId)); }
    catch (err) { setError(err.message); }
  }
  async function buyNow(listingId, shippingAddress, applyCreditCents, wantInsurance, fulfillmentMethod, shippingChoice, disclosureAck) {
    if (!session) { setModal('login'); return; }
    setBusy(true); setError('');
    try {
      const result = await service.startCheckout(listingId, shippingAddress, applyCreditCents, wantInsurance, fulfillmentMethod, shippingChoice, disclosureAck);
      if (result?.url) { window.location.href = result.url; return; }
      setNotice('Purchase complete — this item is now in your collection.'); setSelectedId(null); refresh();
    } catch (err) { setError(err.message); }
    setBusy(false);
  }
  async function requestToBuy(listingId) {
    if (!session) { setModal('login'); return; }
    setBusy(true); setError('');
    try {
      const r = await service.requestToBuy(listingId);
      trackEvent('request_to_buy', { category: selected?.category || 'none' });
      setBuyRequests(list => [...list.filter(x => x.listing_id !== listingId), { ...r, title: selected?.title, category: selected?.category, price_cents: selected?.price_cents, media: selected?.media }]);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  async function respondToBuyRequestAction(requestId, available) {
    setBusy(true); setError('');
    try {
      await service.respondToBuyRequest(requestId, available);
      setSellerBuyRequests(list => list.filter(r => r.id !== requestId));
      setNotice(available ? 'The buyer has been notified — they can now complete checkout.' : 'The buyer has been notified this item is no longer available.');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <div className="app">
    {listHandoff && !error && (!authReady || !session || loading || !profile) && <div className="list-handoff" role="status" aria-live="polite">
      <span className="brand" aria-label="Credabilia"><Brand/></span>
      <h1>List your first item</h1>
      <p>King Credion drafts your listing from your photos. You review it before anything goes live.</p>
      <p className="list-handoff-note">{authReady && !session ? 'Sign in to continue.' : 'Getting things ready…'}</p>
    </div>}
    {updateReady && <div className="update-banner" role="status"><span>A new version of Credabilia is ready.</span><button type="button" onClick={() => window.location.reload()}>Refresh</button></div>}
    {service.mode === 'demo' && <div className="demo-banner"><span><span className="live-dot"/> LOCAL PREVIEW <span className="banner-detail">· Sample items and two practice accounts. No real login or purchases.</span></span><button onClick={async () => { await service.reset(); setSelectedId(null); setWorkspace('collector'); refresh(); }}>Reset demo</button></div>}
    <header className={showTopBadges ? 'topbar with-store-badges' : 'topbar'}>
      <button className="brand" onClick={() => switchWorkspace('collector')} aria-label="Credabilia home"><Brand plain/></button>
      <nav aria-label="Main navigation"><button className={view?.kind !== 'account' && workspace === 'collector' ? 'nav-current' : ''} onClick={() => switchWorkspace('collector')}>Discover</button><button className={view?.kind !== 'account' && workspace === 'auditor' ? 'nav-current' : ''} onClick={() => switchWorkspace('auditor')}>Rewards</button></nav>
      {showTopBadges && <TopStoreBadges/>}
      <div className="account-actions"><ThemeToggle/>{session && <button className="icon-button king-credion-button" aria-label="Ask King Credion" title="Ask King Credion" onClick={() => setModal('support')}><img src="/brand/king-credion-assistant-v4-192.webp" alt="" style={{objectFit:'contain'}}/></button>}{session && <NotificationBell notifications={notifications} onNavigate={focusNotification} glow={bellGlow} onOpen={markSeen} freshKeys={loud.map(notificationKey)}/>}{session ? <><button className={`avatar${profile?.avatar_path ? ' has-photo' : ''}`} aria-label="Your hub" title={profile?.display_name} onClick={() => navigate('/account')}>{profile?.avatar_path ? <Avatar name={profile.display_name} url={service.avatarUrl(profile.avatar_path)} size={34}/> : profile?.display_name?.slice(0,1) || 'C'}</button><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={18}/></button></> : <button className="primary compact" onClick={() => setModal('login')} disabled={!authReady}>Sign in <ArrowUpRight size={16}/></button>}</div>
    </header>
    <div className="page-layout">
      <aside className="sidebar">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <div className="workspace-list" role="group" aria-label="Choose workspace">{WORKSPACES.map((value, index) => { const Icon = [Compass, Store, Gift, MessageCircle][index]; const label = { collector: 'Discover', seller: 'Sell', auditor: 'Rewards', messages: 'Messages' }[value]; return <button key={value} aria-pressed={view?.kind !== 'account' && workspace === value} onClick={() => switchWorkspace(value)} className={`${view?.kind !== 'account' && workspace === value ? 'workspace selected' : 'workspace'}${value === 'seller' && workspace !== 'seller' ? sellGlow : value === 'messages' && workspace !== 'messages' ? messagesGlow : ''}`}><Icon size={19}/><span>{label}</span>{workspace === value && <span className="selected-dot"/>}</button>; })}</div>
        <p className="workspace-note">One account.<br/>Every side of collecting.</p>
        <div className="learning-card"><BookOpen size={23}/><h3>Build your eye.</h3><p>Look closely. Ask questions. Let the evidence guide you.</p><button onClick={() => setModal('learn')}>A guide to auditing <ArrowUpRight size={15}/></button></div>
        <div className="progress-card"><span>PARTICIPATION XP</span><strong>{profile?.xp ?? '—'} <Sparkles size={17}/></strong><p>Learning and participation.<br/>Not an expertise rating.</p></div>
        <div className="progress-card"><span>LEARNING XP</span><strong>{profile?.learning_xp ?? '—'} <BookOpen size={17}/></strong><p>Trivia and study.<br/>Separate from participation XP.</p></div>
        <div className="sidebar-bottom"><ShieldCheck size={16}/><span>Curiosity meets credibility.</span></div>
      </aside>
      <main>
        {error && <div className="message error" role="alert"><AlertCircle size={18}/><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}
        {giveawayWin && <GiveawayWinBanner win={giveawayWin} onClaim={() => setModal('giveaway-claim')}/>}
        {notice && <div className="message success" role="status"><Check size={18}/><span>{notice}</span><button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={16}/></button></div>}
        {view?.kind === 'profile' ? <React.Suspense fallback={<p role="status" className="empty-state">Loading this profile…</p>}><Storefront key={view.slug} slug={view.slug} service={service} session={session} isAdmin={isAdminUser} onBack={goBack} onEdit={() => navigate(accountPath('profile'))} onJoin={() => setModal('login')} onShare={shareProfile} onCopyLink={copyProfileLink} onFollowSeen={memberId => setNotifications(list => list.filter(x => !(x.kind === 'new_listings' && x.seller_id === memberId)))} renderVisitorActions={store => <><MessageMemberButton store={store} onStarted={openDirectThread}/><ReportButton targetType="user" targetId={store.id} label="Report"/><BlockSellerButton sellerId={store.id} noun="user"/></>}/></React.Suspense>
        : view?.kind === 'account' ? <AccountSection page={view.page} profile={profile} session={session} onNavigate={navigate} onSignOut={signOut} onConnectPayouts={() => setModal('payout-intro')} onChanged={reloadProfile} sales={sales} notifications={notifications} items={items} onOpenNotification={focusNotification} onCreate={openCreate} onOpenRewards={() => switchWorkspace('auditor')} orders={{ sales, purchases, needsAction: ownedNeedsAction, onOpenPurchase: openPurchase, sellGlow: ordersSellGlow, buyGlow: ownedGlow, startTab: !sales.length && purchases.length ? 'buying' : (notifications.some(isKind(BUYER_ORDER_KINDS)) && !notifications.some(isKind(ORDER_SELLER_KINDS)) ? 'buying' : 'selling'), onSeen: tab => markSeen(notifications.filter(isKind(tab === 'selling' ? ORDER_SELLER_KINDS : BUYER_ORDER_KINDS))), renderSale: sale => <SoldItemCard key={sale.id} sale={sale} payout={payoutByPurchase[sale.id]} onOpenMessages={openOrderConversation} session={session} onShipped={shipped => setSales(list => list.map(x => x.id === shipped.id ? shipped : x))} onRefundChanged={refresh} focusConversationId={focusConversationId} onFocused={() => setFocusConversationId(null)}/> }}/>
        : workspace === 'auditor' ? <>
          {showFirstListing && <FirstListingCard onStart={openCreate} onDismiss={() => { dismissFirstListing(); setFirstListingUntil(firstListingDismissedUntil()); }} payoutsReady={!!profile?.stripe_charges_enabled} compact/>}
          <section className="hero rewards-hero mural-hero"><div className="hero-copy"><p className="eyebrow"><span className="small-line"/>REWARDS</p><h1>Earn as you help.<br/><em>Spend it at checkout.</em></h1><p>Finish setup, list and sell, invite friends and audit items to earn Credion Coins, giveaway tickets and XP.</p></div><HeroMural scene="rewards"/></section>
          {giveaway && <div className="discover-promo rewards-giveaway"><GiveawayCard giveaway={giveaway} item={giveawayItem} busy={giveawayBusy} onOpen={() => giveawayItem ? setSelectedId(giveawayItem.id) : window.location.assign('/item/' + giveaway.listing_id)} onEnter={openGiveawayEntry} isAdmin={isAdminUser} inApp={isNativeApp()}/></div>}
          <RewardsHome service={service} session={session} profile={profile} onNeedLogin={() => setModal('login')} onConnectPayouts={() => setModal('payout-intro')} onCreate={openCreate} onNotice={setNotice} onJumpToAudit={() => document.getElementById('audit-queue')?.scrollIntoView({ behavior: 'smooth' })}/>
          <h2 id="audit-queue" className="audit-heading"><ClipboardCheck size={20}/> Audit items</h2>
          <section className="community-note"><div className="note-icon"><BookOpen size={25}/></div><div><h3>Look closer before you decide.</h3><p>A quick guide to observing evidence, checking the story, and naming what's missing.</p></div><button className="icon-button" aria-label="Read the auditing guide" onClick={() => setModal('learn')}><ArrowUpRight size={24}/></button></section>
          <AuditQueue key={session?.user?.id || 'anon'} items={filtered} session={session} profile={profile} onNeedLogin={() => setModal('login')} onAudited={result => { setNotice(result.xp_earned ? 'Audit recorded. +5 participation XP.' : 'Your audit is already recorded.'); refresh(); }} focusItemId={focusAuditItemId} onFocused={() => setFocusAuditItemId(null)}/>
        </> : workspace === 'messages' ? <>
          <div className="clarity-contents" data-clarity-mask="True">
            <MessagesInbox key={session?.user.id || 'guest'} onOpenProfile={slug => navigate(profilePath(slug))}
              inbox={inbox} session={session} service={service} focusConversationId={focusConversationId}
              onFocused={() => setFocusConversationId(null)} selectedConversationId={selectedConversationId}
              onSelect={setSelectedConversationId} onOpenListing={openListingFromThread} onRead={readConversation}
              onClear={clearConversation} purchases={purchases} sales={sales} payoutByPurchase={payoutByPurchase}
              actionLabels={actionLabels} onOrderChanged={refresh} onSignIn={() => setModal('login')}
              onBrowse={() => switchWorkspace('collector')} openedListing={openedListing}/>
          </div>
          {!selectedConversationId && session && <PhoneAlertsPrompt service={service} userId={session.user.id}/>}
        </> : selected ? <>
          {arrivedOnItemLink && !session && !isNativeApp() && <GetAppStrip/>}
          <button className="back-button" onClick={() => setSelectedId(null)}><ArrowLeft size={17}/>Back to listings</button>
          {/* The giveaway details and rules are the first thing on the prize's page, above the photo. */}
          {giveaway && selected.id === giveaway.listing_id && <GiveawayPanel giveaway={giveaway} item={selected} referral={referralInfo} busy={giveawayBusy} onEnter={openGiveawayEntry} isAdmin={isAdminUser}/>}
          {own && selected.status==='needs_review' && <p className="field-note">Only visible to you right now — this needs a quick review before buyers can see it. {selected.needs_review_reason || "It didn't clearly look like a collectible."} Edit it to add more detail and resubmit.</p>}
          {own && profile?.can_sell && <button className="text-button" onClick={()=>setModal('edit')}>Edit listing</button>}
          {own && profile?.can_sell && <DeleteListingButton item={selected} onDeleted={()=>{setSelectedId(null);setNotice('Your listing has been deleted.');refresh();}}/>}
          <div className="detail-grid item-layout"><div className="detail-media"><div className="detail-photo"><ReservedPhoto reserved={selected.status === 'pending' && !buyRequests.some(r => r.listing_id === selected.id)}><LockedPhoto locked={listingLocked(selected)}>{selected.media?.some(asset=>asset.kind==='item') ? <PhotoGallery service={service} key={selected.id} media={selected.media} title={selected.title}/> : <ItemArt kind={selected.artwork} category={selected.category} large/>}</LockedPhoto></ReservedPhoto></div><ListingVideo key={selected.id+'video'} item={selected} service={service} isOwner={!!own} onChanged={refresh}/><div className="detail-proof"><PhotoGallery service={service} key={selected.id+'cert'} media={selected.media} kind="certificate" title={selected.title}/>{selected.media?.some(asset=>asset.kind==='signature') && <div className="evidence-box"><p className="field-note">Signature close-up</p><PhotoGallery service={service} key={selected.id+'sig'} media={selected.media} kind="signature" title={selected.title}/>{selected.signature_ai_label ? <KingOpinion label={selected.signature_ai_label} note={selected.signature_ai_note}/> : <SignatureLibraryNotice/>}</div>}</div></div><section className="item-info"><span className="pill">{selected.category}</span>{selected.king_collection && <span className="king-badge"><Crown size={12}/>King's Collection</span>}<div className="item-title-row"><h1>{selected.title}</h1><button type="button" className="text-button item-share" onClick={() => shareItem(selected)}><Share2 size={16}/>Share</button></div>{selected.attributes?.subject && selected.media?.some(asset=>asset.kind==='signature') && <p className="signer-badge"><img className="signed-by-quill" src="/brand/signed-by-quill-v2-600.webp" alt="" aria-hidden="true"/> Signed by {selected.attributes.subject}</p>}<p className="seller-name">Shared by {selected.seller_slug ? <a className="seller-link" href={profilePath(selected.seller_slug)} onClick={openProfileLink(selected.seller_slug)}><Avatar name={selected.seller_name} url={selected.seller_avatar_url} size={22}/>{selected.seller_name}</a> : selected.seller_name}{selected.seller_rating_count > 0 && <> · <RatingStars value={selected.seller_rating_avg} count={selected.seller_rating_count}/></>} · Member since {new Date(selected.seller_member_since).getFullYear()}{selected.seller_sales_count > 0 && <> · {selected.seller_sales_count} {selected.seller_sales_count === 1 ? 'sale' : 'sales'}</>}</p>{selected.trusted_dealer && <DealerBadge className="dealer-badge-row"/>}<SellerReviewsPeek key={`seller-reviews-${selected.id}`} listingId={selected.id} count={selected.seller_rating_count} service={service}/>{!(giveaway && selected.id === giveaway.listing_id) && <p className="detail-price">{money(selected.price_cents)}</p>}{selected.listing_type==='auction' && <p className="field-note">{selected.bid_count===0 ? 'Starting bid · ' : 'Current bid · '}{selected.bid_count} {selected.bid_count===1?'bid':'bids'} · {auctionClock(selected)}</p>}{isAdminUser && selected.king_collection && <GiveawayItemControl item={selected} giveaway={giveaway} service={service} onChanged={() => { loadGiveaway(); refresh(); }}/>}{giveaway && selected.id === giveaway.listing_id ? null : !own && <ItemActions item={selected} session={session} service={service} busy={busy} request={myRequest} onCheckout={()=>setModal('checkout-address')} onRequestToBuy={requestToBuy} onMessage={messageSeller} onSignIn={()=>setModal('login')} onBid={refresh}/>}{!own && !(giveaway && selected.id === giveaway.listing_id) && <BuyAssurance item={selected}/>}{session && !own && <button type="button" className="text-button item-save" aria-pressed={favoriteIds.includes(selected.id)} onClick={()=>toggleFavorite(selected.id)}><Heart size={16} fill={favoriteIds.includes(selected.id) ? 'currentColor' : 'none'}/>{favoriteIds.includes(selected.id) ? 'Saved' : 'Save to collection'}</button>}<ListingDescription text={selected.description}/>{session && !own && <div className="item-safety"><ReportButton targetType="listing" targetId={selected.id} label="Report listing"/><BlockSellerButton sellerId={selected.seller_id}/></div>}<div className="item-more">{selected.pickup_enabled && <PickupMeetup station={selected.pickup_station}/>}<ListingDetailSummary item={selected}/><div className="evidence-box"><h3><ShieldCheck size={18}/>Evidence notes</h3><p>{selected.evidence || 'No evidence has been provided yet. Ask for more information before reaching a conclusion.'}</p></div><CertificateDetails item={selected}/><CredibilityDetails item={selected} service={service} session={session} own={own} auditedLabel={previousAudit ? LABELS[previousAudit.verdict] : null} onAudit={()=>auditItem(selected.id)}/><ItemHistory key={selected.id+selected.version} item={selected} service={service}/><TriviaPanel key={selected.id} item={selected} service={service} signedIn={!!session}/><p className="field-note">Community assessments are opinions, not professional authentication.</p></div></section></div>
        </> : ownedItem ? <>
          <button className="back-button" onClick={() => setSelectedId(null)}><ArrowLeft size={17}/>Back to listings</button>
          <div className="detail-grid"><div>{ownedItem.media?.some(asset=>asset.kind==='item') ? <PhotoGallery service={service} key={ownedItem.id} media={ownedItem.media} title={ownedItem.title}/> : <ItemArt category={ownedItem.category} large/>}<PhotoGallery service={service} key={ownedItem.id+'cert'} media={ownedItem.media} kind="certificate" title={ownedItem.title}/>{ownedItem.media?.some(asset=>asset.kind==='signature') && <div className="evidence-box"><p className="field-note">Signature close-up</p><PhotoGallery service={service} key={ownedItem.id+'sig'} media={ownedItem.media} kind="signature" title={ownedItem.title}/>{ownedItem.signature_ai_label ? <KingOpinion label={ownedItem.signature_ai_label} note={ownedItem.signature_ai_note}/> : <SignatureLibraryNotice/>}</div>}</div><section className="item-info"><span className="pill">{ownedItem.category}</span><h1>{ownedItem.title}</h1>{ownedItem.attributes?.subject && ownedItem.media?.some(asset=>asset.kind==='signature') && <p className="signer-badge"><img className="signed-by-quill" src="/brand/signed-by-quill-v2-600.webp" alt="" aria-hidden="true"/> Signed by {ownedItem.attributes.subject}</p>}<p className="seller-name">Purchased {new Date(ownedItem.purchased_at).toLocaleDateString()}</p><p className="detail-price">{money(ownedItem.price_cents)}</p><ListingDescription text={ownedItem.description}/><ListingDetailSummary item={ownedItem}/><PurchasedItemFulfillment item={ownedItem} payout={payoutByPurchase[ownedItem.purchase_id]} onOpenMessages={openOrderConversation}/><BuyerRefundPanel item={ownedItem} onRequested={refresh}/><SellerRatingForm item={ownedItem} onRated={refresh}/><MessageThread conversationId={ownedItem.conversation_id} service={service} session={session} counterpartyLabel="seller" messageCount={ownedItem.message_count} autoOpen={focusConversationId === ownedItem.conversation_id} onFocused={() => setFocusConversationId(null)} onRead={refresh} pickupStation={ownedItem.fulfillment_method === 'pickup' ? ownedItem.pickup_station : null}/><CertificateDetails item={ownedItem}/><button className="primary" onClick={()=>setModal('relist')}><RefreshCw size={16}/>Relist this item</button></section></div>
        </> : pendingBuy ? <>
          <button className="back-button" onClick={() => setSelectedId(null)}><ArrowLeft size={17}/>Back to listings</button>
          <div className="detail-grid"><div>{pendingBuy.media?.some(asset=>asset.kind==='item') ? <PhotoGallery service={service} key={pendingBuy.listing_id} media={pendingBuy.media} title={pendingBuy.title}/> : <ItemArt category={pendingBuy.category} large/>}</div><section className="item-info"><span className="pill">{pendingBuy.category}</span><h1>{pendingBuy.title}</h1><p className="detail-price">{money(pendingBuy.price_cents)}</p>{pendingBuy.status === 'confirmed' ? <><p className="field-note">The seller confirmed this is still available.</p><button className="primary" disabled={busy} onClick={()=>setModal('checkout-address')}>Continue to checkout<ArrowRight size={16}/></button></> : <p role="status" className="field-note">Waiting for the seller to confirm this item is still available…</p>}</section></div>
        </> : <>
          {showFirstListing && <FirstListingCard onStart={openCreate} onDismiss={() => { dismissFirstListing(); setFirstListingUntil(firstListingDismissedUntil()); }} payoutsReady={!!profile?.stripe_charges_enabled} compact={workspace !== 'seller'}/>}
          {workspace === 'collector' ? <>
            <DiscoverHero onShare={shareItem} landing={landing} featured={heroItems} loading={loading} onOpen={id => { setSelectedId(id); window.scrollTo({ top: 0 }); }} onBrowse={() => showListings(false)} onSell={openCreate}/>
            {landing && <><LandingTrust/><LandingWays liveAuctions={liveAuctions} onShop={() => showListings(false)} onBid={() => liveAuctions ? showListings(true) : openCreate()} onSell={openCreate}/></>}
            {giveaway && <div className="discover-promo"><GiveawayCard giveaway={giveaway} item={giveawayItem} busy={giveawayBusy} onOpen={() => giveawayItem ? setSelectedId(giveawayItem.id) : window.location.assign('/item/' + giveaway.listing_id)} onEnter={openGiveawayEntry} isAdmin={isAdminUser} inApp={isNativeApp()}/></div>}
          </> : <section className="hero mural-hero"><div className="hero-copy"><p className="eyebrow"><span className="small-line"/>{workspace === 'seller' ? 'SELL WITH AI' : 'OBSERVATION OVER ASSUMPTION'}</p><h1>{workspace === 'seller' ? <>Snap a photo.<br/><em>AI writes the listing.</em></> : <>Look closer.<br/><em>Share what you see.</em></>}</h1><p>{workspace === 'seller' ? 'Add a photo and AI drafts the title, description and category, and cleans up the background. It can read a certificate for you too. You check everything, set your price and publish.' : 'Help collectors make informed decisions. Review evidence, explain your reasoning, and keep learning.'}</p><img className="ai-marketplace-badge" src="/brand/ai-assisted-marketplace-badge-v2.webp" width="920" height="223" alt="AI Assisted Marketplace"/><button className="primary" onClick={workspace === 'seller' ? openCreate : () => document.getElementById('listings').scrollIntoView({ behavior: 'smooth' })}>{workspace === 'seller' ? 'Create a listing' : 'Explore the audit queue'}<ArrowUpRight size={18}/></button>{workspace === 'seller' && <button className="text-button" onClick={openBulkCreate}><Layers size={16}/>Bulk list items</button>}{workspace === 'seller' && <ManagedButton service={service} session={session}/>}</div><HeroMural scene={workspace === 'seller' ? 'sell' : 'rewards'}/></section>}
          {workspace === 'collector' ? <DiscoverChecks onGuide={() => setModal('learn')}/> : <div className="values-strip"><span><Search size={16}/>Discover the details</span><span><ClipboardCheck size={16}/>Share your perspective</span><span><BookOpen size={16}/>Keep learning</span></div>}
          <section id="listings" className="listings-section"><div className="section-heading"><div><p className="eyebrow">{workspace === 'auditor' ? 'A FRESH PERSPECTIVE' : 'THE COLLECTION'}</p><h2>{workspace === 'seller' ? (sellerTab === 'requests' ? 'Buy requests' : 'Your listings') : workspace === 'auditor' ? 'Ready for a closer look' : collectionFilter === 'saved' ? 'Items you saved' : showCollectors ? 'Collectors to follow' : 'Discover something worth keeping'}</h2></div><span className="item-count" hidden={showCollectors}>{workspace === 'seller' && sellerTab === 'requests' ? sellerBuyRequests.length : collectionItems.length} {(workspace === 'seller' && sellerTab === 'requests' ? sellerBuyRequests.length : collectionItems.length) === 1 ? 'item' : 'items'}</span></div>
            {workspace === 'seller' && session && service.mode === 'live' && <DealerHome service={service}/>}
            {workspace === 'seller' && session && service.mode === 'live' && profile && !profile.stripe_charges_enabled && <div className="evidence-box lock-banner" role="status"><h3><Lock size={16}/> Your listings are locked</h3><p className="field-note">Buyers can see them, but nobody can buy or bid until you connect payouts with Stripe. It takes about five minutes, you can stop and finish later, and everything opens automatically when you're done.</p><button type="button" className="primary" onClick={beginPayoutSetup}>{profile.stripe_details_submitted ? 'Check payout status' : 'Set up payouts'}<ArrowRight size={16}/></button></div>}
            {workspace === 'seller' && session && <div className="categories" aria-label="Your listings"><button aria-pressed={sellerTab === 'active'} className={sellerTab === 'active' ? 'active' : ''} onClick={() => setSellerTab('active')}>Active</button><button aria-pressed={sellerTab === 'requests'} className={`${sellerTab === 'requests' ? 'active' : ''}${sellerTab !== 'requests' ? requestsTabGlow : ''}`} onClick={() => { markSeen(notifications.filter(isKind(['buy_request_pending']))); setSellerTab('requests'); }}>Requests {sellerBuyRequests.length ? `(${sellerBuyRequests.length})` : ''}</button><button type="button" className={ordersSellGlow.trim()} onClick={() => { markSeen(notifications.filter(isKind(ORDER_SELLER_KINDS))); navigate(accountPath('orders')); }}>Orders {sales.filter(x => x.escrow_status !== 'refunded').length ? `(${sales.filter(x => x.escrow_status !== 'refunded').length})` : ''}<ArrowRight size={14}/></button>{(endedListings.length > 0 || sellerTab === 'ended') && <button aria-pressed={sellerTab === 'ended'} className={`${sellerTab === 'ended' ? 'active' : ''}${sellerTab !== 'ended' ? endedTabGlow : ''}`} onClick={() => { markSeen(notifications.filter(isKind(['auction_relist']))); setSellerTab('ended'); }}>Ended {endedListings.length ? `(${endedListings.length})` : ''}</button>}</div>}
            {workspace === 'seller' && sellerTab === 'active' && session && <SellerStorefrontBanner slug={profile?.slug} onSetup={() => navigate(accountPath('profile'))}/>}
            {workspace === 'seller' && sellerTab === 'active' && session && giveaway && <ReferralCard service={service}/>}
            {workspace === 'collector' && <div className="categories" aria-label="Browse"><button aria-pressed={collectionFilter === 'all'} className={collectionFilter === 'all' ? 'active' : ''} onClick={() => setCollectionFilter('all')}><Package size={14}/> Items</button><button aria-pressed={showCollectors} className={showCollectors ? 'active' : ''} onClick={() => setCollectionFilter('collectors')}><UsersRound size={14}/> Collectors</button>{session && <button aria-pressed={collectionFilter === 'saved'} className={collectionFilter === 'saved' ? 'active' : ''} onClick={() => setCollectionFilter('saved')}><Heart size={14}/> Saved</button>}</div>}
            {showCollectors && <React.Suspense fallback={<p role="status" className="empty-state">Loading collectors…</p>}><Collectors service={service} session={session} hasPhoto={!!(profile?.avatar_path || profile?.avatar_url)} onOpen={openProfileLink} onJoin={() => setModal('login')} onEditProfile={() => navigate(accountPath('profile'))}/></React.Suspense>}
            {workspace === 'seller' && sellerTab === 'ended' ? <EndedListings items={endedListings} onChanged={() => { setSellerTab('active'); setNotice('Your item is listed again.'); refresh(); }}/>
              : workspace === 'seller' && sellerTab === 'requests' ? (!sellerBuyRequests.length ? <div className="empty-state"><Layers size={34}/><h3>No buy requests right now.</h3><p>When a buyer wants to purchase one of your active listings, it'll show up here for you to confirm.</p></div>
              : <div className="items-grid">{sellerBuyRequests.map(request => <BuyRequestCard key={request.id} request={request} onResolved={id => setSellerBuyRequests(list => list.filter(r => r.id !== id))}/>)}</div>) : showCollectors ? null : <>
            {collectionFilter !== 'owned' && <div className="filters"><div className="categories" aria-label="Filter by category">{['All items', ...CATEGORIES].map(c => <a key={c} href={pathForBrowse(c)} aria-current={category === c ? 'page' : undefined} className={category === c ? 'active' : ''} onClick={event => { if (isPlainClick(event)) { event.preventDefault(); setCategory(c); } }}>{c}</a>)}{workspace === 'collector' && collectionFilter === 'all' && <button type="button" aria-pressed={auctionsOnly} className={auctionsOnly ? 'active' : ''} onClick={() => setAuctionsOnly(on => !on)}><Gavel size={14}/> Auctions</button>}{workspace === 'collector' && collectionFilter === 'all' && <button type="button" aria-pressed={nearMeOpen || !!nearMe} className={nearMeOpen || nearMe ? 'active' : ''} onClick={() => setNearMeOpen(open => !open)}><MapPin size={14}/> Near me</button>}</div><label className="search"><Search size={17}/><input aria-label="Search listings" value={query} onChange={e => setQuery(e.target.value)} placeholder="Find your next discovery"/></label></div>}
            {workspace === 'collector' && <CollectorResults service={service} query={query}/>}
            {nearMeOpen && workspace === 'collector' && collectionFilter === 'all' && <NearMePanel nearMe={nearMe} savedAddress={profile?.shipping_address} onChange={setNearMe} onClose={() => setNearMeOpen(false)} matchCount={nearItems ? nearItems.length : 0}/>}
            {loading ? <p role="status" className="empty-state">Loading the collection…</p> : !collectionItems.length ? <div className="empty-state"><Layers size={34}/><h3>{nearItems ? 'No pickup items near you.' : workspace === 'seller' ? 'Your first listing starts here.' : collectionFilter === 'saved' ? 'Nothing saved yet.' : 'No items here yet.'}</h3><p>{nearItems ? 'Try a bigger distance, or untick “only pickup items” to see everything that ships.' : workspace === 'seller' ? 'Add a piece and tell its story.' : collectionFilter === 'saved' ? 'Tap the heart on an item to save it here.' : 'Try a different category or search.'}</p>{workspace === 'seller' && <button className="primary" onClick={openCreate}>Create a listing <Plus size={17}/></button>}</div>
              : <><div className="items-grid">{collectionItems.slice(0, cardsShown).map(item => { const Card = collectionFilter === 'owned' ? 'button' : 'a'; return <Card {...(Card === 'a' ? { href: `/item/${item.id}` } : {})} className={`${item.king_collection ? 'item-card king-collection' : 'item-card'}${listingLocked(item) ? ' locked' : ''}${collectionFilter === 'owned' && ownedNeedsAction(item.id) ? ' needs-action attention-glow' : ''}`} key={item.id} onClick={event => { if (!isPlainClick(event)) return; event.preventDefault(); const order = notifications.find(n => BUYER_ORDER_KINDS.includes(n.kind) && n.listing_id === item.id); if (collectionFilter === 'owned' && order?.conversation_id) { focusNotification(order); return; } setSelectedId(item.id); window.scrollTo({ top: 0 }); }} aria-label={`View ${item.title}`}>{collectionFilter === 'owned' && ownedNeedsAction(item.id) && <span className="action-badge">Action needed: open your order</span>}{item.king_collection && <span className="king-badge"><Crown size={12}/>King's Collection</span>}{listingLocked(item) && <span className="lock-overlay"><img src="/brand/royal-lock-v1-optimized.webp" alt="" width="84" height="84"/><span>Seller notified. Waiting on Stripe setup.</span></span>}<div className={item.king_collection ? 'marketplace-photo' : 'marketplace-photo marketplace-photo-trim'}><ItemArt kind={item.artwork} category={item.category} photo={item.media?.find(asset=>asset.kind==='item')?.url} thumbId={item.status === 'active' && !item.sample ? item.id : undefined}/><VideoBadge item={item}/></div><div className={`item-card-content${item.listing_type === 'auction' ? ' has-auction-watermark' : item.attributes?.subject && item.media?.some(asset=>asset.kind==='signature') ? ' has-signature-watermark' : ''}`}><div className="card-meta"><span>{item.category}</span>{collectionFilter === 'owned' ? <span>OWNED</span> : <><span className="listing-type-label">{item.status !== 'needs_review' && item.listing_type === 'auction' && <img className="auction-gavel-icon" src="/brand/auction-gavel-v1.webp" alt="" aria-hidden="true" width="20" height="20"/>}{item.status==='needs_review' ? 'NEEDS REVIEW' : item.listing_type==='auction' ? 'AUCTION' : item.sample ? 'SAMPLE' : 'NEW LISTING'}</span><span className="card-actions"><span role="button" tabIndex={0} className="icon-button card-share" aria-label={`Share ${item.title}`} onClick={event => { event.preventDefault(); event.stopPropagation(); shareItem(item); }} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); shareItem(item); } }}><Share2 size={14}/></span>{session && item.seller_id !== session.user.id && <span role="button" tabIndex={0} className="icon-button" aria-label={favoriteIds.includes(item.id) ? 'Remove from saved' : 'Save to collection'} onClick={event => { event.preventDefault(); event.stopPropagation(); toggleFavorite(item.id); }} onKeyDown={pressOnKey}><Heart size={14} fill={favoriteIds.includes(item.id) ? 'currentColor' : 'none'}/></span>}{session && item.seller_id !== session.user.id && <span role="button" tabIndex={0} className="icon-button" aria-label="Message seller" onClick={event => { event.preventDefault(); event.stopPropagation(); messageSeller(item.id); }} onKeyDown={pressOnKey}><MessageCircle size={14}/></span>}</span></>}</div><h3>{item.title}</h3>{item.trusted_dealer && <DealerBadge/>}{item.pickup_enabled && collectionFilter !== 'owned' && <p className="pickup-badge"><MapPin size={13}/> Local pickup{item.distance_miles != null ? ` · ${formatDistance(item.distance_miles, item.distance_precision)}` : item.pickup_station?.city ? ` · ${item.pickup_station.city}` : ''}</p>}{item.attributes?.subject && item.media?.some(asset=>asset.kind==='signature') && <p className="signer-badge compact"><img className="signed-by-quill" src="/brand/signed-by-quill-v2-600.webp" alt="" aria-hidden="true"/> Signed by {item.attributes.subject}</p>}<p>{collectionFilter === 'owned' ? `Purchased ${new Date(item.purchased_at).toLocaleDateString()}` : item.seller_name}</p>{collectionFilter !== 'owned' && <CredibilityMeter score={item.credibility_score} compact/>}<div className="card-bottom"><strong>{money(item.price_cents)}</strong>{collectionFilter !== 'owned' && (item.listing_type==='auction' ? <span>{listingLocked(item) ? 'Bidding not open yet' : <>{item.bid_count} {item.bid_count===1?'bid':'bids'} · {auctionClock(item)}</>}</span> : <span><ClipboardCheck size={14}/>{item.audit_count || 0} audits</span>)}</div></div></Card>; })}</div>{collectionItems.length > cardsShown && <button type="button" className="text-button load-more" onClick={() => setCardsShown(n => n + CARDS_PER_VIEW)}>Show more ({collectionItems.length - cardsShown} more)</button>}</>}
            {collectionFilter !== 'owned' && itemsHasMore && <button type="button" className="text-button load-more" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button>}
            </>}
          </section>{workspace === 'collector' && <section className="community-note"><div className="note-icon"><ShieldCheck size={25}/></div><div><h3>Confidence grows with evidence.</h3><p>A community opinion is a starting point. For valuable purchases, seek qualified authentication.</p></div></section>}{workspace === 'collector' && !isNativeApp() && <section className="get-app"><h2>Take Credabilia with you</h2>{workspace === 'collector' && !isNativeApp() && <div className="store-links"><a className="app-store-download" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/app-store-badge-en.svg" width="120" height="40" alt="Download on the App Store"/></a><a className="google-play-download" href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/google-play-official-en.png" width="646" height="250" alt="Get it on Google Play"/></a><a className="podcast-badge" href="/podcast"><img src="/brand/kingdom-podcast-badge-v2-640.webp" width="640" height="192" alt="Listen to the Kingdom Podcast" loading="lazy" decoding="async"/></a></div>}</section>}
        </>}
        <footer><span>© {new Date().getFullYear()} Credabilia LLC · 732 S 6th St, Ste 7531, Las Vegas, NV 89101</span><img className="footer-tagline" src="/brand/the-memorabilia-kingdom-gold-quill-v1-optimized.webp" alt="The Memorabilia Kingdom" width="2172" height="724"/><span className="footer-legal"><a href="tel:+18667500255">1 (866) 750-0255</a><a href="/podcast">Podcast</a><a href={isNativeApp() ? 'https://credabilia.com/kingdom' : '/kingdom'}>The Memorabilia Kingdom</a><a href={isNativeApp() ? 'https://credabilia.com/autograph' : '/autograph'}>Autograph guides</a><a href={isNativeApp() ? 'https://credabilia.com/certificate/guides' : '/certificate/guides'}>Certificate guides</a><a href={isNativeApp() ? 'https://credabilia.com/sell/where-to-sell-sports-memorabilia' : '/sell/where-to-sell-sports-memorabilia'}>Where to sell memorabilia</a><a href="/help">Help</a><a href="/terms">Terms</a><a href="/privacy">Privacy</a></span></footer>
      </main>
    </div>
    <BottomNav inHub={view?.kind === 'account'} sellGlow={sellGlow} messagesGlow={messagesGlow} accountGlow={accountGlow} session={session} workspace={workspace} onSwitchWorkspace={switchWorkspace} profile={profile} authReady={authReady} onProfile={() => navigate('/account')} onSignIn={() => setModal('login')}/>
    {modal === 'login' && <Modal className="login-dialog" title={listHandoff ? 'Sign in to list your item' : <img className="login-title-img" src="/brand/the-memorabilia-kingdom-gold-quill-v1-trimmed.webp" width="1024" height="163" alt="The Memorabilia Kingdom"/>} onClose={() => { setModal(null); setListHandoff(false); if (!session) forgetTappedListing(); }}><div className="login-layout"><div className="login-art"><div className="login-sparks" aria-hidden="true">{LOGIN_SPARKS.map((spark, index) => <i key={index} style={{ '--x': spark.x + '%', '--s': spark.size + 'px', '--d': spark.duration + 's', '--delay': spark.delay + 's', '--drift': spark.drift + 'px' }}/>)}</div><img src="/brand/royal-sign-in-gate-v3.webp" width="640" height="640" alt="Open emerald and gold royal gate"/></div><div className="login-form"><p className="muted login-intro">{listHandoff ? 'One quick sign-in, then King Credion drafts your listing from your photos. You pay a fee only when it sells.' : 'Sign in or join to collect, sell, and explore.'}</p>{service.mode === 'demo' ? <><div className="evidence-box"><h3>Try the local preview</h3><p>These two separate practice accounts stay in this browser. Each can switch between all three workspaces. Real sign-in is available when the Supabase project is connected.</p></div><div className="form-stack">{DEMO_ACCOUNTS.map(account => <button key={account.id} className="primary full-width" onClick={() => signIn(account.id)} disabled={busy}>{busy ? 'Opening…' : `Continue as ${account.display_name}`}<ArrowRight size={18}/></button>)}</div></> : <><button className="primary full-width" onClick={() => signIn()} disabled={busy}>{busy ? 'Opening…' : 'Continue with Google'}<ArrowRight size={18}/></button>{APPLE_SIGNIN_ENABLED && <button type="button" className="apple-signin full-width" onClick={signInApple} disabled={busy}><AppleLogo/> Continue with Apple</button>}<div className="login-divider"><span>or use email</span></div><EmailLogin/><p className="field-note">By continuing, you agree to Credabilia's <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a> and <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.</p></>}</div></div></Modal>}
    {modal === 'checkout-address' && (selected || pendingBuy) && <CheckoutAddress item={selected || pendingBuy} profile={profile} busy={busy} onClose={() => setModal(null)} onConfirm={(address, applyCreditCents, wantInsurance, fulfillmentMethod, shippingChoice, disclosureAck) => { const id = selected?.id || pendingBuy?.listing_id; setModal(null); buyNow(id, address, applyCreditCents, wantInsurance, fulfillmentMethod, shippingChoice, disclosureAck); }}/>}
    {modal === 'create' && <CreateListing onClose={() => setModal(null)} onCreated={(id,fit) => { setVideoInviteId(id); const celebrate = shouldCelebrateFirstListing({ live: service.mode === 'live', profile, held: !!fit, hadListedBefore: hasEverListed({ items, endedListings, sales, userId: session?.user.id }) }); setCelebratedItemId(celebrate ? id : null); setModal(celebrate ? 'first-listing-celebrate' : service.videoSupported ? 'evidence-video' : null); setNotice(celebrate ? '' : fit ? `Your listing was saved, but it needs a quick review before buyers can see it — ${fit.reason || "it didn't clearly look like a collectible."}` : service.mode === 'live' && profile && !profile.stripe_charges_enabled ? 'Your listing is published, but it is locked until you connect payouts with Stripe. Buyers can see it, and it opens for sale automatically when you are done. Open Sell to set up payouts.' : 'Your listing is published.'); setSelectedId(id); refresh(); }}/>}
    {modal === 'bulk-create' && <BulkListing onClose={() => setModal(null)} onAllDone={() => { setModal(null); setNotice('Bulk listing complete.'); refresh(); }}/>}
    {modal === 'relist-collection' && collectionRelist && <CreateListing relistFrom={collectionRelist} onClose={() => { setModal(null); setCollectionRelist(null); }} onCreated={(id,fit) => { setCollectionRelist(null); setVideoInviteId(id); setModal(service.videoSupported ? 'evidence-video' : null); setNotice(fit ? `Your item was saved, but it needs a quick review before buyers can see it — ${fit.reason || "it didn't clearly look like a collectible."}` : 'Your item is listed for sale.'); switchWorkspace('seller'); setSelectedId(id); refresh(); }}/>}
    {modal === 'relist' && ownedItem && <CreateListing relistFrom={ownedItem} onClose={() => setModal(null)} onCreated={(id,fit) => { setVideoInviteId(id); setModal(service.videoSupported ? 'evidence-video' : null); setNotice(fit ? `Your relisted item was saved, but it needs a quick review before buyers can see it — ${fit.reason || "it didn't clearly look like a collectible."}` : 'Your relisted item is published.'); switchWorkspace('seller'); setSelectedId(id); refresh(); }}/>}
    {modal === 'edit' && selected && own && <EditListing key={selected.id} item={selected} onClose={()=>setModal(null)} onSaved={()=>{setModal(null);setNotice('Your listing changes are saved.');refresh();}}/>}
    {modal === 'giveaway-enter' && giveaway && <Modal title="Enter the giveaway" onClose={() => setModal(null)}><GiveawayEnterForm giveaway={giveaway} onEnter={enterGiveaway} onConnectStripe={() => { setModal(null); beginPayoutSetup(); }} onDone={() => setModal(null)} onShare={() => shareLinkNow(false)}/></Modal>}
    {modal === 'evidence-video' && videoInviteId && <Modal className="evidence-video-dialog" title="Would you like to add video evidence?" onClose={closeVideoPrompt}><EvidenceVideoPrompt listingId={videoInviteId} service={service} onDone={closeVideoPrompt}/></Modal>}
    {modal === 'first-listing-celebrate' && <Modal className="celebrate-dialog" title="Your first listing is live!" onClose={() => setModal(afterPublishPrompt())}><FirstListingCelebration service={service} slug={chosenStoreName(profile?.slug)} itemId={celebratedItemId} giveawayActive={!!giveaway} onStoreNameSaved={() => refresh()} onSetUpPayouts={() => { setModal(null); beginPayoutSetup(); }} onLater={() => { setModal(afterPublishPrompt()); setNotice('Your listing is published, but it is locked until you connect payouts with Stripe. You can set it up any time from Sell.'); }}/></Modal>}
    {modal === 'payout-intro' && <Modal title="Set up payouts" onClose={() => setModal(null)}><PayoutIntro onContinue={() => { setModal(null); startPayoutOnboarding(); }} onLater={() => setModal(null)}/></Modal>}
    {modal === 'giveaway-claim' && giveawayWin && <Modal title="Claim your prize" onClose={() => setModal(null)}><GiveawayClaimForm onSubmit={async address => { await service.claimGiveawayPrize(address); setGiveawayWin(await service.myGiveawayWin()); }} onDone={() => setModal(null)}/></Modal>}
    {welcome && giveaway && <Modal className="welcome-dialog" title="Free giveaway" onClose={() => closeWelcome()}><GiveawayWelcome kind={welcome} giveaway={giveaway} item={giveawayItem} signedIn={!!session} entered={!!giveaway.me?.entered} shareNote={welcomeNote} manualLink={welcomeLink} onPrimary={() => welcomeAct(welcomeCopy(welcome, { signedIn: !!session }).primary)} onSecondary={() => welcomeAct('enter')} onClose={() => closeWelcome()} onOptOut={() => closeWelcome(true)}/></Modal>}
    {modal === 'support' && <Modal title="Ask King Credion" onClose={() => setModal(null)}><SupportChat service={service}/></Modal>}
    {modal === 'learn' && <Modal title="Start with the evidence" onClose={() => setModal(null)}><ol className="guide"><li><strong>Observe before deciding.</strong><p>Look at condition, markings, materials, and the description. Record what you can actually see.</p></li><li><strong>Check the story.</strong><p>Provenance and certificates need verification. A familiar name alone does not prove authenticity.</p></li><li><strong>Say what is missing.</strong><p>Ask for clearer photos or documentation. Uncertainty is more useful than unsupported confidence.</p></li></ol><p className="field-note">Participation XP does not certify expertise.</p></Modal>}
  </div>;
}
