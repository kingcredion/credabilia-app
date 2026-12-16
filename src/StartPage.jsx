import React, { useEffect, useRef, useState } from 'react';
import { Brand } from './Brand.jsx';
import { APP_STORE_URL, playStoreUrl } from './storeLinks.js';
import { leaveNote } from './startNote.js';
import { prepareImage } from './media.js';
import { trackEvent } from './events.js';
import { MAX_MANAGED_FILES, readWaiting, saveWaiting } from './startPhotos.js';
import { PROOF, memberLine, proofScore, toggleProof } from './startText.js';
import './start.css';

// "Two ways to sell" (/sell/start): where the founder video's QR code, its /yt link and the YouTube ad land. The whole idea is that nobody meets a sign-in box first:
// either button opens the phone's photo picker, and an email is asked for only at the very end, to save what they already made. Like SellPage it loads without the
// marketplace code. Everything it claims has to be true: real listings, the real score formula, the real member count.
const SITE = typeof window !== 'undefined' && /^(www\.)?credabilia\.(com|app)$/.test(window.location.hostname) ? '' : 'https://credabilia.com'; // item photos are resized by the live site
const VIDEO_ID = 'FfhLbcytmMw';
const LIST_ACCEPT = 'image/jpeg,image/png,image/webp', MANAGED_ACCEPT = 'image/*,.heic,.heif,.pdf,.csv,.xls,.xlsx,.txt';
const APPLE = import.meta.env?.VITE_APPLE_SIGNIN_ENABLED === 'true';
const MAX_FILE = 25 * 1024 * 1024;
// The demo is one of our own real listings, kept as a still so the page never waits for it.
const DEMO = { photo: '/brand/start-demo-photo-v1-720.webp', title: 'Dominique Wilkins Signed Atlanta Hawks #21 Basketball Photograph', text: 'A signed photograph of an Atlanta Hawks player wearing number 21, making a dunk.', score: 85 };

async function rpc(name, body = {}) {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim(), key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
const photo = (id, w = 360) => `${SITE}/img/item/${id}?fmt=webp&w=${w}`;
const dollars = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 });
const calm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// True once the element has scrolled into view, so each animation plays when someone is there to see it.
function useSeen(ref, threshold = 0.35) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!ref.current || typeof IntersectionObserver !== 'function') { setSeen(true); return; }
    const watch = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { setSeen(true); watch.disconnect(); } }, { threshold });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  return seen;
}
// Counts 0, 1, 2 … up to `end` once `go` is true.
function useCount(go, end, every) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!go || !end) return;
    if (calm()) { setN(end); return; }
    const timer = setInterval(() => setN(was => { if (was >= end) clearInterval(timer); return Math.min(was + 1, end); }), every);
    return () => clearInterval(timer);
  }, [go, end]);
  return Math.min(n, end || 0);
}

function StoreBadges() {
  return <div className="start-stores">
    <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/app-store-badge-en.svg" width="120" height="40" alt="Download on the App Store"/></a>
    <a href={playStoreUrl('start_page')} target="_blank" rel="noopener noreferrer"><img className="start-play" src="/brand/google-play-official-en.png" width="646" height="250" alt="Get it on Google Play"/></a>
  </div>;
}

const CameraIcon = () => <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.7l1.5-2.200h6.600L16.800 7h2.7A1.5 1.5 0 0 1 21 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.8" r="3.6"/></svg>;
const CrownIcon = () => <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 17 3 7.5l5 3.800L12 5l4 6.300 5-3.800L20 17z"/><path d="M4.5 20h15" strokeLinecap="round"/></svg>;
function Choices({ onList, onManaged }) {
  return <div className="start-choices">
    <button type="button" className="start-choice is-main" onClick={onList}><CameraIcon/><span><strong>List it myself</strong>Add a photo. AI writes the listing.</span></button>
    <button type="button" className="start-choice" onClick={onManaged}><CrownIcon/><span><strong>Manage it for me</strong>Send photos. We do the selling.</span></button>
  </div>;
}

