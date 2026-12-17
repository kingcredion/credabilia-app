import React, { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { Check, FileSpreadsheet, FileText, Image as ImageIcon } from 'lucide-react';
import { APP_STORE_URL, playStoreUrl } from './storeLinks.js';
import { storeBadgesFor } from './shareItem.js';
import { HandledRequests } from './Handled.jsx';
import './dealer.css';
import './founding.css';
import { adminPlace, smsLink, INTRO_TEXT } from './adminPlace.js';

// The "Managed by Credabilia" badge (the database decides which items get it: dealer_profiles). Large on the item page (dealer-badge-row),
// smaller on listing cards. It says who does the selling; it is not a statement that the item was authenticated.
export function DealerBadge({ className = '' }) {
  return <span className={`dealer-badge ${className}`.trim()} title="Managed by Credabilia. We answer buyers, take payment and confirm the item is available."><img src="/brand/badges/managed-by-credabilia-v1-320.webp" srcSet="/brand/badges/managed-by-credabilia-v1-640.webp 2x" width="320" height="99" alt="Managed by Credabilia" loading="lazy"/></span>;
}

const FUNCTION_URL = () => `${(import.meta.env.VITE_SUPABASE_URL || '').trim()}/functions/v1/dealer-upload`;
const PUBLISHABLE = () => (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim();
export const BATCH = 25, PARALLEL = 3;

// A small icon for what kind of file it is: a picture, a spreadsheet, or a document.
export function FileKindIcon({ name = '', type = '' }) {
  const ending = String(name).toLowerCase().split('.').pop();
  if (type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'].includes(ending)) return <ImageIcon size={20} aria-hidden="true"/>;
  if (['csv', 'xls', 'xlsx'].includes(ending)) return <FileSpreadsheet size={20} aria-hidden="true"/>;
  return <FileText size={20} aria-hidden="true"/>;
}

async function callUpload(body) {
  const response = await fetch(FUNCTION_URL(), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE() }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}

// Runs the jobs a few at a time.
export async function runPool(jobs, size, worker) {
  const results = new Array(jobs.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; results[i] = await worker(jobs[i], i); } }));
  return results;
}

// The prompt to set up payouts (Stripe), shown on every dealer page until it is done, and most prominently the first time. The button opens the normal
// sign-in (an emailed code) and then Stripe's own setup page. The upload link itself never starts Stripe, so a forwarded link cannot point payouts at someone else's bank.
export function PayoutCard({ ready, first }) {
  if (ready) return <p className="dealer-payouts-ok" role="status"><Check size={18} aria-hidden="true"/> Your payouts are set up. Buyers can purchase your items.</p>;
  return <section className={`dealer-payouts${first ? ' is-first' : ''}`} aria-label="Set up your payouts">
    <img src="/brand/dealer/dealer-payouts-clear-v1.webp" width="940" height="860" alt="" loading="lazy" decoding="async"/>
    <h2>{first ? 'One more step: set up your payouts' : 'Set up your payouts'}</h2>
    <p>This is how you get paid when something sells. It takes about 5 minutes and you only do it once. <strong>Buyers cannot purchase your items until it is done.</strong></p>
    <a className="primary dealer-cta" href="/?payouts=setup" target="_blank" rel="noopener noreferrer">Set up payouts</a>
    <p className="dealer-muted">We email you a short sign-in code, then Stripe's secure page opens.</p>
    <p className="dealer-stripe"><a href="https://stripe.com" target="_blank" rel="noopener noreferrer"><img src="/brand/stripe/powered-by-stripe-blurple.svg" width="150" height="34" alt="Powered by Stripe"/></a><span>Payouts are handled securely by Stripe.</span></p>
  </section>;
}

// How to take the photos. We remove the background from the main photo, so the item has to stand out: the same guide picture the app shows sellers.
export function PhotoTips() {
  return <section className="dealer-tips" aria-label="How to take your photos">
    <h2>How to take your photos</h2>
    <p>We clean up the main photo and remove the background for you, so the item needs to stand out.</p>
    <img src="/brand/credabilia-jersey-photo-guide-v1-optimized.webp" width="800" height="560" alt="Example: a photo cropped too close to the item versus one showing the full item with space around it" loading="lazy" decoding="async"/>
    <ul>
      <li><strong>Show the whole item</strong> with a little space around it. Not too close.</li>
      <li><strong>Plain background.</strong> A wall, table or floor. Take it out of the display case or off the shelf if you can.</li>
      <li><strong>No glare.</strong> Glass and flash make reflections. Turn the flash off and shoot straight on.</li>
      <li><strong>Extra close-ups</strong> of the signature and of any certificate sticker or hologram.</li>
    </ul>
  </section>;
}

// The dealer agreement: plain words, one page. A dealer accepts it from their own page (the operator can also tick it in Edit). Draft wording: have it reviewed before relying on it.
export function DealerAgreementPage() {
  useEffect(() => { document.title = 'Managed by Credabilia agreement | Credabilia'; }, []);
  return <main className="dealer-page"><div className="dealer-card dealer-agreement">
    <h1>Managed by Credabilia agreement</h1>
    <p className="dealer-muted">Credabilia LLC · version December 2026. Written in plain words on purpose.</p>
    <h2>What we do</h2>
    <ul><li>We turn your photos into listings and put them on Credabilia.</li><li>We answer buyers for you and ask you, with one tap, whether an item is still available.</li><li>We take the buyer's payment and give you a prepaid shipping label.</li><li>This covers everything you sell on Credabilia while you are in the program, including items you listed yourself.</li></ul>
    <h2>What you do</h2>
    <ul><li>You own what you list and you have the right to sell it.</li><li>You tell us honestly what you know about each item: who signed it, where it came from, and anything that is damaged, restored or uncertain.</li><li>You answer "is it still available?" quickly. If you do not answer within 24 hours, the buyer is told it is unavailable.</li><li>When we send your label, you pack the item safely and drop it off promptly (we ask within 3 business days).</li></ul>
    <h2>Fees</h2>
    <ul><li>Listing is free. We keep 15% of the item price when it sells. Nothing is due until then.</li><li>The buyer pays shipping. You do not pay for the label.</li></ul>
    <h2>Getting paid</h2>
    <ul><li>Buyers pay Credabilia. As soon as carrier tracking shows the item was delivered, we send your share to your Stripe account. Stripe then sends it to your bank on its own schedule.</li><li>For an item over $1,000, we wait up to 3 days after delivery, or until the buyer accepts it if that is sooner.</li><li>You set up your Stripe payouts once, using the link we give you. Buyers cannot buy your items until that is done.</li><li>We may hold a payout while a refund request is open or a problem is being looked at. If a sale is refunded or a buyer's bank takes the payment back after you were paid, we can take that sale's payout back from your Stripe account.</li></ul>
    <h2>If something goes wrong</h2>
    <ul><li>If a buyer says the item never arrived or is not as described, we look at it fairly. A refund can be given, the item comes back to you, and that sale is not paid out.</li><li>We may remove an item or pause an account if there is a real problem with authenticity or honesty.</li></ul>
    <h2>Leaving</h2>
    <ul><li>You can switch to selling on your own from your page or your messages, as soon as you have no open orders.</li></ul>
    <p className="dealer-muted">Questions? Call or text us. This page is a plain-language summary of how the program works, and it is accepted from your page.</p>
    <p><a href="/terms">Credabilia Terms of Service</a> also apply.</p>
  </div></main>;
}

