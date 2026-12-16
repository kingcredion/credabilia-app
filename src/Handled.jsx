import React, { useEffect, useRef, useState } from 'react';
import { Brand } from './Brand.jsx';
import { HANDLED_STEPS, HANDLED_FEE, HANDLED_PAID } from './handledText.js';
import { clearWaiting, readWaiting } from './startPhotos.js';
import './dealer.css';

// "Managed by Credabilia": the public page where a collector or shop hands us the selling. There is no form: a signed-in seller uploads photos
// straight away, we review them, and the seller hears from us. Nothing changes on any account until an operator approves it in Admin > Dealers.
const ACCEPT = 'image/*,.heic,.heif,.pdf,.csv,.xls,.xlsx,.txt';
const PARALLEL = 3;

export function HandledPage({ service }) {
  useEffect(() => { document.title = 'Managed by Credabilia: we list and sell it for you'; }, []);
  // A request comes from an account, so nobody is asked for anything: signed out, the card offers to create one. Signed in, the uploader is right there.
  const [account, setAccount] = useState(undefined);
  useEffect(() => {
    let gone = false;
    (async () => {
      const session = await service.getSession();
      if (!session?.user) { if (!gone) setAccount(null); return; }
      const [dealer, request] = await Promise.all([service.myDealerHome?.().catch(() => null), service.myHandledRequest?.().catch(() => null)]);
      if (gone) return;
      setAccount({ email: session.user.email || '', dealer: !!dealer, request: request || null });
    })().catch(() => { if (!gone) setAccount(null); });
    return () => { gone = true; };
  }, [service]);
  return <div className="sell-page handled-page">
    <header className="sell-top">
      <a className="brand" href="/" aria-label="Credabilia home"><Brand plain/></a>
      <a className="sell-cta sell-cta-small" href="#upload">Upload</a>
    </header>
    <section className="handled-hero">
      <img src="/brand/king-presenter-v4-560.webp" width="560" height="560" alt="King Credion, the Credabilia mascot, presenting"/>
      <img className="handled-badge" src="/brand/badges/managed-by-credabilia-v1-640.webp" width="640" height="199" alt="Managed by Credabilia"/>
      <h1>You have the memorabilia. <em>We do the selling.</em></h1>
      <p className="sell-lead">Upload your photos. We write the listings and answer the buyers. Your items stay with you until they sell.</p>
      <a className="sell-cta" href="#upload">Upload your items</a>
      <p className="sell-fine">Free to list · 15% only when it sells</p>
    </section>
    <section className="sell-section">
      <h2>How it works</h2>
      <ol className="handled-steps">{HANDLED_STEPS.map(([title, text], index) => <li key={title}><span className="sell-step-num">{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
    </section>
    <section className="handled-fee">
      <p className="handled-rate">15%</p>
      <h2>{HANDLED_FEE[0]}</h2>
      <p>{HANDLED_FEE[1]}</p>
    </section>
    <section className="sell-section handled-fast">
      <h2>{HANDLED_PAID[0]}</h2>
      <p>{HANDLED_PAID[1]}</p>
      <p className="handled-fast-note">{HANDLED_PAID[2]}</p>
    </section>
    <section className="handled-ask" id="upload">
      <div className="handled-card">
        {account?.dealer
          ? <div role="status"><h2>You are already Managed by Credabilia.</h2><p><a href="/">Open your page</a> to add items or see what needs you.</p></div>
          : account === undefined
          ? <p role="status">Checking your account…</p>
          : account === null
          ? <div className="handled-join"><h2>First, your free account</h2><p>Create one or sign in. It takes a minute, and we bring you right back here.</p><a className="sell-cta" href="/?join=handled">Create account or sign in</a></div>
          : <HandledUploader service={service} account={account}/>}
      </div>
    </section>
    <footer className="sell-footer"><span>Rather sell it yourself? <a href="/sell">List it on Credabilia</a></span><span className="sell-footer-links"><a href="/dealer/agreement">The agreement</a><a href="/terms">Terms</a></span></footer>
  </div>;
}

// The uploader on the card. Each file goes up on its own and is recorded as it lands, so a dropped connection loses one photo, not the batch.
function HandledUploader({ service, account }) {
  const [picked, setPicked] = useState([]), [notes, setNotes] = useState(''), [phase, setPhase] = useState('ready'), [over, setOver] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 }), [problems, setProblems] = useState([]), [message, setMessage] = useState('');
  const [sent, setSent] = useState(account.request?.status === 'new' ? Number(account.request.files) || 0 : 0), [justSent, setJustSent] = useState(0);
  const [count, setCount] = useState(account.request?.item_count || '');
  const input = useRef(null);
  const waiting = account.request?.status === 'new';
  function addFiles(list) { const next = [...list].filter(file => file && file.size > 0); if (next.length) setPicked(current => [...current, ...next]); }
  // Photos picked on /sell/start, before there was an account: they tapped "Send to Credabilia" there (under the 15% note), so they go up without another tap.
  const card = useRef(null);
  useEffect(() => {
    let gone = false;
    readWaiting('managed').then(async waiting => {
      if (!waiting || gone) return;
      if (waiting.count) setCount(waiting.count);
      card.current?.scrollIntoView({ block: 'start' });
      if (await send(waiting.files, waiting.note, waiting.count)) await clearWaiting('managed');
    });
    return () => { gone = true; };
  }, []);
  async function send(chosen = picked, words = notes, howMany = count) {
    const files = [...chosen];
    if (words.trim()) files.push(new File([words.trim()], `notes-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.txt`, { type: 'text/plain' }));
    if (!files.length) return false;
    setPhase('uploading'); setMessage(''); setProblems([]); setProgress({ done: 0, total: files.length });
    let saved = 0; const failed = []; let next = 0;
    await Promise.all(Array.from({ length: Math.min(PARALLEL, files.length) }, async () => {
      while (next < files.length) {
        const file = files[next++];
        try { await service.handledUpload(file, String(howMany).trim()); saved++; } catch (err) { failed.push(`${file.name}: ${err.message}`); }
        setProgress(p => ({ ...p, done: p.done + 1 }));
      }
    }));
    if (saved) { setPicked([]); setNotes(''); } else { setPicked(chosen); setNotes(words); } // nothing went up: keep it all here for another try
    setProblems(failed);
    if (saved) { setSent(count => count + saved); setJustSent(saved); setPhase('done'); }
    else { setPhase('ready'); setMessage(failed[0] || 'None of the files could be sent. Photos, PDFs and spreadsheets under 25 MB work best.'); }
    return saved > 0;
  }
  if (phase === 'done') return <div role="status">
    <h2>Got it. Thank you.</h2>
    <p>We received {justSent} {justSent === 1 ? 'file' : 'files'}{sent > justSent ? ` (${sent} in all)` : ''}. We will go over them and let you know by email, and in the app, when your listings are ready for your prices.</p>
    {problems.length > 0 && <ul className="dealer-list" aria-label="Files that could not be sent">{problems.map(p => <li key={p} className="is-error">{p}</li>)}</ul>}
    <div className="dealer-actions"><button type="button" className="sell-cta" onClick={() => { setPhase('ready'); setMessage(''); }}>Add more</button></div>
  </div>;
  return <div className="handled-form" ref={card}>
    <h2>{waiting ? 'Add more items' : 'Upload your items'}</h2>
    <p className="handled-as">Signed in as <span>{account.email}</span></p>
    {waiting && <p className="handled-note" role="status">We have your {sent} {sent === 1 ? 'file' : 'files'} and are going over them. You can keep adding.</p>}
    <label className="handled-count">About how many items are you selling?
      <input inputMode="numeric" pattern="[0-9]*" maxLength={5} placeholder="For example 20" value={count} onChange={e => setCount(e.target.value.replace(/[^\d]/g, ''))} disabled={phase === 'uploading'}/>
    </label>
    <div className="handled-how">
      <strong>One simple rule for the photos</strong>
      <p>Photograph each item, then its certificate right after it, then the next item. We sort them into items on our side and you check the pairing when you set your prices.</p>
    </div>
    <div className={`dealer-drop${over ? ' is-over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
      <button type="button" className="sell-cta" onClick={() => input.current?.click()} disabled={phase === 'uploading'}>{picked.length ? 'Add more photos or files' : 'Choose photos or files'}</button>
      <input ref={input} type="file" multiple accept={ACCEPT} aria-label="Choose photos or files" onChange={e => { addFiles(e.target.files); e.target.value = ''; }}/>
      <span className="dealer-muted">Photos from your phone or computer, spreadsheets, PDFs. Up to 25 MB each.</span>
    </div>
    {picked.length > 0 && <ul className="dealer-list dealer-picked" aria-label="Files ready to send">
      {picked.map((file, i) => <li key={file.name + i}><span className="dealer-file-name"><span>{file.name}</span></span><button type="button" className="text-button" disabled={phase === 'uploading'} onClick={() => setPicked(list => list.filter((_, j) => j !== i))} aria-label={`Remove ${file.name}`}>Remove</button></li>)}
    </ul>}
    <label className="dealer-notes">Anything we should know? (optional)
      <textarea value={notes} maxLength={4000} onChange={e => setNotes(e.target.value)} placeholder="Prices you have in mind, what is signed, who signed it, where it came from…" disabled={phase === 'uploading'}/>
    </label>
    <p className="handled-note">Once approved, this covers everything you sell, including items already listed: the 15% fee applies and we answer your buyers. It starts only when you have no open orders.</p>
    {message && <p role="alert" className="error">{message}</p>}
    {phase === 'uploading' && <div role="status" aria-live="polite"><div className="dealer-progress"><span style={{ width: `${progress.total ? Math.round(progress.done / progress.total * 100) : 0}%` }}/></div><p className="dealer-muted">Sending {progress.done} of {progress.total}. Please keep this page open.</p></div>}
    <button type="button" className="sell-cta" disabled={phase === 'uploading' || (!picked.length && !notes.trim())} onClick={() => send()}>{phase === 'uploading' ? 'Sending…' : 'Send to Credabilia'}</button>
    <p className="handled-small">We use your photos only to list your items. <a href="/privacy">Privacy Policy</a></p>
  </div>;
}

// On the Sell tab, under "Create a listing": the other way to sell. Not shown to an account that is already managed.
export function ManagedButton({ service, session }) {
  const [managed, setManaged] = useState(false);
  useEffect(() => {
    if (!session || service.mode !== 'live') { setManaged(false); return; }
    service.myDealerHome().then(home => setManaged(!!home)).catch(() => setManaged(false));
  }, [session?.user?.id]);
  if (managed) return null;
  return <a className="managed-button" href="/sell-for-me">Let Credabilia manage them</a>;
}

// Admin > Dealers: the uploads waiting for a yes or no, with the photos to look at.
export function HandledRequests({ service, onApprove }) {
  const [list, setList] = useState([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(null), [files, setFiles] = useState([]);
  const load = () => service.adminHandledRequests().then(rows => { setList(rows || []); setBroken(false); }).catch(() => setBroken(true));
  useEffect(() => { load(); }, []);
  async function run(action) { setBusy(true); setError(''); try { await action(); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  const look = entry => run(async () => {
    if (open === entry.id) { setOpen(null); setFiles([]); return; }
    const result = await service.adminDealerAction({ action: 'intake_files', request_id: entry.id });
    setFiles(result.files || []); setOpen(entry.id);
  });
  if (broken) return <p role="alert" className="error">Could not load requests to manage. <button type="button" className="text-button" onClick={load}>Try again</button></p>;
  if (!list.length) return null;
  return <section className="handled-requests" aria-label="Requests to be handled by Credabilia">
    <h3>Waiting to be managed ({list.length})</h3>
    {error && <p role="alert" className="error">{error}</p>}
    {list.map(entry => { const count = (entry.files || []).length; return <div key={entry.id} className="dealer-todo-item">
      <strong>{entry.name}{entry.business_name ? ` · ${entry.business_name}` : ''}</strong>
      <span><a href={`mailto:${entry.email}`}>{entry.email}</a>{entry.phone ? <> · <a href={`tel:${entry.phone}`}>{entry.phone}</a></> : ''}</span>
      <span>{count ? `${count} ${count === 1 ? 'file' : 'files'} sent` : 'No files yet'}{entry.items ? ` · ${entry.item_count} items: ${entry.items}` : ''}</span>
      {count > 0 && <button type="button" className="text-button" disabled={busy} onClick={() => look(entry)}>{open === entry.id ? 'Hide the files' : 'Look at the files'}</button>}
      {open === entry.id && <ul className="handled-intake-files" aria-label={`Files from ${entry.name}`}>
        {files.map(file => <li key={file.id}>{file.url ? <a href={file.url} target="_blank" rel="noopener noreferrer">{file.type.startsWith('image/') ? <img src={file.url} alt={file.name} loading="lazy"/> : <span className="handled-intake-doc">{file.name}</span>}</a> : <span>{file.name}</span>}</li>)}
      </ul>}
      <div><button type="button" className="primary" disabled={busy} onClick={() => run(async () => { await onApprove(entry); await service.adminCloseHandledRequest(entry.id, 'approved'); })}>Approve: manage their items</button> <button type="button" className="text-button" disabled={busy} onClick={() => run(() => service.adminCloseHandledRequest(entry.id, 'declined'))}>Decline</button></div>
    </div>; })}
  </section>;
}