// The grand opening: a ribbon across the royal gates is cut, the doors swing back, King Credion steps out, and two real listings come with him.
// It is decoration beside the words and buttons, which are there from the first moment. The doors wait for their own pictures, never the other way round.
const CONFETTI = [[-150, -210, 1], [-95, -260, 2], [-40, -230, 0], [20, -275, 1], [75, -235, 2], [130, -255, 0], [175, -190, 1], [-185, -130, 0], [-120, -150, 2], [100, -160, 1], [190, -110, 2], [-60, -180, 1], [50, -190, 0], [150, -60, 0]];
function Gate({ items }) {
  const [ready, setReady] = useState(0), [late, setLate] = useState(false), loaded = () => setReady(n => n + 1);
  useEffect(() => { const timer = setTimeout(() => setLate(true), 2500); return () => clearTimeout(timer); }, []);
  const pair = (items || []).slice(0, 2);
  return <div className={`start-stage${ready >= 3 || late ? ' is-open' : ''}`}>
    <div className="start-gate" aria-hidden="true">
      <i className="gate-rays"/><i className="gate-light"/>
      <img className="gate-frame" src="/brand/start-gate-frame-v1.webp" width="640" height="640" alt="" onLoad={loaded} fetchpriority="high"/>
      <span className="gate-door is-left"><img src="/brand/start-gate-door-v1.webp" width="116" height="424" alt="" onLoad={loaded}/></span>
      <span className="gate-door is-right"><img src="/brand/start-gate-door-v1.webp" width="116" height="424" alt=""/></span>
      <img className="gate-king" src="/brand/king-celebration-v4-440.webp" width="440" height="440" alt="" onLoad={loaded}/>
      <span className="gate-ribbon is-left">Grand</span><span className="gate-ribbon is-right">Opening</span><i className="gate-bow"/>
      {CONFETTI.map(([x, y, tone], i) => <i key={i} className={`gate-bit is-${tone}`} style={{ '--x': `${x}%`, '--y': `${y}%`, '--r': `${x * 4}deg` }}/>)}
    </div>
    {pair.map((item, i) => <figure key={item.id} className={`start-prize is-${i ? 'right' : 'left'}`}><span className="start-arch"><img src={photo(item.id)} width="180" height="240" alt={item.title}/></span><figcaption>{dollars(item.price_cents)}</figcaption></figure>)}
  </div>;
}

// Real listings gliding past. Not links: this page has one job. The second copy of the row only makes the loop seamless, so it is hidden from screen readers.
function Gallery({ items }) {
  const [still, setStill] = useState(false);
  if (items && items.length < 4) return null;
  const blank = Array.from({ length: 7 }, (_, i) => <li key={i}><span className="start-arch"/><strong/><span className="start-price"><b>&nbsp;</b></span></li>); // holds the space, so nothing jumps when the items arrive
  const card = item => <li key={item.id}>
    <span className="start-arch"><img src={photo(item.id)} width="180" height="240" alt="" loading="lazy"/></span>
    <strong>{item.title}</strong><span className="start-price"><b>{dollars(item.price_cents)}</b><span>Score {item.credibility_score}</span></span>
  </li>;
  return <section className="start-gallery">
    <div className="start-head"><div><h2>Already inside the gates</h2><p>Real pieces for sale on Credabilia right now.</p></div><button type="button" onClick={() => setStill(!still)}>{still ? 'Play' : 'Pause'}<span className="start-hide"> the moving items</span></button></div>
    <div className={`start-glide${still ? ' is-still' : ''}`} style={{ '--glide': `${(items || blank).length * 6}s` }}>{items ? <><ul>{items.map(card)}</ul><ul aria-hidden="true">{items.map(card)}</ul></> : <ul aria-hidden="true">{blank}</ul>}</div>
  </section>;
}

// One photo being read and its listing putting itself together.
function Demo() {
  const box = useRef(null), seen = useSeen(box, 0.3);
  const [writing, setWriting] = useState(false);
  useEffect(() => { if (!seen) return; const timer = setTimeout(() => setWriting(true), calm() ? 0 : 1700); return () => clearTimeout(timer); }, [seen]);
  const typed = useCount(writing, DEMO.title.length, 30), done = typed >= DEMO.title.length;
  return <section className="start-demo" aria-labelledby="start-demo-title">
    <div className="start-words"><h2 id="start-demo-title">One photo in. A finished listing out.</h2><p>King Credion reads your photo and writes the title, the description and the details. You check it and set the price before anyone sees it.</p></div>
    <div ref={box} className={`start-make${seen ? ' is-seen' : ''}${done ? ' is-done' : ''}`}>
      <div className="start-shot"><img src={DEMO.photo} width="720" height="570" alt="A signed Dominique Wilkins photograph" loading="lazy"/><i className="start-beam"/><span className="start-spot is-sign">Signature</span><span className="start-spot is-cert">JSA sticker</span></div>
      <div className="start-sheet" aria-hidden="true">
        <p className="start-sheet-title">{DEMO.title.slice(0, typed)}{!done && <i/>}<span>{DEMO.title.slice(typed)}</span></p>
        <p className="start-sheet-text">{DEMO.text}</p>
        <ul><li>Sports</li><li>JSA certificate</li><li>Score {DEMO.score}</li></ul>
        <p className="start-sheet-price"><b>$90</b><span>Ready to publish</span></p>
      </div>
    </div>
  </section>;
}