// "My page": what the dealer needs to do and how things stand, shown at the top of their personal page. Read-only, and never shows a buyer's details.
// Used with a personal link (token) or, for a signed-in dealer, with the app service.
export function DealerHome({ token, service }) {
  const [home, setHome] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [leaving, setLeaving] = useState(false);
  const load = () => (token ? callUpload({ action: 'home', token }) : service.myDealerHome()).then(setHome).catch(() => setHome(null));
  useEffect(() => { load(); }, [token]);
  if (!home) return null;
  const when = value => value ? new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const usdc = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });
  const toShip = (home.sold || []).filter(x => !x.shipped_at || x.label_token && !x.delivered_at);
  const todo = (home.requests?.length || 0) + (home.waiting_prices > 0 ? 1 : 0) + (home.sold || []).filter(x => !x.shipped_at).length;
  async function agree() { setBusy(true); setError(''); try { if (token) await callUpload({ action: 'accept_agreement', token }); else await service.acceptDealerAgreement(); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  async function leave() { setBusy(true); setError(''); try { await service.dealerLeave(); window.location.reload(); } catch (err) { setError(err.message); setBusy(false); } }
  async function setPrices() { setBusy(true); setError(''); try { const url = token ? (await callUpload({ action: 'price_link', token })).price_url : await service.myDealerPriceLink(); window.location.href = url; } catch (err) { setError(err.message); setBusy(false); } }
  return <section className="dealer-home" aria-label="My page">
    <h2>{home.business_name && service ? `${home.business_name}: My dealer page` : 'My page'}</h2>
    {home.agreement_accepted === false && <div className="dealer-todo-item"><strong>Please read and accept our agreement</strong><span>It is short and in plain words: our 15% fee, how you get paid, and how sales work.</span><a className="text-button" href="/dealer/agreement" target="_blank" rel="noopener noreferrer">Read the agreement</a><button type="button" className="primary" disabled={busy} onClick={agree}>I have read it and I agree</button></div>}
    {todo === 0 ? <p className="dealer-muted">Nothing to do right now. We will text or email you when something needs you.</p>
      : <div className="dealer-todo" role="list" aria-label="To do">
        {(home.requests || []).map(r => <div role="listitem" key={r.token} className="dealer-todo-item"><strong>A buyer wants "{r.title}"</strong><span>Is it still available?</span><a className="primary button-link" href={`/dealer/answer/${r.token}`}>Answer now</a></div>)}
        {home.waiting_prices > 0 && <div role="listitem" className="dealer-todo-item"><strong>{home.waiting_prices} {home.waiting_prices === 1 ? 'item is' : 'items are'} ready for your price</strong><span>Set a price and each one goes live.</span><button type="button" className="primary" disabled={busy} onClick={setPrices}>Set prices</button></div>}
        {(home.sold || []).filter(x => !x.shipped_at).map(x => <div role="listitem" key={x.sold_at + x.title} className="dealer-todo-item"><strong>Sold: {x.title}</strong><span>{usdc(x.price_cents)} · we are getting your shipping label ready and will email it.</span></div>)}
      </div>}
    {error && <p role="alert" className="error">{error}</p>}
    {toShip.some(x => x.label_token && !x.delivered_at) && <div className="dealer-todo"><h3>Ship these</h3>{toShip.filter(x => x.label_token && !x.delivered_at).map(x => <div key={x.sold_at + x.title} className="dealer-todo-item"><strong>{x.title}</strong><span>{x.delivered_at ? 'Delivered' : 'Print the label and drop it off.'}{x.tracking_number ? ` · tracking ${x.tracking_number}` : ''}</span><a className="primary button-link" href={`/dealer/label/${x.label_token}`}>Open label</a></div>)}</div>}
    {(home.live || []).length > 0 && <details className="dealer-section"><summary>My items for sale ({home.live.length})</summary><ul className="dealer-list">{home.live.map(x => <li key={x.id}><a href={`/item/${x.id}`} target="_blank" rel="noopener noreferrer">{x.title}</a><span>{usdc(x.price_cents)}{x.status === 'pending' ? ' · a buyer is waiting' : ''}</span></li>)}</ul></details>}
    {(home.sold || []).length > 0 && <details className="dealer-section"><summary>Sold and paid ({home.sold.length})</summary><ul className="dealer-list">{home.sold.map(x => <li key={x.sold_at + x.title}><span>{x.title}</span><span>{usdc(x.price_cents)} · you receive {usdc(x.you_receive_cents)} · {x.paid_out ? 'paid out' : x.delivered_at ? 'delivered, payout coming' : x.shipped_at ? 'shipped' : 'sold ' + when(x.sold_at)}</span></li>)}</ul></details>}
    {service
      ? (leaving
        ? <div className="dealer-todo-item"><strong>Switch to a regular seller account?</strong><span>You keep your account and your listings. You will list and answer buyers yourself, and the normal seller fee applies instead of this arrangement. Credabilia will no longer answer buyers or ship for you.</span><button type="button" className="primary" disabled={busy} onClick={leave}>Yes, switch my account</button> <button type="button" className="text-button" disabled={busy} onClick={() => setLeaving(false)}>Cancel</button></div>
        : <p className="dealer-muted">Want to run everything yourself? <button type="button" className="dealer-switch-link" onClick={() => setLeaving(true)}>Switch to a regular seller account</button></p>)
      : <p className="dealer-muted">Want the full seller tools later? <a href="/">Sign in</a> with your email and everything here comes with you.</p>}
  </section>;
}

// Shown in place of the reply box when a Trusted dealer opens a buyer's conversation. Credabilia answers for them; the switch is one tap and one-way,
// and the server refuses it while any order is open. After switching the same conversation opens up and they carry on themselves.
export function DealerDmCard({ service }) {
  const [confirming, setConfirming] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function leave() { setBusy(true); setError(''); try { await service.dealerLeave(); window.location.reload(); } catch (err) { setError(err.message); setBusy(false); } }
  return <div className="dealer-todo-item dealer-dm-card" role="status">
    <strong>Credabilia is handling this buyer for you.</strong>
    <span>We answer buyers for items Managed by Credabilia, so you do not need to reply here. We will ask you, with one tap, whenever a buyer needs to know if an item is still available.</span>
    {confirming
      ? <>
        <span>Switch to a regular seller account? You keep your account and your listings. You will answer buyers yourself and the normal seller fee applies instead of this arrangement. Credabilia will no longer answer buyers or ship for you. This cannot be undone, and it waits until your open orders are complete.</span>
        <div><button type="button" className="primary" disabled={busy} onClick={leave}>{busy ? 'Switching…' : 'Yes, switch my account'}</button> <button type="button" className="text-button" disabled={busy} onClick={() => { setConfirming(false); setError(''); }}>Cancel</button></div>
      </>
      : <span>Want to answer buyers yourself? <button type="button" className="dealer-switch-link" onClick={() => setConfirming(true)}>Switch to a regular seller account</button></span>}
    {error && <p role="alert" className="error">{error}</p>}
  </div>;
}

// The page behind a dealer's personal link. The link in the address is the only credential: it can send files to this dealer's account and nothing more.
// It signs nobody in, so the "see my items" button is an ordinary sign-in.
export function DealerUploadPage({ token }) {
  const [phase, setPhase] = useState('loading'), [info, setInfo] = useState(null), [message, setMessage] = useState('');
  const [picked, setPicked] = useState([]), [notes, setNotes] = useState(''), [progress, setProgress] = useState({ done: 0, total: 0 });
  const [outcome, setOutcome] = useState(null), [over, setOver] = useState(false);
  const storage = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    document.title = 'Send us your items | Credabilia';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    callUpload({ action: 'open', token }).then(data => { setInfo(data); setMessage(''); setPhase('ready'); }).catch(err => { setMessage(err.message); setPhase(err.status === 404 ? 'invalid' : 'error'); });
    return () => robots.remove();
  }, [token]);

  function addFiles(list) { const next = [...list].filter(file => file && file.size > 0); if (next.length) setPicked(current => [...current, ...next]); }

  async function send() {
    const files = [...picked];
    if (notes.trim()) files.push(new File([notes.trim()], `notes-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, { type: 'text/plain' }));
    if (!files.length) return;
    setPhase('uploading'); setMessage(''); setProgress({ done: 0, total: files.length });
    if (!storage.current) storage.current = createClient((import.meta.env.VITE_SUPABASE_URL || '').trim(), PUBLISHABLE(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }).storage.from('dealer-uploads');
    let saved = 0; const problems = []; let stopped = '';
    for (let start = 0; start < files.length && !stopped; start += BATCH) {
      const batch = files.slice(start, start + BATCH);
      try {
        const { files: signed } = await callUpload({ action: 'sign', token, files: batch.map(f => ({ name: f.name, type: f.type, size: f.size })) });
        const sent = await runPool(signed.map((s, i) => ({ s, file: batch[i] })), PARALLEL, async ({ s, file }) => {
          if (s.error) { problems.push(`${file.name}: ${s.error}`); setProgress(p => ({ ...p, done: p.done + 1 })); return null; }
          const { error } = await storage.current.uploadToSignedUrl(s.path, s.token, file, { contentType: s.type });
          setProgress(p => ({ ...p, done: p.done + 1 }));
          if (error) { problems.push(`${file.name}: did not upload`); return null; }
          return { path: s.path, name: file.name, type: s.type, size: file.size };
        });
        const arrived = sent.filter(Boolean);
        if (arrived.length) {
          const result = await callUpload({ action: 'done', token, files: arrived });
          saved += result.saved; for (const name of result.failed || []) problems.push(`${name}: could not be saved`);
        }
      } catch (err) { stopped = err.message; if (err.status === 404) { setPhase('invalid'); setMessage(err.message); return; } }
    }
    setOutcome({ saved, problems, stopped });
    setPicked([]); setNotes('');
    setPhase(saved > 0 ? 'done' : 'ready');
    if (!saved) setMessage(stopped || 'None of the files could be sent. Photos, PDFs and spreadsheets under 25 MB work best.');
  }

  const stores = storeBadgesFor(typeof navigator === 'undefined' ? '' : navigator.userAgent);
  const first = !!info?.welcome;
  const name = info?.business_name;

  let body;
  if (phase === 'loading') body = <p role="status">Opening your page…</p>;
  else if (phase === 'invalid' || phase === 'error') body = <><h1>{phase === 'invalid' ? 'This link is not valid any more' : 'Something went wrong'}</h1><p>{message || 'Ask us for a new link and we will send it right away.'}</p></>;
  else if (phase === 'done') body = <>
    <img className="dealer-art" src="/brand/dealer/dealer-received-v1.webp" width="1200" height="800" alt="King Credion giving a thumbs up next to a sealed package"/>
    <h1>Got it. Thank you{name ? `, ${name}` : ''}.</h1>
    <p>We received {outcome.saved} {outcome.saved === 1 ? 'file' : 'files'}. We will turn them into listings and let you know when your new items are up.</p>
    {outcome.problems.length > 0 && <ul className="dealer-list" aria-label="Files that could not be sent">{outcome.problems.map(p => <li key={p} className="is-error">{p}</li>)}</ul>}
    <PayoutCard ready={!!info?.payouts_ready} first={first}/>
    <div className="dealer-actions">
      <button type="button" className="primary" onClick={() => { setOutcome(null); setPhase('ready'); }}>Add more</button>
      <a className="text-button" href="/">Sign in to see my items</a>
    </div>
    {first && stores.length > 0 && <><p className="dealer-muted">Want alerts on your phone? Get the app.</p>
      <div className="dealer-stores">
        {stores.includes('apple') && <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/app-store-badge-en.svg" width="120" height="40" alt="Download on the App Store"/></a>}
        {stores.includes('google') && <a href={playStoreUrl('dealer_upload')} target="_blank" rel="noopener noreferrer"><img src="/brand/google-play-official-en.png" width="646" height="250" alt="Get it on Google Play"/></a>}
      </div></>}
  </>;
  else body = <>
    {first
      ? <><img className="dealer-art" src="/brand/dealer/dealer-welcome-hero-v1.webp" width="1600" height="900" alt="King Credion presenting a badge"/>
        <img className="dealer-badge-big" src="/brand/badges/managed-by-credabilia-v1-640.webp" width="640" height="199" alt="Managed by Credabilia badge"/>
        <h1>Congratulations{name ? `, ${name}` : ''}. Your items are Managed by Credabilia.</h1>
        <p>Send us your photos and any spreadsheet you have. We turn them into listings, answer buyers, and call you when someone wants to buy. There is nothing to pay until something sells.</p>
        <PayoutCard ready={!!info?.payouts_ready} first/></>
      : <><img className="dealer-art" src="/brand/dealer/dealer-upload-header-v1.webp" width="1600" height="600" alt="King Credion with boxed memorabilia and a camera"/>
        <DealerHome token={token}/>
        <h1>Add more items{name ? `, ${name}` : ''}</h1>
        <p>Photos, spreadsheets, PDFs. Send as many as you like.</p></>}
    <PhotoTips/>
    <div className={`dealer-drop${over ? ' is-over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
      <button type="button" className="primary" onClick={() => input.current?.click()} disabled={phase === 'uploading'}>{picked.length ? 'Add more photos or files' : 'Choose photos or files'}</button>
      <input ref={input} type="file" multiple accept="image/*,.heic,.heif,.pdf,.csv,.xls,.xlsx,.txt" aria-label="Choose photos or files" onChange={e => { addFiles(e.target.files); e.target.value = ''; }}/>
      <span className="dealer-muted">Photos from your phone or computer, spreadsheets, PDFs. Up to 25 MB each.</span>
    </div>
    {picked.length > 0 && <ul className="dealer-list dealer-picked" aria-label="Files ready to send">
      {picked.map((file, i) => <li key={file.name + i}><span className="dealer-file-name"><FileKindIcon name={file.name} type={file.type}/><span>{file.name}</span></span><button type="button" className="text-button" disabled={phase === 'uploading'} onClick={() => setPicked(list => list.filter((_, j) => j !== i))} aria-label={`Remove ${file.name}`}>Remove</button></li>)}
    </ul>}
    <label className="dealer-notes">Anything we should know? (optional)
      <textarea value={notes} maxLength={4000} onChange={e => setNotes(e.target.value)} placeholder="Prices, what is signed, who signed it, where it came from…" disabled={phase === 'uploading'}/>
    </label>
    {message && <p role="alert" className="error">{message}</p>}
    {phase === 'uploading' && <div role="status" aria-live="polite"><div className="dealer-progress"><span style={{ width: `${progress.total ? Math.round(progress.done / progress.total * 100) : 0}%` }}/></div><p className="dealer-muted">Sending {progress.done} of {progress.total}. Please keep this page open.</p></div>}
    <div className="dealer-actions"><button type="button" className="primary" disabled={phase === 'uploading' || (!picked.length && !notes.trim())} onClick={send}>{phase === 'uploading' ? 'Sending…' : 'Send to Credabilia'}</button></div>
    {!first && <PayoutCard ready={!!info?.payouts_ready}/>}
  </>;
  return <main className="dealer-page"><div className="dealer-card">{body}</div></main>;
}

// The page behind the one-time payout link: signs the dealer in on this device (one-time token for their own account) and opens the payout setup.
// Nothing here asks for a code or a password. If the dealer has already finished the Stripe form, the link says so and does nothing else.
export function DealerPayoutPage({ token, service }) {
  const [phase, setPhase] = useState('loading'), [name, setName] = useState(''), [message, setMessage] = useState('');
  useEffect(() => {
    document.title = 'Set up your payouts | Credabilia';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    let alive = true;
    (async () => {
      try {
        const response = await fetch(`${(import.meta.env.VITE_SUPABASE_URL || '').trim()}/functions/v1/dealer-payout`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE() }, body: JSON.stringify({ token }) });
        const data = await response.json().catch(() => ({}));
        if (!alive) return;
        if (!response.ok) { setMessage(data.error || 'Something went wrong. Please try again.'); setPhase(response.status === 404 ? 'invalid' : 'error'); return; }
        setName(data.business_name || '');
        if (data.done) { setPhase('done'); return; }
        await service.signInWithTokenHash(data.token_hash);
        window.location.replace('/?payouts=setup');
      } catch (err) { if (alive) { setMessage(err.message || 'Something went wrong. Please try again.'); setPhase('error'); } }
    })();
    return () => { alive = false; robots.remove(); };
  }, [token]);
  let body;
  if (phase === 'loading') body = <p role="status">Opening your payout setup…</p>;
  else if (phase === 'done') body = <><img className="dealer-art" src="/brand/dealer/dealer-received-v1.webp" width="1200" height="800" alt=""/><h1>Your payouts are set up{name ? `, ${name}` : ''}.</h1><p>Buyers can now purchase your items. Nothing more to do here.</p><div className="dealer-actions"><a className="primary dealer-cta" href="/">Open Credabilia</a></div></>;
  else body = <><h1>{phase === 'invalid' ? 'This link has expired' : 'Something went wrong'}</h1><p>{message || 'Ask us for a new link and we will send it right away.'}</p></>;
  return <main className="dealer-page"><div className="dealer-card">{body}</div></main>;
}

// The address a dealer ships from. Used on the price page, on the Yes page when it is still missing, and by the operator in admin.
export function ShipFromForm({ initial, phone, onSave, saveLabel = 'Save address', title = 'Where do we ship from?', note }) {
  const [form, setForm] = useState({ name: initial?.name || '', street1: initial?.street1 || '', street2: initial?.street2 || '', city: initial?.city || '', state: initial?.state || '', zip: initial?.zip || '', phone: initial?.phone || phone || '' });
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const set = key => e => setForm({ ...form, [key]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await onSave({ ...form, country: 'US' }); } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return <form className="dealer-ship-from" onSubmit={submit}>
    <h3>{title}</h3>
    {note && <p className="dealer-muted">{note}</p>}
    <label>Name on the package<input value={form.name} maxLength={100} onChange={set('name')} placeholder="Business or your name" autoComplete="name"/></label>
    <label>Street address<input required value={form.street1} maxLength={100} onChange={set('street1')} autoComplete="address-line1"/></label>
    <label>Apt, suite (optional)<input value={form.street2} maxLength={100} onChange={set('street2')} autoComplete="address-line2"/></label>
    <div className="dealer-ship-row">
      <label>City<input required value={form.city} maxLength={60} onChange={set('city')} autoComplete="address-level2"/></label>
      <label>State<input required value={form.state} maxLength={30} onChange={set('state')} autoComplete="address-level1" placeholder="NV"/></label>
      <label>ZIP<input required inputMode="numeric" value={form.zip} maxLength={12} onChange={set('zip')} autoComplete="postal-code"/></label>
    </div>
    <label>Phone (the carrier may call)<input type="tel" value={form.phone} maxLength={30} onChange={set('phone')} autoComplete="tel"/></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button type="submit" className="primary" disabled={busy}>{busy ? 'Saving…' : saveLabel}</button>
  </form>;
}
const addressLine = a => a ? [a.name, a.street1, a.street2, [a.city, a.state].filter(Boolean).join(', ') + (a.zip ? ' ' + a.zip : '')].filter(Boolean).join(' · ') : '';

// The page behind the price link: one card per draft item, the dealer sets a price (the item goes live) or says it is not for sale.
const PRICE_URL = () => `${(import.meta.env.VITE_SUPABASE_URL || '').trim()}/functions/v1/dealer-prices`;
async function callPrices(body) {
  const response = await fetch(PRICE_URL(), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE() }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}
export const dollarsToCents = text => { const n = Number(String(text).replace(/[$,\s]/g, '')); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };
export const youReceive = (cents, bps) => Math.round(cents * (10000 - bps) / 10000);
const usd = cents => (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 });

const ISSUER_NAMES = { psa: 'PSA/DNA', jsa: 'JSA', bas: 'Beckett', sgc: 'SGC', cgc: 'CGC', uda: 'Upper Deck Authenticated', fanatics: 'Fanatics', steiner: 'Steiner', tristar: 'TriStar', mlb: 'MLB Authentication', frameworth: 'Frameworth', tag: 'TAG', sia: 'SIA', meigray: 'MeiGray', mears: 'MEARS', resolution: 'Resolution Photomatching', mounted: 'Mounted Memories', global: 'Global Authentics', nflauction: 'NFL Auction', fiterman: 'Fiterman', other: 'Other' };
export const certificateLine = c => c ? [c.issuer === 'other' ? (c.company || 'Other') : (ISSUER_NAMES[c.issuer] || c.issuer || ''), c.number ? `#${c.number}` : ''].filter(Boolean).join(' ') : '';

// The certificate we attached to a draft, for the seller to check. Setting the price says it is right; the link under it says it is wrong.
function CertificateCheck({ item, onFlag, busy }) {
  const [flagging, setFlagging] = useState(false), [note, setNote] = useState('');
  if (!item.certificate) return <div className="dealer-price-cert"><div><strong>No certificate attached.</strong><span className="dealer-muted">If this item has one, tell us and we will add it before it goes live.</span>{!flagging ? <button type="button" className="text-button" onClick={() => setFlagging(true)}>It has a certificate</button> : <FlagNote note={note} setNote={setNote} busy={busy} onSend={() => onFlag(item, note || 'This item has a certificate that is not attached.')}/>}</div></div>;
  return <div className="dealer-price-cert">
    {item.certificate.photo && <img src={item.certificate.photo} alt="Certificate" loading="lazy" decoding="async"/>}
    <div>
      <strong>Certificate: {certificateLine(item.certificate) || 'attached'}</strong>
      <span className="dealer-muted">Is this the right certificate for this item?</span>
      {!flagging ? <button type="button" className="text-button" onClick={() => setFlagging(true)}>No, not this one</button>
        : <FlagNote note={note} setNote={setNote} busy={busy} onSend={() => onFlag(item, note || 'Not the right certificate.')}/>}
    </div>
  </div>;
}
function FlagNote({ note, setNote, busy, onSend }) {
  return <div className="dealer-price-flag">
    <textarea value={note} maxLength={500} placeholder="Which certificate goes with it? Anything that helps us fix it." onChange={e => setNote(e.target.value)} disabled={busy}/>
    <button type="button" className="primary" disabled={busy} onClick={onSend}>Send to Credabilia</button>
  </div>;
}

function PriceCard({ item, bps, onAnswer, busy, blocked, onFlag }) {
  const [price, setPrice] = useState(item.suggested_cents ? String(item.suggested_cents / 100) : '');
  const cents = dollarsToCents(price);
  const ok = Number.isFinite(cents) && cents >= 500;
  return <article className="dealer-price-card">
    {item.photo && <img src={item.photo} alt="" loading="lazy" decoding="async"/>}
    <h3>{item.title}</h3>
    <p className="dealer-muted">{item.description}</p>
    {onFlag && <CertificateCheck item={item} onFlag={onFlag} busy={busy}/>}
    <label>Your price (USD)
      <input inputMode="decimal" placeholder="0.00" value={price} onChange={e => setPrice(e.target.value)} disabled={busy}/>
    </label>
    {ok && <p className="dealer-receive">You receive about <strong>{usd(youReceive(cents, bps))}</strong> after our {money(bps)}.</p>}
    <div className="dealer-actions">
      {blocked && <p className="dealer-muted">Add the address you ship from above to list this.</p>}
      <button type="button" className="primary" disabled={!ok || busy || blocked} onClick={() => onAnswer(item, 'price', cents)}>Set price and list it</button>
      <button type="button" className="text-button" disabled={busy} onClick={() => onAnswer(item, 'pass')}>Not for sale</button>
    </div>
  </article>;
}

export function DealerPricePage({ token }) {
  const [phase, setPhase] = useState('loading'), [info, setInfo] = useState(null), [items, setItems] = useState([]), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [listed, setListed] = useState(0), [editingAddress, setEditingAddress] = useState(false);
  useEffect(() => {
    document.title = 'Set your prices | Credabilia';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    callPrices({ action: 'open', token }).then(data => { setInfo(data); setItems(data.items); setPhase('ready'); }).catch(err => { setMessage(err.message); setPhase(err.status === 404 ? 'invalid' : 'error'); });
    return () => robots.remove();
  }, [token]);
  async function answer(item, action, cents) {
    setBusy(true); setMessage('');
    try {
      await callPrices({ action, token, listing_id: item.id, price_cents: cents });
      setItems(list => list.filter(entry => entry.id !== item.id));
      if (action === 'price') setListed(n => n + 1);
    } catch (err) { setMessage(err.message); } finally { setBusy(false); }
  }
  // The seller says the certificate is wrong: the item goes back to us and leaves this page until it is fixed.
  async function flag(item, note) {
    setBusy(true); setMessage('');
    try { await callPrices({ action: 'flag', token, listing_id: item.id, note }); setItems(list => list.filter(entry => entry.id !== item.id)); setMessage(`Thanks. We will fix the certificate on "${item.title}" and send you a new link for it.`); }
    catch (err) { setMessage(err.message); } finally { setBusy(false); }
  }
  let body;
  if (phase === 'loading') body = <p role="status">Opening your items…</p>;
  else if (phase !== 'ready') body = <><h1>{phase === 'invalid' ? 'This link has expired' : 'Something went wrong'}</h1><p>{message || 'Ask us for a new link and we will send it right away.'}</p></>;
  else if (!items.length) body = <>
    <img className="dealer-art" src="/brand/dealer/dealer-items-live-v1.webp" width="1600" height="900" alt="King Credion presenting the dealer's items on a shelf"/>
    <h1>{listed ? `Your items are live, ${info.business_name}.` : 'Nothing is waiting for a price.'}</h1>
    <p>{listed ? 'Buyers can find them now. When someone wants one, we call you to confirm it is still available.' : 'You have answered everything. We will send a new link when there is more.'}</p>
    <PayoutCard ready={info.payouts_ready} first={!!listed}/>
  </>;
  else body = <>
    <img className="dealer-art" src="/brand/dealer/dealer-price-v1.webp" width="1600" height="900" alt="King Credion with price tags"/>
    <h1>Set your prices, {info.business_name}</h1>
    <p>{items.length} item{items.length === 1 ? '' : 's'} waiting. Set a price and the item goes live. We take {money(info.fee_bps)} only when it sells, and that covers payment processing.</p>
    {message && <p role="alert" className="error">{message}</p>}
    {info.ship_from && !editingAddress ? <p className="dealer-ship-saved">Shipping from: {addressLine(info.ship_from)} <button type="button" className="text-button" onClick={() => setEditingAddress(true)}>Change</button></p>
      : <ShipFromForm initial={info.ship_from} phone={info.phone} saveLabel="Save address" note="Printed on the shipping label. We email you the label when something sells." onSave={async address => { await callPrices({ action: 'ship_from', token, address }); setInfo(current => ({ ...current, ship_from: address })); setEditingAddress(false); setMessage(''); }}/>}
    <div className="dealer-price-list">{items.map(item => <PriceCard key={item.id} item={item} bps={info.fee_bps} onAnswer={answer} busy={busy} blocked={!info.ship_from} onFlag={flag}/>)}</div>
  </>;
  return <main className="dealer-page"><div className="dealer-card">{body}</div></main>;
}

// The page behind the label link: the label to print or save, the carrier and the tracking number.
const LABEL_URL = () => `${(import.meta.env.VITE_SUPABASE_URL || '').trim()}/functions/v1/dealer-label`;
export function DealerLabelPage({ token }) {
  const [phase, setPhase] = useState('loading'), [info, setInfo] = useState(null), [message, setMessage] = useState('');
  useEffect(() => {
    document.title = 'Your shipping label | Credabilia';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    fetch(LABEL_URL(), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE() }, body: JSON.stringify({ token }) })
      .then(async response => { const data = await response.json().catch(() => ({})); if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong.'), { status: response.status }); return data; })
      .then(data => { setInfo(data); setPhase('ready'); }).catch(err => { setMessage(err.message); setPhase(err.status === 404 ? 'invalid' : 'error'); });
    return () => robots.remove();
  }, [token]);
  let body;
  if (phase === 'loading') body = <p role="status">Opening your label…</p>;
  else if (phase !== 'ready') body = <><h1>{phase === 'invalid' ? 'This link has expired' : 'Something went wrong'}</h1><p>{message || 'Call us and we will send a new one.'}</p></>;
  else body = <>
    <h1>Your item sold, {info.business_name}</h1>
    <div className="dealer-answer-item">{info.photo && <img src={info.photo} alt="" decoding="async"/>}<h2>{info.title}</h2></div>
    <ol className="dealer-steps"><li>Tap "Open the label (PDF)", then use the Print or Share button in the viewer. Or save it and print at a shop.</li><li>Pack the item safely and tape the label on the outside.</li><li>Drop it off with {info.carrier || 'the carrier'}. It is already paid for.</li></ol>
    <div className="dealer-actions dealer-answer-actions">
      <a className="primary button-link" href={info.label_url} target="_blank" rel="noopener noreferrer">Open the label (PDF)</a>
    </div>
    {info.tracking_number && <p className="dealer-muted">{info.carrier} {info.service} · tracking {info.tracking_url ? <a href={info.tracking_url} target="_blank" rel="noopener noreferrer">{info.tracking_number}</a> : info.tracking_number}{info.delivered ? ' · delivered' : ''}</p>}
    <p className="dealer-muted">Payment arrives in your Stripe account after the buyer receives the item. Questions? Call us.</p>
  </>;
  return <main className="dealer-page"><div className="dealer-card">{body}</div></main>;
}

// The page behind the Yes / No links in the buy-request email. Opening it only looks; the dealer taps a button to answer.
const ANSWER_URL = () => `${(import.meta.env.VITE_SUPABASE_URL || '').trim()}/functions/v1/dealer-answer`;
async function callAnswer(body) {
  const response = await fetch(ANSWER_URL(), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: PUBLISHABLE() }, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: response.status });
  return data;
}

export function DealerAnswerPage({ token, preferred }) {
  const [phase, setPhase] = useState('loading'), [info, setInfo] = useState(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = 'Is it still available? | Credabilia';
    const robots = document.createElement('meta'); robots.name = 'robots'; robots.content = 'noindex, nofollow'; document.head.appendChild(robots);
    callAnswer({ action: 'open', token }).then(data => { setInfo(data); setPhase('ready'); }).catch(err => { setMessage(err.message); setPhase(err.status === 404 ? 'invalid' : 'error'); });
    return () => robots.remove();
  }, [token]);
  async function answer(action) {
    setBusy(true); setMessage('');
    try { setInfo(await callAnswer({ action, token })); } catch (err) { setMessage(err.message); } finally { setBusy(false); }
  }
  let body;
  if (phase === 'loading') body = <p role="status">Opening…</p>;
  else if (phase !== 'ready') body = <><h1>{phase === 'invalid' ? 'This link is not valid' : 'Something went wrong'}</h1><p>{message || 'Please call us and we will take care of it.'}</p></>;
  else {
    const item = <div className="dealer-answer-item">{info.photo && <img src={info.photo} alt="" decoding="async"/>}<h2>{info.title}</h2><p className="dealer-muted">{usd(info.price_cents)}</p></div>;
    if (info.state === 'open') body = <>
      <h1>Is it still available?</h1>
      <p>A buyer wants this item. Tap one button and we take care of the rest.</p>
      {item}
      {message && <p role="alert" className="error">{message}</p>}
      <div className="dealer-actions dealer-answer-actions">
        <button type="button" className={preferred === 'no' ? 'text-button' : 'primary'} disabled={busy} onClick={() => answer('yes')}>Yes, it is still available</button>
        <button type="button" className={preferred === 'no' ? 'primary' : 'text-button'} disabled={busy} onClick={() => answer('no')}>No, it is sold</button>
      </div>
    </>;
    else if (info.state === 'yes') body = <><h1>Thank you, we told the buyer</h1><p>The buyer can pay now. When they do, we email you the shipping label.</p>{item}
      {info.needs_ship_from && <ShipFromForm phone={info.phone} title="One more thing: where do we ship from?" note="We need this to make your label." onSave={async address => { await callAnswer({ action: 'ship_from', token, address }); setInfo(current => ({ ...current, needs_ship_from: false })); }}/>}</>;
    else if (info.state === 'no') body = <><h1>Thank you, we took it down</h1><p>We told the buyer it is no longer available and removed the item.</p>{item}</>;
    else body = <><h1>This request has ended</h1><p>It was not answered in time, so the item went back on sale. Call us if it is no longer available.</p>{item}</>;
  }
  return <main className="dealer-page"><div className="dealer-card">{body}</div></main>;
}