// Hands-on: they say what proof they have and the score answers. It starts by adding a certificate on its own, to show that it moves.
function ScoreTry() {
  const box = useRef(null), seen = useSeen(box, 0.5), touched = useRef(false);
  const [has, setHas] = useState({});
  useEffect(() => { if (!seen) return; const timer = setTimeout(() => { if (!touched.current) setHas({ certificate: true }); }, 900); return () => clearTimeout(timer); }, [seen]);
  const score = proofScore(has);
  return <section className="start-proof" aria-labelledby="start-proof-title"><div ref={box} className="start-proof-in">
    <div className="start-dial"><svg viewBox="0 0 200 116" aria-hidden="true"><defs><linearGradient id="start-gold"><stop offset="0" stopColor="#a97b12"/><stop offset="1" stopColor="#f7e6a8"/></linearGradient></defs><path className="dial-track" d="M16 104 A84 84 0 0 1 184 104"/><path className="dial-fill" d="M16 104 A84 84 0 0 1 184 104" pathLength="100" style={{ strokeDasharray: `${seen ? score : 0} 100` }}/></svg>
      <p role="status"><b key={score}>{score}</b><span>{score < 40 ? 'Limited evidence' : score < 70 ? 'Fair evidence' : 'Strong evidence'}</span></p></div>
    <div><h2 id="start-proof-title">What proof do you have?</h2><p>Tap it and watch the score. Buyers see a score like this on every signed item.</p>
      <div className="start-taps">{PROOF.map(([name, label]) => <button key={name} type="button" aria-pressed={!!has[name]} onClick={() => { touched.current = true; setHas(toggleProof(has, name)); }}><i aria-hidden="true"/>{label}</button>)}</div>
      <p className="start-fine">Example for one signed item. The score measures evidence. It does not prove an item is authentic, and Credabilia does not authenticate items.</p></div>
  </div></section>;
}

// The two ways, drawn as the two doors of the gate.
function TwoWays({ onList, onManaged }) {
  return <section className="start-ways"><h2>Two ways to sell it</h2>
    <div className="start-doors">
      <div className="start-door"><h3>List it myself</h3><ul><li>Add a photo and check what AI wrote</li><li>You answer buyers and ship it</li><li>New sellers are usually paid 3 to 7 days after delivery</li></ul>
        <p className="start-keep">Sells for $100<b>You keep about $86</b></p><button type="button" className="start-go" onClick={onList}>List it myself</button><p className="start-fine">The fee is about 13.6% of the price, plus 30¢ for orders $10 or under or 40¢ for orders over $10.</p></div>
      <div className="start-door is-managed"><h3>Manage it for me</h3><ul><li>Send photos of one piece or a whole collection</li><li>We write the listings and answer buyers. You ship what sells</li><li>Paid when tracking shows delivery, up to 3 days more over $1,000</li></ul>
        <p className="start-keep">Sells for $100<b>You keep $85</b></p><button type="button" className="start-go" onClick={onManaged}>Manage it for me</button><p className="start-fine">We keep 15%. We review every request first.</p></div>
    </div>
    <p className="start-hold">Either way, you pay nothing until it sells. The buyer pays first and we hold the money until tracking shows it was delivered.</p>
  </section>;
}

// One hundred seats, filled to the real number of members. Nothing here counts up past the truth, and without a number it is not shown.
function Seats({ members }) {
  const box = useRef(null), seen = useSeen(box, 0.4), filled = useCount(seen, members < 100 ? members : 0, 28);
  if (!(members > 0 && members < 100)) return null;
  return <div ref={box} className="start-seats"><h2>Be one of our first 100 members</h2>
    <div role="img" aria-label={`${members} of 100 places are taken`}>{Array.from({ length: 100 }, (_, i) => <i key={i} className={i < filled ? 'is-taken' : i === members && filled === members ? 'is-next' : ''}/>)}</div>
    <p><b>{filled}</b> have joined. Place {members + 1} is open.</p></div>;
}

function Video() {
  const [playing, setPlaying] = useState(false);
  return <div className="start-video">{playing
    ? <iframe src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0&playsinline=1`} title="Two ways to sell signed memorabilia" allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen/>
    : <button type="button" onClick={() => setPlaying(true)} aria-label="Play the 31 second video"><img src="/brand/founder-video-cover-v1-960.webp" width="960" height="540" alt="" loading="lazy"/><i aria-hidden="true"/></button>}
  </div>;
}

// The last step: an email or Google, asked for as the place to save what they made. It also creates the account, and says so.
function SaveStep({ kind, files, note, onDone }) {
  const service = useRef(null), list = kind === 'list';
  const [sentTo, setSentTo] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function attempt(work) {
    if (busy) return;
    setBusy(true); setError('');
    try { service.current ||= (await import('./service.js')).makeService(); await work(service.current); }
    catch (err) { setError(/expired|invalid/i.test(err.message) ? 'That code is not right or has expired. Check the newest email.' : err.message); }
    finally { setBusy(false); }
  }
  function send(event) { event.preventDefault(); const email = new FormData(event.currentTarget).get('email').trim(); attempt(async s => { await s.signInWithEmail(email); setSentTo(email); }); }
  function check(event) { event.preventDefault(); const code = new FormData(event.currentTarget).get('code'); attempt(async s => { await s.verifyEmailCode(sentTo, code); onDone(); }); }
  // Google and Apple leave the page and come back to the app, so the note saying what to open is written first.
  const provider = name => attempt(async s => { leaveNote(kind); await s[name](); });
  // What they made stays in front of them: the email is for keeping it.
  const made = <div className="start-made"><Thumbs files={files.slice(0, list ? 1 : 4)}/><p><b>{list ? note || 'Your listing' : `${files.length} ${files.length === 1 ? 'file' : 'files'} ready to send`}</b><span>{list ? 'Started just now' : 'For Credabilia to list and sell'}</span></p></div>;
  if (sentTo) return <form className="start-save" onSubmit={check}>{made}
    <h1>Check your email</h1><p>We sent a code to <b>{sentTo}</b>. Type it here and your {list ? 'listing' : 'items'} will be saved.</p>
    <label>Your code<input key="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 \-]*" maxLength={12} required autoFocus placeholder="123456"/></label>
    {error && <p className="start-error" role="alert">{error}</p>}
    <button className="start-go" disabled={busy}>{busy ? 'Saving…' : list ? 'Save my listing' : 'Send my items'}</button>
    <button type="button" className="start-link" onClick={() => { setSentTo(''); setError(''); }}>Use a different email</button>
  </form>;
  return <form className="start-save" onSubmit={send}>{made}
    <h1>{list ? 'Where should we save your listing?' : 'Where should we reach you?'}</h1>
    <p>{list ? 'Your photo is ready. Tell us where to keep it and AI writes the rest.' : 'Your photos are ready. We will tell you when your listings are written.'}</p>
    <label>Your email<input key="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com"/></label>
    {error && <p className="start-error" role="alert">{error}</p>}
    <button className="start-go" disabled={busy}>{busy ? 'One moment…' : 'Email me a code'}</button>
    <div className="start-or"><span>or</span></div>
    <button type="button" className="start-other" disabled={busy} onClick={() => provider('signIn')}>Continue with Google</button>
    {APPLE && <button type="button" className="start-other" disabled={busy} onClick={() => provider('signInWithApple')}>Continue with Apple</button>}
    <p className="start-fine">No password. This makes your free Credabilia account. By continuing you agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms</a> and <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>.</p>
  </form>;
}

function Thumbs({ files }) {
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    const made = files.map(file => /^image\/(jpeg|png|webp|gif)$/.test(file.type) ? URL.createObjectURL(file) : '');
    setUrls(made);
    return () => made.forEach(url => url && URL.revokeObjectURL(url));
  }, [files]);
  return <ul className="start-thumbs" aria-label="Photos you picked">{files.map((file, i) => <li key={i}>{urls[i] ? <img src={urls[i]} alt={`Photo ${i + 1}`}/> : <span>{file.name}</span>}</li>)}</ul>;
}

// The step after the photo. `kind` says which of the two ways they chose.
function Prepare({ kind, files, busy, onMore, onNext }) {
  const [note, setNote] = useState(''), [count, setCount] = useState('');
  const list = kind === 'list';
  return <form className="start-prepare" onSubmit={event => { event.preventDefault(); onNext({ note: note.trim(), count }); }}>
    <div className="start-progress" role="status"><span><i/></span><b>{list ? 'Photo added.' : `${files.length} ${files.length === 1 ? 'file' : 'files'} added.`} You’re halfway.</b></div>
    <h1>{list ? 'Nice piece. What is it?' : 'Nice pieces. Anything we should know?'}</h1>
    <div className={list ? 'start-mine' : ''}><Thumbs files={files}/>{list && <i aria-hidden="true"/>}</div>
    <button type="button" className="start-link" onClick={onMore}>{list ? 'Use a different photo' : 'Add more photos'}</button>
    {!list && <label>About how many items are you selling? <small>optional</small><input inputMode="numeric" maxLength={5} value={count} placeholder="20" onChange={e => setCount(e.target.value.replace(/\D/g, ''))}/></label>}
    <label>{list ? 'What is it, and who signed it?' : 'Who signed them, and where are they from?'} <small>optional</small><textarea rows={3} maxLength={list ? 1000 : 4000} value={note} onChange={e => setNote(e.target.value)} placeholder={list ? 'Pete Rose signed baseball with a certificate' : 'Signed baseballs from my dad’s collection'}/></label>
    {!list && <p className="start-fine">We keep 15%, only when something sells. Once we approve you, that covers everything you sell on Credabilia, including items already listed, and we answer your buyers.</p>}
    <button className="start-go" disabled={busy}>{busy ? 'One moment…' : list ? 'Write my listing' : 'Send to Credabilia'}</button>
    <p className="start-fine">Your {list ? 'photo stays' : 'photos stay'} on this device until the next step.</p>
  </form>;
}

export function StartPage() {
  const [items, setItems] = useState(null), [members, setMembers] = useState(null);
  const [view, setView] = useState('home'), [kind, setKind] = useState('list'), [files, setFiles] = useState([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [past, setPast] = useState(false);
  const listInput = useRef(null), managedInput = useRef(null), choices = useRef(null), ways = useRef(null), last = useRef(null);

  useEffect(() => {
    document.title = 'Got signed memorabilia? Two ways to sell it | Credabilia';
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', 'https://credabilia.com/sell');
    Promise.all([rpc('browse_scored_listings'), rpc('current_giveaway')]).then(([rows, giveaway]) => {
      const prize = (Array.isArray(giveaway) ? giveaway[0] : giveaway)?.listing_id; // the giveaway prize is not for sale
      setItems((Array.isArray(rows) ? rows : []).filter(row => row.status === 'active' && row.id !== prize && row.price_cents > 0 && Number.isFinite(row.credibility_score)).sort((a, b) => b.credibility_score - a.credibility_score).slice(0, 12)); // best documented first
    });
    rpc('start_page_members').then(n => setMembers(Number.isInteger(n) ? n : import.meta.env.DEV ? 45 : null)); // 45: the real count on 2026-12-16, for previews before the database has the function
    const back = () => { setView(window.history.state?.start || 'home'); setError(''); };
    window.addEventListener('popstate', back);
    // A reload, or coming back from Google without finishing: pick up the photos they had already chosen.
    const saved = window.history.state?.start;
    if (saved && saved !== 'home') (async () => {
      for (const which of ['list', 'managed']) { const entry = await readWaiting(which); if (entry) { setKind(which); setFiles(entry.files); setNote(entry.note); setView(saved); return; } }
      window.history.replaceState({}, '');
    })();
    return () => { window.removeEventListener('popstate', back); };
  }, []);
  // On a phone the main button follows along once the two big ones have scrolled away, and steps aside wherever the page shows its own.
  useEffect(() => {
    if (view !== 'home' || !choices.current || typeof IntersectionObserver !== 'function') return;
    const where = new Map(), update = () => setPast(where.get(choices.current) === 'above' && where.get(last.current) !== 'here' && where.get(ways.current) !== 'here');
    const watch = new IntersectionObserver(entries => { for (const entry of entries) where.set(entry.target, entry.isIntersecting ? 'here' : entry.boundingClientRect.top < 0 ? 'above' : 'below'); update(); });
    for (const spot of [choices, ways, last]) if (spot.current) watch.observe(spot.current);
    return () => watch.disconnect();
  }, [view]);

  function go(next) { window.history.pushState({ start: next }, ''); setView(next); window.scrollTo(0, 0); }
  const pickList = () => listInput.current?.click(), pickManaged = () => managedInput.current?.click();
  async function pickedPhoto(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setError(''); setBusy(true);
    try {
      const blob = await prepareImage(file, { anySize: true });
      setKind('list'); setFiles([new File([blob], 'item.jpg', { type: 'image/jpeg' })]);
      if (view !== 'prepare') { trackEvent('start_photo_added', { way: 'list' }); go('prepare'); }
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function pickedMany(event) {
    const added = [...event.target.files].filter(file => file.size > 0); event.target.value = '';
    if (!added.length) return;
    const keep = added.filter(file => file.size <= MAX_FILE), all = [...(kind === 'managed' && view === 'prepare' ? files : []), ...keep];
    setError(keep.length < added.length ? 'Each file must be under 25 MB, so some were left out.' : all.length > MAX_MANAGED_FILES ? `You can send ${MAX_MANAGED_FILES} files at a time, and add more right after.` : '');
    if (!all.length) return;
    setKind('managed'); setFiles(all.slice(0, MAX_MANAGED_FILES));
    if (view !== 'prepare') { trackEvent('start_photo_added', { way: 'managed' }); go('prepare'); }
  }
  function finish() { leaveNote(kind); window.location.assign(kind === 'list' ? '/' : '/sell-for-me'); }
  async function next({ note, count }) {
    setBusy(true); setError(''); setNote(note);
    try {
      await saveWaiting(kind, { files, note, count });
      const service = (await import('./service.js')).makeService();
      if (await service.getSession?.().catch(() => null)) { finish(); return; } // already a member: straight to it
      trackEvent('start_save_step', { way: kind }); go('save');
    } catch { setError('Your browser could not hold on to the photos. Try fewer photos, or turn off private browsing.'); } finally { setBusy(false); }
  }

  const inputs = <><input ref={listInput} type="file" accept={LIST_ACCEPT} hidden onChange={pickedPhoto} aria-label="Photo of your item"/><input ref={managedInput} type="file" multiple accept={MANAGED_ACCEPT} hidden onChange={pickedMany} aria-label="Photos of your items"/></>;
  const top = <header className="start-top"><a className="brand" href="/sell/start" aria-label="Credabilia, back to the start"><Brand plain/></a></header>;
  if (view !== 'home' && files.length) return <div className="start-page is-step">{top}{inputs}
    <main className="start-step" data-clarity-mask="True">{error && <p className="start-error" role="alert">{error}</p>}
      {view === 'save' ? <SaveStep kind={kind} files={files} note={note} onDone={finish}/> : <Prepare key={kind} kind={kind} files={files} busy={busy} onMore={kind === 'list' ? pickList : pickManaged} onNext={next}/>}
    </main></div>;

  return <div className="start-page">{top}{inputs}
    <section className="start-hero">
      <div className="start-copy">
        <p className="start-open">Grand opening</p>
        <h1>Got signed memorabilia? <em>Two ways to sell it.</em></h1>
      </div>
      <Gate items={items}/>
      <div className="start-act">
        <div ref={choices}><Choices onList={pickList} onManaged={pickManaged}/></div>
        {error && <p className="start-error" role="alert">{error}</p>}
        <div className="start-founder"><img src="/brand/founder-david-v1-360.webp" width="360" height="360" alt=""/><p><b>No sign-in to start. Just a photo.</b>David, founder. {memberLine(members)}.</p></div>
      </div>
    </section>
    <Gallery items={items}/>
    <Demo/>
    <ScoreTry/>
    <div ref={ways}><TwoWays onList={pickList} onManaged={pickManaged}/></div>
    <section className="start-final">
      <Seats members={members}/>
      <h2>What’s sitting in your closet?</h2>
      <div ref={last}><Choices onList={pickList} onManaged={pickManaged}/></div>
      <Video/>
      <p className="start-fine">31 seconds. The video uses an AI version of David.</p>
      <p className="start-get">Or get the app</p><StoreBadges/>
    </section>
    <footer className="start-foot"><span>© {new Date().getFullYear()} Credabilia LLC · United States, 18 and over</span><span><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="/help">Help</a></span></footer>
    {past && <div className="start-bar"><button type="button" className="start-go" onClick={pickList}>List it myself</button></div>}
  </div>;
}