// Photos are resized to 1800 px on the long side before cleaning, exactly as the app does for sellers, so the result is small enough to use as a main photo.
export async function shrinkToJpeg(blob, longest = 1800) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(out => out ? resolve(out) : reject(new Error('Could not prepare the photo.')), 'image/jpeg', 0.88));
}

const money = bps => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;
const when = value => value ? new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never';
const size = bytes => bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

// The message the operator pastes into a text or email, one per kind of link.
export function linkMessage(link) {
  const hello = link.name ? `Hi ${link.name}, ` : 'Hi, ';
  if (link.kind === 'payout') return `${hello}tap this link to set up how you get paid on Credabilia. It takes about 5 minutes and opens Stripe's secure form: ${link.url}`;
  if (link.kind === 'price') return `${hello}your items are ready. Tap this link to set your price on each one: ${link.url}`;
  if (link.kind === 'label') return `${hello}your item sold. Here is your shipping label to print: ${link.url}`;
  return `${hello}this is your personal Credabilia link. Tap it to send us your photos and files: ${link.url}`;
}

// Staff: add photos and files to a dealer's account from here (for a dealer whose items you post yourself). Same pipeline as the dealer's own upload link.
function OperatorAddFiles({ dealer, service, onDone }) {
  const [picked, setPicked] = useState([]), [note, setNote] = useState(''), [phase, setPhase] = useState('ready'), [progress, setProgress] = useState({ done: 0, total: 0 }), [message, setMessage] = useState('');
  const input = useRef(null), storage = useRef(null);
  async function send() {
    const files = [...picked];
    if (note.trim()) files.push(new File([note.trim()], `notes-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, { type: 'text/plain' }));
    if (!files.length) return;
    setPhase('uploading'); setMessage(''); setProgress({ done: 0, total: files.length });
    if (!storage.current) storage.current = createClient((import.meta.env.VITE_SUPABASE_URL || '').trim(), PUBLISHABLE(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    let saved = 0; const problems = [];
    try {
      for (let start = 0; start < files.length; start += BATCH) {
        const batch = files.slice(start, start + BATCH);
        const { files: signed } = await service.adminDealerAction({ action: 'op_sign', dealer_id: dealer.user_id, files: batch.map(f => ({ name: f.name, type: f.type, size: f.size })) });
        const sent = await runPool(signed.map((s, i) => ({ s, file: batch[i] })), PARALLEL, async ({ s, file }) => {
          if (s.error) { problems.push(`${file.name}: ${s.error}`); setProgress(p => ({ ...p, done: p.done + 1 })); return null; }
          const { error } = await storage.current.storage.from('dealer-uploads').uploadToSignedUrl(s.path, s.token, file, { contentType: s.type });
          setProgress(p => ({ ...p, done: p.done + 1 }));
          if (error) { problems.push(`${file.name}: did not upload`); return null; }
          return { path: s.path, name: file.name, size: file.size };
        });
        const arrived = sent.filter(Boolean);
        if (arrived.length) { const result = await service.adminDealerAction({ action: 'op_done', dealer_id: dealer.user_id, files: arrived }); saved += result.saved; for (const name of result.failed || []) problems.push(`${name}: could not be saved`); }
      }
    } catch (err) { problems.push(err.message); }
    setPicked([]); setNote(''); setPhase('ready');
    setMessage(`${saved} ${saved === 1 ? 'file' : 'files'} added to ${dealer.business_name}.${problems.length ? ' Problems: ' + problems.join('; ') : ''}`);
    if (saved) onDone();
  }
  return <div className="dealer-add-files">
    <strong>Add photos for {dealer.business_name}</strong>
    <p className="field-note">Photos, PDFs or spreadsheets, up to 25 MB each. They land in this dealer's Files, ready for us to go over together in chat.</p>
    <button type="button" className="primary" disabled={phase === 'uploading'} onClick={() => input.current?.click()}>{picked.length ? 'Add more photos or files' : 'Choose photos or files'}</button>
    <input ref={input} type="file" multiple hidden accept="image/*,.heic,.heif,.pdf,.csv,.xls,.xlsx,.txt" aria-label="Choose photos or files" onChange={e => { const next = [...e.target.files].filter(f => f && f.size > 0); if (next.length) setPicked(cur => [...cur, ...next]); e.target.value = ''; }}/>
    {picked.length > 0 && <ul className="dealer-list dealer-picked" aria-label="Files ready to add">{picked.map((file, i) => <li key={file.name + i}><span className="dealer-file-name"><FileKindIcon name={file.name} type={file.type}/><span>{file.name}</span></span><button type="button" className="text-button" disabled={phase === 'uploading'} onClick={() => setPicked(cur => cur.filter((_, j) => j !== i))}>Remove</button></li>)}</ul>}
    <label className="dealer-notes">Note for this batch (optional)
      <textarea value={note} maxLength={4000} onChange={e => setNote(e.target.value)} placeholder="What these are, who signed them, where they came from, any price in mind…" disabled={phase === 'uploading'}/>
    </label>
    {phase === 'uploading' && <p role="status">Adding… {progress.done} of {progress.total}</p>}
    {message && <p role="status" className="field-note"><strong>{message}</strong></p>}
    <button type="button" className="primary" disabled={phase === 'uploading' || (!picked.length && !note.trim())} onClick={send}>{phase === 'uploading' ? 'Adding…' : 'Add to this dealer'}</button>
  </div>;
}

// Staff: a dealer's photos sorted into items, each with its certificate. The sorter proposes the groups; the operator fixes them, fills in what is
// missing, and turns each into a draft listing. The seller then checks the certificate when they set the price.
const ITEM_FIELDS = ['title', 'signer', 'category', 'issuer', 'certificate_number', 'certificate_company', 'description'];
function DealerItems({ dealer, service, onDrafted }) {
  const [data, setData] = useState(null), [urls, setUrls] = useState({}), [busy, setBusy] = useState(false), [note, setNote] = useState(''), [edits, setEdits] = useState({}), [showDone, setShowDone] = useState(false);
  const load = async () => {
    const [found, links] = await Promise.all([service.adminDealerItems(dealer.user_id), service.adminDealerAction({ action: 'upload_urls', dealer_id: dealer.user_id }).catch(() => ({ urls: {} }))]);
    setData(found || { items: [], unassigned: [] }); setUrls(links.urls || {});
  };
  useEffect(() => { load().catch(err => setNote('Could not load the items: ' + err.message)); }, [dealer.user_id]);
  async function run(label, action) { setBusy(true); setNote(''); try { const out = await action(); await load(); if (label) setNote(label(out)); } catch (err) { setNote(err.message); } finally { setBusy(false); } }
  const sort = () => run(out => `Sorted ${out.looked_at} photos into ${out.saved} item${out.saved === 1 ? '' : 's'}${out.left_over ? `, ${out.left_over} left over below` : ''}.`, () => service.adminDealerAction({ action: 'sort_items', dealer_id: dealer.user_id }));
  const field = (item, key) => edits[item.id]?.[key] ?? item[key] ?? '';
  const edit = (item, key, value) => setEdits(all => ({ ...all, [item.id]: { ...(all[item.id] || {}), [key]: value } }));
  const patchOf = item => Object.fromEntries(ITEM_FIELDS.map(key => [key, field(item, key)]));
  const save = item => run(() => 'Saved.', () => service.adminUpdateDealerItem(item.id, patchOf(item)));
  const photosOf = item => item.photos.map(p => p.id);
  const setCertificate = (item, photo) => run(null, () => service.adminUpdateDealerItem(item.id, { certificate_id: photo.id, photo_ids: photosOf(item).filter(id => id !== photo.id) }));
  const unsetCertificate = item => run(null, () => service.adminUpdateDealerItem(item.id, { certificate_id: null, photo_ids: [...photosOf(item), item.certificate.id] }));
  const removePhoto = (item, photo) => run(null, () => service.adminUpdateDealerItem(item.id, { photo_ids: photosOf(item).filter(id => id !== photo.id) }));
  const addTo = (photo, target) => run(null, async () => {
    if (target === 'new') return service.adminAddDealerItem(dealer.user_id, [photo.id]);
    const item = data.items.find(i => i.id === target); if (!item) return;
    return service.adminUpdateDealerItem(item.id, { photo_ids: [...photosOf(item), photo.id] });
  });
  const skip = item => run(() => 'Skipped.', () => service.adminUpdateDealerItem(item.id, { status: 'skipped' }));
  const unskip = item => run(null, () => service.adminUpdateDealerItem(item.id, { status: 'new' }));
  const clearFlag = item => run(() => 'Flag cleared. Make the draft again when it is fixed.', () => service.adminUpdateDealerItem(item.id, { clear_flag: true }));
  // The browser fetches each photo, shrinks it to a JPEG, and sends the lot with the words; the server puts them in listing-media and makes the draft.
  const draft = item => run(() => 'Draft made. It is waiting for the seller\'s price.', async () => {
    const fields = patchOf(item);
    if (String(fields.title).trim().length < 4) throw new Error('Give the item a title first.');
    if (String(fields.description).trim().length < 20) throw new Error('Write a short description first (at least 20 characters).');
    await service.adminUpdateDealerItem(item.id, fields);
    const fetchJpeg = async photo => shrinkToJpeg(await (await fetch((await service.adminDealerAction({ action: 'file', path: photo.storage_path })).url)).blob());
    const main = item.photos[0];
    const blobs = []; for (const photo of item.photos) blobs.push(await fetchJpeg(photo));
    const certificateBlob = item.certificate ? await fetchJpeg(item.certificate) : null;
    const out = await service.adminDraftDealerItem({ item_id: item.id, ...fields, category: fields.category || 'Sports', cleaned_upload_id: main?.cleaned_path ? main.id : '' }, blobs, certificateBlob);
    onDrafted?.(); return out;
  });
  if (!data) return <p className="field-note">{note || 'Loading items…'}</p>;
  const visible = data.items.filter(i => showDone || i.status === 'new' || i.flagged_at);
  const openItems = data.items.filter(i => i.status === 'new');
  const thumb = (photo, extra) => <div key={photo.id} className={`dealer-item-photo${extra?.certificate ? ' is-certificate' : ''}`}>
    {urls[photo.id] ? <a href={urls[photo.id]} target="_blank" rel="noopener noreferrer"><img src={urls[photo.id]} alt={photo.file_name} loading="lazy"/></a> : <span>{photo.file_name}</span>}
    {extra?.buttons}
  </div>;
  return <div className="dealer-items">
    <div className="dealer-items-top">
      <strong>Items with their certificates</strong>
      <button type="button" className="primary" disabled={busy || !data.unassigned.length} onClick={sort}>{busy ? 'Working…' : `Sort ${data.unassigned.length} new photo${data.unassigned.length === 1 ? '' : 's'} into items`}</button>
      <button type="button" className="text-button" onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide drafted and skipped' : 'Show drafted and skipped'}</button>
    </div>
    <p className="field-note">The sorter groups each item's photos with the photo of its certificate and reads the issuer and number. Check each group (gold border = certificate), fix the words, then make the draft. The seller confirms the certificate when they set the price.</p>
    {note && <p role="status" className="field-note"><strong>{note}</strong></p>}
    {visible.map((item, index) => <section key={item.id} className={`dealer-item${item.status === 'drafted' ? ' is-drafted' : ''}${item.flagged_at ? ' is-flagged' : ''}`} aria-label={`Item ${index + 1}`}>
      <div className="dealer-item-head"><strong>Item {index + 1}{item.status !== 'new' ? ` · ${item.status}` : ''}</strong>
        {item.flagged_at && <span className="dealer-item-flag">Seller says the certificate is wrong{item.flag_note ? `: “${item.flag_note}”` : ''}</span>}</div>
      <div className="dealer-item-photos">
        {item.photos.map(photo => thumb(photo, { buttons: item.status === 'new' && <><button type="button" className="text-button" disabled={busy} onClick={() => setCertificate(item, photo)}>This is the certificate</button><button type="button" className="text-button" disabled={busy} onClick={() => removePhoto(item, photo)}>Remove</button></> }))}
        {item.certificate && thumb(item.certificate, { certificate: true, buttons: <><span>Certificate</span>{item.status === 'new' && <button type="button" className="text-button" disabled={busy} onClick={() => unsetCertificate(item)}>Not a certificate</button>}</> })}
        {!item.certificate && <span className="field-note">No certificate photo in this group.</span>}
      </div>
      {item.status === 'new' && <>
        <div className="dealer-item-fields">
          <label className="is-wide">Title<input maxLength={120} value={field(item, 'title')} onChange={e => edit(item, 'title', e.target.value)}/></label>
          <label>Signed by<input maxLength={100} value={field(item, 'signer')} onChange={e => edit(item, 'signer', e.target.value)}/></label>
          <label>Category<select value={field(item, 'category') || 'Sports'} onChange={e => edit(item, 'category', e.target.value)}>{['Sports', 'Entertainment', 'Art', 'Comics', 'History'].map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Certificate issuer<select value={field(item, 'issuer') || ''} onChange={e => edit(item, 'issuer', e.target.value)}><option value="">No certificate</option>{Object.entries(ISSUER_NAMES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
          <label>Certificate number<input maxLength={80} value={field(item, 'certificate_number')} onChange={e => edit(item, 'certificate_number', e.target.value)}/></label>
          {field(item, 'issuer') === 'other' && <label>Company<input maxLength={100} value={field(item, 'certificate_company')} onChange={e => edit(item, 'certificate_company', e.target.value)}/></label>}
          <label className="is-wide">Description<textarea maxLength={4000} value={field(item, 'description')} onChange={e => edit(item, 'description', e.target.value)}/></label>
        </div>
        <div className="dealer-actions">
          <button type="button" className="primary" disabled={busy || !item.photos.length} onClick={() => draft(item)}>{busy ? 'Working…' : 'Make draft listing'}</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => save(item)}>Save words</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => skip(item)}>Skip</button>
        </div>
      </>}
      {item.status === 'drafted' && item.flagged_at && <div className="dealer-actions"><button type="button" className="text-button" disabled={busy} onClick={() => clearFlag(item)}>Fixed: clear the flag</button></div>}
      {item.status === 'skipped' && <div className="dealer-actions"><button type="button" className="text-button" disabled={busy} onClick={() => unskip(item)}>Bring back</button></div>}
    </section>)}
    {data.unassigned.length > 0 && <div className="dealer-unassigned">
      <strong>{data.unassigned.length} photo{data.unassigned.length === 1 ? '' : 's'} in no item yet</strong>
      <div className="dealer-item-photos">{data.unassigned.map(photo => thumb(photo, { buttons: <select aria-label={`Put ${photo.file_name} in an item`} disabled={busy} value="" onChange={e => { if (e.target.value) addTo(photo, e.target.value); }}>
        <option value="">Put in…</option><option value="new">New item</option>{openItems.map((i, n) => <option key={i.id} value={i.id}>Item {visible.indexOf(i) + 1}{i.title ? `: ${i.title.slice(0, 30)}` : ''}</option>)}</select> }))}</div>
    </div>}
  </div>;
}

// Staff: buyers' messages about a dealer's item. The operator answers here, and the buyer sees it as "Credabilia, on behalf of <dealer>".
function DealerMessages({ service }) {
  const [list, setList] = useState([]), [text, setText] = useState({}), [busy, setBusy] = useState(null), [note, setNote] = useState(''), [broken, setBroken] = useState(false);
  const load = () => service.adminDealerMessages().then(found => { setList(found || []); setBroken(false); }).catch(() => setBroken(true));
  useEffect(() => { load(); }, []);
  if (broken) return <p role="alert" className="error">Could not load buyer messages. <button type="button" className="text-button" onClick={load}>Try again</button></p>;
  if (!list.length && !note) return null;
  async function send(entry) {
    const body = (text[entry.conversation_id] || '').trim(); if (!body) return;
    setBusy(entry.conversation_id); setNote('');
    try { await service.adminDealerReply(entry.conversation_id, body); setText(t => ({ ...t, [entry.conversation_id]: '' })); setNote('Sent. The buyer was notified.'); await load(); }
    catch (err) { setNote('Not sent: ' + err.message); } finally { setBusy(null); }
  }
  return <section className="dealer-requests dealer-messages" aria-label="Buyer messages for dealers">
    <h3>Buyer messages to answer ({list.length})</h3>
    {note && <p role="status" className="field-note"><strong>{note}</strong></p>}
    <ul>{list.map(entry => <li key={entry.conversation_id}>
      <div><strong>{entry.buyer_name}</strong> asked about <strong>{entry.title}</strong> <span className="field-note">({entry.dealer})</span>
        {(entry.thread || []).map((m, i) => <p key={i} className={m.from === 'buyer' ? 'dealer-msg-buyer' : 'dealer-msg-dealer field-note'}>{m.from === 'buyer' ? entry.buyer_name : 'You, for ' + entry.dealer}: {m.body}</p>)}
      </div>
      <label>Your answer (sent as "Credabilia, on behalf of {entry.dealer}")
        <textarea maxLength={1800} value={text[entry.conversation_id] || ''} onChange={e => setText(t => ({ ...t, [entry.conversation_id]: e.target.value }))} disabled={busy === entry.conversation_id}/>
      </label>
      <button type="button" className="primary" disabled={busy === entry.conversation_id || !(text[entry.conversation_id] || '').trim()} onClick={() => send(entry)}>{busy === entry.conversation_id ? 'Sending…' : 'Send answer'}</button>
    </li>)}</ul>
  </section>;
}

// Staff tab: add a dealer, get their personal upload link, see what they sent.
export function DealerAdmin({ service }) {
  const [dealers, setDealers] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  // Lists that did not load. An empty list and a failed one must never look the same.
  const [failed, setFailed] = useState([]), [adding, setAdding] = useState(false);
  const missed = (name, isMissing) => setFailed(list => isMissing ? (list.includes(name) ? list : [...list, name]) : list.filter(x => x !== name));
  const [form, setForm] = useState({ business_name: '', email: '', phone: '' }), [link, setLink] = useState(null), [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(null), [uploads, setUploads] = useState([]), [edit, setEdit] = useState(null), [addFilesFor, setAddFilesFor] = useState(null), [emailedLink, setEmailedLink] = useState(false);
  async function load() { setError(''); try { setDealers(await service.adminDealers() || []); } catch (err) { setError(err.message); } }
  useEffect(() => { load(); }, []);
  async function run(action) { setBusy(true); setError(''); try { await action(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  async function copy(text) { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setError('Could not copy. Select the link and copy it by hand.'); } }
  const create = e => { e.preventDefault(); run(async () => { const result = await service.adminDealerAction({ action: 'create', ...form }); setLink({ name: form.business_name, url: result.upload_url, existing: result.existing_account, phone: form.phone }); setForm({ business_name: '', email: '', phone: '' }); await load(); }); };
  const payoutLink = dealer => run(async () => { const result = await service.adminDealerAction({ action: 'payout_link', dealer_id: dealer.user_id }); setLink({ name: dealer.business_name, phone: dealer.contact_phone, url: result.payout_url, kind: 'payout', hours: result.expires_hours, dealerId: dealer.user_id, email: dealer.contact_email }); setEmailedLink(false); await load(); });
  const [requests, setRequests] = useState([]);
  const loadRequests = () => service.adminDealerRequests().then(list => { setRequests(list || []); missed('buyers waiting', false); }).catch(() => missed('buyers waiting', true));
  useEffect(() => { loadRequests(); }, []);
  const answerRequest = (entry, available) => run(async () => { await service.adminAnswerDealerRequest(entry.request_id, available); await loadRequests(); });
  const [sales, setSales] = useState([]), [addressFor, setAddressFor] = useState(null);
  const loadSales = () => service.adminDealerSales().then(list => { setSales(list || []); missed('dealer orders', false); }).catch(() => missed('dealer orders', true));
  useEffect(() => { loadSales(); }, []);
  const [confirmSale, setConfirmSale] = useState(null), [labelNote, setLabelNote] = useState(null);
  const buyLabel = sale => {
    setConfirmSale(null); setLabelNote({ id: sale.purchase_id, text: 'Buying the label… this takes a few seconds.' });
    run(async () => {
      try {
        const result = await service.adminDealerAction({ action: 'buy_label', purchase_id: sale.purchase_id });
        setLabelNote({ id: sale.purchase_id, text: `Label bought and emailed to the dealer.${result.tracking_number ? ' Tracking ' + result.tracking_number : ''}` });
        setLink({ name: sale.business_name, phone: sale.contact_phone, url: result.label_page_url, kind: 'label' }); await loadSales();
      } catch (err) { setLabelNote({ id: sale.purchase_id, error: true, text: 'Not bought: ' + err.message }); throw err; }
    });
  };
  // Everything about a sold order happens on its own card: the result is written there, not in the box at the top of the page.
  const [confirmText, setConfirmText] = useState(null);
  const onCard = (sale, note) => setLabelNote({ id: sale.purchase_id, ...note });
  const labelAction = (sale, work) => run(async () => { try { await work(); } catch (err) { onCard(sale, { error: true, text: err.message }); } });
  const copyLabelLink = sale => labelAction(sale, async () => {
    const url = service.adminDealerAction({ action: 'label_link', purchase_id: sale.purchase_id, send: false }).then(result => result.label_page_url);
    // The clipboard has to be asked for while the tap is still fresh, so hand it the link as a promise (Safari refuses a later write).
    let done = false;
    try {
      if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': url.then(u => new Blob([u], { type: 'text/plain' })) })]);
      else await navigator.clipboard.writeText(await url);
      done = true;
    } catch { /* the link is shown below to copy by hand */ }
    onCard(sale, { text: done ? 'Label link copied.' : 'Press and hold the link below to copy it.', url: await url });
  });
  const textLabel = sale => labelAction(sale, async () => {
    onCard(sale, { text: 'Sending the text…' });
    await service.adminDealerAction({ action: 'text_label', purchase_id: sale.purchase_id });
    onCard(sale, { text: `Label link texted to ${sale.contact_phone}.` });
  });
  const emailLabel = (sale, to) => labelAction(sale, async () => {
    await service.adminDealerAction({ action: 'label_link', purchase_id: sale.purchase_id, send: true });
    onCard(sale, { text: `Label emailed again to ${to || 'the dealer'}.` });
  });
  const priceLink = dealer => run(async () => { const result = await service.adminDealerAction({ action: 'price_link', dealer_id: dealer.user_id }); setLink({ name: dealer.business_name, phone: dealer.contact_phone, url: result.price_url, kind: 'price', days: result.expires_days, dealerId: dealer.user_id, email: dealer.contact_email }); setEmailedLink(false); await load(); });
  const newLink = dealer => run(async () => { const result = await service.adminDealerAction({ action: 'link', dealer_id: dealer.user_id }); setLink({ name: dealer.business_name, phone: dealer.contact_phone, url: result.upload_url }); await load(); });
  const openFiles = async dealerId => { setUploads(await service.adminDealerUploads(dealerId) || []); setOpen(dealerId); adminPlace.setDealer(dealerId); };
  const showUploads = dealer => run(async () => { if (open === dealer.user_id) { setOpen(null); adminPlace.setDealer(null); return; } await openFiles(dealer.user_id); });
  // Back where you were: the same dealer's files, at the same spot.
  const restored = useRef(false);
  useEffect(() => {
    if (!dealers || restored.current) return;
    restored.current = true;
    const id = adminPlace.dealer(), y = adminPlace.scroll();
    const reopen = id && dealers.some(d => d.user_id === id) ? openFiles(id).catch(() => {}) : Promise.resolve();
    if (y) reopen.then(() => setTimeout(() => window.scrollTo(0, y), 400));
  }, [dealers]);
  useEffect(() => {
    const remember = () => { if (window.location.pathname === '/account/admin' && restored.current) adminPlace.setScroll(window.scrollY); };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, []);
  const openFile = upload => run(async () => { const result = await service.adminDealerAction({ action: 'file', path: upload.storage_path }); window.open(result.url, '_blank', 'noopener,noreferrer'); });
  const cleanPhoto = (dealer, upload) => run(async () => {
    const original = await (await fetch((await service.adminDealerAction({ action: 'file', path: upload.storage_path })).url)).blob();
    await service.adminDealerCutout(upload.id, await shrinkToJpeg(original));
    setUploads(await service.adminDealerUploads(dealer.user_id) || []);
  });
  const openCleaned = upload => run(async () => { const result = await service.adminDealerAction({ action: 'cleaned_file', upload_id: upload.id }); window.open(result.url, '_blank', 'noopener,noreferrer'); });
  const mark = (dealer, ids, status) => run(async () => { await service.adminMarkDealerUploads(ids, status); setUploads(await service.adminDealerUploads(dealer.user_id) || []); await load(); });
  const save = e => { e.preventDefault(); run(async () => { await service.adminUpdateDealer(edit.user_id, { ...edit, phone: edit.contact_phone, fee_bps: Math.round(Number(edit.fee_percent) * 100) }); setEdit(null); await load(); }); };

  if (!dealers) return <p role="status">{error || 'Loading…'}</p>;
  return <div className="admin-founding admin-dealers">
    <h2>Managed by Credabilia</h2>
    <HandledRequests service={service} onApprove={async entry => { const name = entry.business_name || entry.name; const result = await service.adminDealerAction({ action: 'create', business_name: name, email: entry.email, phone: entry.phone || '' }); setLink({ name, url: result.upload_url, existing: result.existing_account, phone: entry.phone, approved: true }); await load(); }}/>
    {error && <p role="alert" className="error">{error}</p>}
    {failed.length > 0 && <p role="alert" className="error">Could not load: {failed.join(', ')}. <button type="button" className="text-button" onClick={() => { load(); loadRequests(); loadSales(); }}>Try again</button></p>}
    <div className="dealer-top-actions">
      <a className="primary dealer-intro" href={smsLink('', INTRO_TEXT)}>Text an introduction</a>
      <button type="button" className="text-button dealer-add-toggle" aria-expanded={adding} onClick={() => setAdding(value => !value)}>{adding ? 'Close' : 'Add a seller'}</button>
    </div>
    {requests.length > 0 && <section className="dealer-requests" aria-label="Buyers waiting on a dealer">
      <h3>Buyers waiting for an answer ({requests.length})</h3>
      <p className="field-note">The dealer was emailed Yes and No links. If you reach them by phone, answer here for them.</p>
      <ul>{requests.map(entry => <li key={entry.request_id}>
        <div><strong>{entry.title}</strong> · {usd(entry.price_cents)}<br/><span className="field-note">{entry.business_name}{entry.contact_phone ? <> · <a href={`tel:${String(entry.contact_phone).replace(/[^+\d]/g, '')}`}>{entry.contact_phone}</a></> : ''} · asked {when(entry.created_at)} · buyer {entry.buyer_name} · ends {when(entry.expires_at)}</span></div>
        <div className="dealer-actions"><button type="button" className="primary" disabled={busy} onClick={() => answerRequest(entry, true)}>Still available</button> <button type="button" className="text-button" disabled={busy} onClick={() => answerRequest(entry, false)}>Sold</button></div>
      </li>)}</ul>
    </section>}
    <DealerMessages service={service}/>
    {sales.some(sale => !sale.shipped_at) && <p className="dealer-requests dealer-sales-note" role="status"><strong>{sales.filter(sale => !sale.shipped_at).length} dealer order{sales.filter(sale => !sale.shipped_at).length === 1 ? '' : 's'} waiting for a label.</strong> The Buy label button is on that dealer's card below.</p>}
    {adding && <><p className="field-note">Add a seller, then send them their personal upload link yourself (email or text). Nothing is sent automatically. A link can only add files to that dealer's account.</p>
    <form className="dealer-new" onSubmit={create}>
      <label>Business name<input required minLength={2} maxLength={120} value={form.business_name} onChange={e => setForm({ ...form, business_name: e.target.value })}/></label>
      <label>Email (their sign-in)<input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}/></label>
      <label>Phone<input type="tel" maxLength={40} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })}/></label>
      <button type="submit" className="primary" disabled={busy}>Add seller</button>
    </form></>}
    {link && <div className="dealer-link-box" role="status">
      <strong>{link.name}: {link.kind === 'payout' ? 'payout setup link' : link.kind === 'price' ? 'price link' : link.kind === 'label' ? 'label page link' : 'upload link'}</strong>
      <code>{link.url}</code>
      <span className="field-note">{link.approved ? 'Approved. Their photos are now in this account\'s Files, and they were told we are writing the listings. When the drafts are ready, make their price link and email it. This upload link is for adding more later; nothing needs sending now. ' : ''}{link.existing && !link.approved ? 'That email already had an account, so it was turned into a dealer account. ' : ''}{link.kind === 'payout' ? `It signs the dealer in and opens the Stripe setup. It stops after ${link.hours} hours, or as soon as they finish setup. ` : ''}{link.kind === 'label' ? 'It opens a page with the label to print or save. It stops after 30 days. Copy it to send by text; the dealer was also emailed. ' : ''}{link.kind === 'price' ? `It opens a page where they set a price for each draft item (the item goes live when they do). It stops after ${link.days} days. ` : ''}{link.kind === 'label' ? '' : 'This link is shown only now. If you lose it, make a new one (that cancels the old one).'}</span>
      <p className="dealer-text-preview"><span className="field-note">Ready to send:</span> {linkMessage(link)}</p>
      <div><a className="primary dealer-intro" href={smsLink(link.phone, linkMessage(link))}>{link.phone ? `Text it to ${link.name}` : 'Open in Messages'}</a> <button type="button" className="text-button" onClick={() => copy(linkMessage(link))}>{copied ? 'Copied' : 'Copy text message'}</button> <button type="button" className="text-button" onClick={() => copy(link.url)}>Copy link only</button> {(link.kind === 'payout' || link.kind === 'price') && link.dealerId && <button type="button" className="text-button" disabled={busy || emailedLink} onClick={() => run(async () => { await service.adminDealerAction({ action: link.kind === 'price' ? 'email_price_link' : 'email_payout_link', dealer_id: link.dealerId, url: link.url }); setEmailedLink(true); })}>{emailedLink ? `Emailed to ${link.email || 'the dealer'}` : `Email it to ${link.email || 'the dealer'}`}</button>} <button type="button" className="text-button" onClick={() => setLink(null)}>Hide</button></div>
    </div>}
    {dealers.length === 0 ? <p className="field-note">Nobody yet.</p> : <div className="table-scroll"><table><thead><tr><th>Dealer</th><th>Contact</th><th>Fee</th><th>New files</th><th>Live items</th><th>Last upload</th><th></th></tr></thead><tbody>
      {dealers.map(d => <React.Fragment key={d.user_id}>
        <tr>
          <td>{d.slug ? <a href={`/${d.slug}`} target="_blank" rel="noopener noreferrer">{d.business_name}</a> : d.business_name}{!d.active && <> <em>(off)</em></>}{!d.agreement_accepted_at && <div className="field-note">Agreement not yet accepted</div>}</td>
          <td data-label="Contact">{d.contact_email ? <a href={`mailto:${d.contact_email}`}>{d.contact_email}</a> : null}{d.contact_phone ? <><br/><a href={`tel:${String(d.contact_phone).replace(/[^+\d]/g, '')}`}>{d.contact_phone}</a></> : null}</td>
          <td data-label="Fee">{money(d.fee_bps)}</td><td data-label="New files">{d.new_uploads}</td><td data-label="Live items">{d.live_listings}</td><td data-label="Last upload">{when(d.last_upload_at)}</td>
          <td>{sales.filter(sale => sale.dealer_id === d.user_id).map(sale => <div key={sale.purchase_id} className="dealer-requests dealer-sales dealer-order">
            <div><strong>{sale.shipped_at ? 'Sold, label bought' : 'Sold: buy the label'}</strong><br/><span>{sale.title} · {usd(sale.price_cents)}</span><br/><span className="field-note">sold {when(sale.created_at)}{sale.service ? ` · ${sale.service}` : ''}{sale.shipped_at ? ` · label bought ${when(sale.shipped_at)}${sale.tracking_number ? ' · ' + sale.tracking_number : ''}` : ''}{sale.refund_open ? ' · REFUND OPEN, wait' : ''}{!sale.has_ship_from && !sale.shipped_at ? ' · No ship-from address yet. The dealer adds it from their Yes link, or add it with the Add ship-from button.' : ''}</span></div>
            <div className="dealer-actions">
              {sale.shipped_at ? confirmText === sale.purchase_id
                  ? <><p className="field-note">Text the label link to {sale.contact_phone}?</p>
                    <button type="button" className="primary" disabled={busy} onClick={() => { setConfirmText(null); textLabel(sale); }}>Yes, send the text</button> <button type="button" className="text-button" disabled={busy} onClick={() => setConfirmText(null)}>Cancel</button></>
                  : <>{sale.contact_phone ? <button type="button" className="primary" disabled={busy} onClick={() => setConfirmText(sale.purchase_id)}>Text label to dealer</button> : <span className="field-note">No phone number. Add one with Edit to text it.</span>} <button type="button" className="text-button" disabled={busy} onClick={() => copyLabelLink(sale)}>Copy label link</button> <button type="button" className="text-button" disabled={busy} onClick={() => emailLabel(sale, d.contact_email)}>Email again</button></>
                : confirmSale === sale.purchase_id
                  ? <><p className="field-note">This buys the real shipping label and emails it to {d.contact_email}. Their email is already saved, nothing to type.</p>
                    <button type="button" className="primary" disabled={busy} onClick={() => buyLabel(sale)}>Yes, buy it and email</button> <button type="button" className="text-button" disabled={busy} onClick={() => setConfirmSale(null)}>Cancel</button></>
                  : <button type="button" className="primary" disabled={busy || !sale.has_ship_from || sale.refund_open} onClick={() => setConfirmSale(sale.purchase_id)}>Buy label and email</button>}
            </div>
            {labelNote?.id === sale.purchase_id && <p role="status" className={labelNote.error ? 'field-note error' : 'field-note'}><strong>{labelNote.text}</strong></p>}
            {labelNote?.id === sale.purchase_id && labelNote.url && <code className="dealer-order-link">{labelNote.url}</code>}
          </div>)}<div className="founding-actions">
            <button type="button" className="text-button" disabled={busy || !d.active} onClick={() => newLink(d)}>{d.has_active_link ? 'New upload link' : 'Upload link'}</button>
            {d.payouts_submitted ? <span className="field-note">Payouts set up</span> : <button type="button" className="text-button" disabled={busy || !d.active} onClick={() => payoutLink(d)}>{d.has_payout_link ? 'New get-paid link' : 'Get-paid link'}</button>}
            {d.draft_listings > 0 && <button type="button" className="text-button" disabled={busy || !d.active} onClick={() => priceLink(d)}>{d.has_price_link ? `New price link (${d.draft_listings})` : `Price link (${d.draft_listings})`}</button>}
            <button type="button" className="text-button" disabled={busy} onClick={() => setAddressFor(addressFor === d.user_id ? null : d.user_id)}>{d.ship_from ? 'Ship-from' : 'Add ship-from'}</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => showUploads(d)}>{open === d.user_id ? 'Hide files' : 'Files'}</button>
            <button type="button" className="text-button" disabled={busy || !d.active} onClick={() => setAddFilesFor(addFilesFor === d.user_id ? null : d.user_id)}>{addFilesFor === d.user_id ? 'Close add photos' : 'Add photos'}</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => setEdit({ ...d, fee_percent: d.fee_bps / 100, agreement_accepted: !!d.agreement_accepted_at })}>Edit</button>
          </div></td>
        </tr>
        {addFilesFor === d.user_id && <tr><td colSpan={7}><OperatorAddFiles dealer={d} service={service} onDone={async () => { await load(); if (open === d.user_id) setUploads(await service.adminDealerUploads(d.user_id) || []); }}/></td></tr>}
        {addressFor === d.user_id && <tr><td colSpan={7}><ShipFromForm initial={d.ship_from} phone={d.contact_phone} title={`${d.business_name}: where they ship from`} saveLabel="Save address" onSave={async address => { await service.adminSetDealerShipFrom(d.user_id, address); setAddressFor(null); await load(); }}/></td></tr>}
        {open === d.user_id && <tr><td colSpan={7}>{uploads.length > 0 && <DealerItems dealer={d} service={service} onDrafted={async () => { await load(); setUploads(await service.adminDealerUploads(d.user_id) || []); }}/>}{uploads.length === 0 ? <p className="field-note">Nothing uploaded yet.</p> : <>
          <ul className="dealer-list dealer-files">{uploads.map(u => <li key={u.id}>
            <button type="button" className="text-button" onClick={() => openFile(u)}>{u.file_name}</button><span>{size(u.size_bytes)} · {when(u.created_at)} · {u.status}{u.cleaned_path ? ' · background removed' : ''}</span>
            {u.mime_type.startsWith('image/') && (u.cleaned_path ? <button type="button" className="text-button" onClick={() => openCleaned(u)}>View cleaned</button> : <button type="button" className="text-button" disabled={busy} onClick={() => cleanPhoto(d, u)}>{busy ? 'Working…' : 'Remove background'}</button>)}
            {u.status === 'new' ? <button type="button" className="text-button" onClick={() => mark(d, [u.id], 'imported')}>Mark done</button> : <button type="button" className="text-button" onClick={() => mark(d, [u.id], 'new')}>Mark new</button>}
          </li>)}</ul>
          {uploads.some(u => u.status === 'new') && <button type="button" className="text-button" onClick={() => mark(d, uploads.filter(u => u.status === 'new').map(u => u.id), 'imported')}>Mark all done</button>}</>}</td></tr>}
      </React.Fragment>)}
    </tbody></table></div>}
    {edit && <form className="dealer-edit" onSubmit={save}>
      <strong style={{ gridColumn: '1 / -1' }}>Edit {edit.business_name}</strong>
      <label>Business name<input required minLength={2} maxLength={120} value={edit.business_name} onChange={e => setEdit({ ...edit, business_name: e.target.value })}/></label>
      <label>Phone<input type="tel" maxLength={40} value={edit.contact_phone || ''} onChange={e => setEdit({ ...edit, contact_phone: e.target.value })}/></label>
      <label>Our fee (%)<input type="number" min="0" max="50" step="0.5" value={edit.fee_percent} onChange={e => setEdit({ ...edit, fee_percent: e.target.value })}/></label>
      <label>Notes<textarea maxLength={2000} value={edit.notes || ''} onChange={e => setEdit({ ...edit, notes: e.target.value })}/></label>
      <label><input type="checkbox" checked={edit.agreement_accepted} onChange={e => setEdit({ ...edit, agreement_accepted: e.target.checked })}/> Agreement accepted</label>
      <label><input type="checkbox" checked={edit.active} onChange={e => setEdit({ ...edit, active: e.target.checked })}/> Active (turning this off cancels their link and returns them to the normal fee)</label>
      <div className="founding-actions"><button type="submit" className="primary" disabled={busy}>Save</button><button type="button" className="text-button" onClick={() => setEdit(null)}>Cancel</button></div>
    </form>}
  </div>;
}
