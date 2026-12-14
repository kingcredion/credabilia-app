import React, { useEffect, useState } from 'react';
import { Brand } from './Brand.jsx';
import './dealer.css';

// "Managed by Credabilia": the public page where a collector or shop asks us to list and sell their items for them.
// It only collects a request. Nothing changes on any account until an operator approves it in Admin > Dealers.
const STEPS = [
  ['Tell us what you have', 'Fill in the short form below. We will get back to you.'],
  ['Send us photos', 'You get a private link. Take pictures on your phone and upload them. No password.'],
  ['You set the price', 'We write the listings. You choose what each item sells for.'],
  ['We handle the buyers', 'We answer their questions and take their payment. We ask you, with one tap, if an item is still available.'],
  ['You ship, you get paid', 'We give you a prepaid label. You are paid after the buyer receives the item and accepts it.'],
];
const EMPTY = { name: '', phone: '', business_name: '', items: '', item_count: '' };

export function HandledPage({ service }) {
  const [form, setForm] = useState(EMPTY), [busy, setBusy] = useState(false), [sent, setSent] = useState(false), [error, setError] = useState('');
  useEffect(() => { document.title = 'Managed by Credabilia: we list and sell it for you'; }, []);
  // A request comes from an account, so nobody is asked for an email: signed out, the card offers to create one. Signed in, the name
  // and phone come from the account and the form is down to two questions. "Change" opens the contact fields again.
  const [account, setAccount] = useState(undefined), [editing, setEditing] = useState(false);
  useEffect(() => {
    let gone = false;
    (async () => {
      const session = await service.getSession();
      if (!session?.user) { if (!gone) setAccount(null); return; }
      const [profile, dealer] = await Promise.all([service.profile(session.user.id).catch(() => null), service.myDealerHome?.().catch(() => null)]);
      if (gone) return;
      // Automatic names (member-1a2b3c, Collector 1a2b) are not real names, so they are left for the person to type.
      const shown = profile?.display_name || '', name = /^(member|collector)[- ]?[0-9a-f]{4,}$/i.test(shown) ? '' : shown;
      const email = session.user.email || '';
      setAccount({ email, name, dealer: !!dealer });
      setEditing(!name);
      setForm(current => ({ ...current, name: current.name || name, phone: current.phone || profile?.phone_number || '' }));
    })().catch(() => { if (!gone) setAccount(null); });
    return () => { gone = true; };
  }, [service]);
  const set = key => event => setForm(current => ({ ...current, [key]: event.target.value }));
  async function submit(event) {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await service.requestHandled(form); setSent(true); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="sell-page handled-page">
    <header className="sell-top">
      <a className="brand" href="/" aria-label="Credabilia home"><Brand plain/></a>
      <a className="sell-cta sell-cta-small" href="#ask">Ask us</a>
    </header>
    <section className="handled-hero">
      <img src="/brand/king-presenter-v4-560.webp" width="560" height="560" alt="King Credion, the Credabilia mascot, presenting"/>
      <img className="handled-badge" src="/brand/badges/managed-by-credabilia-v1-640.webp" width="640" height="199" alt="Managed by Credabilia"/>
      <h1>You have the memorabilia. <em>We do the selling.</em></h1>
      <p className="sell-lead">For collectors and shops who do not want to write listings or answer messages. Your items stay with you until they sell.</p>
      <a className="sell-cta" href="#ask">Ask us to manage yours</a>
      <p className="sell-fine">Free to list · 15% only when it sells</p>
    </section>
    <section className="sell-section">
      <h2>How it works</h2>
      <ol className="handled-steps">{STEPS.map(([title, text], index) => <li key={title}><span className="sell-step-num">{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
    </section>
    <section className="handled-fee">
      <p className="handled-rate">15%</p>
      <h2>Only when it sells. Nothing before that.</h2>
      <p>Listing is free, and the buyer pays shipping.</p>
    </section>
    <section className="handled-ask" id="ask">
      <div className="handled-card">
        {account?.dealer
          ? <div role="status"><h2>You are already Managed by Credabilia.</h2><p><a href="/">Open your page</a> to see what needs you.</p></div>
          : sent
          ? <div role="status"><h2>Thank you. We have your request.</h2><p>We read every one and will contact you by email or phone.</p></div>
          : account === undefined
          ? <p role="status">Checking your account…</p>
          : account === null
          ? <div className="handled-join"><h2>First, your free account</h2><p>Create one or sign in. It takes a minute, and we bring you right back here.</p><a className="sell-cta" href="/?join=handled">Create account or sign in</a></div>
          : <form className="handled-form" onSubmit={submit}>
            <h2>Ask us to manage your items</h2>
            {!editing
              ? <p className="handled-as">Sending as <strong>{form.name}</strong><span>{account.email}{form.phone ? ` · ${form.phone}` : ''}</span><button type="button" className="dealer-switch-link" onClick={() => setEditing(true)}>Change</button></p>
              : <>
                <p className="handled-as">Signed in as <span>{account.email}</span></p>
                <label>Your name<input required minLength={2} maxLength={100} autoComplete="name" value={form.name} onChange={set('name')}/></label>
                <label>Phone (optional)<input type="tel" maxLength={40} autoComplete="tel" value={form.phone} onChange={set('phone')}/></label>
                <label>Shop or business name (optional)<input maxLength={120} autoComplete="organization" value={form.business_name} onChange={set('business_name')}/></label>
              </>}
            <label>What do you want to sell?<textarea required minLength={3} maxLength={1000} rows={4} value={form.items} onChange={set('items')} placeholder="For example: signed baseballs and jerseys, most with certificates"/></label>
            <label>About how many items?<select required value={form.item_count} onChange={set('item_count')}><option value="">Choose one</option><option>1-10</option><option>11-50</option><option>51-200</option><option>More than 200</option></select></label>
            <p className="handled-note">Once approved, this covers everything you sell, including items already listed: the 15% fee applies and we answer your buyers. It starts only when you have no open orders.</p>
            {error && <p role="alert" className="error">{error}</p>}
            <button className="sell-cta" disabled={busy}>{busy ? 'Sending…' : 'Send my request'}</button>
            <p className="handled-small">We use these details only to contact you about your request. <a href="/privacy">Privacy Policy</a></p>
          </form>}
      </div>
    </section>
    <footer className="sell-footer"><span>Rather sell it yourself? <a href="/sell">List it on Credabilia</a></span><span className="sell-footer-links"><a href="/dealer/agreement">The agreement</a><a href="/terms">Terms</a></span></footer>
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

// Admin > Dealers: the requests waiting for a yes or no.
export function HandledRequests({ service, onApprove }) {
  const [list, setList] = useState([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [broken, setBroken] = useState(false);
  const load = () => service.adminHandledRequests().then(rows => { setList(rows || []); setBroken(false); }).catch(() => setBroken(true));
  useEffect(() => { load(); }, []);
  async function run(action) { setBusy(true); setError(''); try { await action(); await load(); } catch (err) { setError(err.message); } finally { setBusy(false); } }
  if (broken) return <p role="alert" className="error">Could not load requests to manage. <button type="button" className="text-button" onClick={load}>Try again</button></p>;
  if (!list.length) return null;
  return <section className="handled-requests" aria-label="Requests to be handled by Credabilia">
    <h3>Requests to be handled by Credabilia ({list.length})</h3>
    {error && <p role="alert" className="error">{error}</p>}
    {list.map(entry => <div key={entry.id} className="dealer-todo-item">
      <strong>{entry.name}{entry.business_name ? ` · ${entry.business_name}` : ''}</strong>
      <span><a href={`mailto:${entry.email}`}>{entry.email}</a>{entry.phone ? <> · <a href={`tel:${entry.phone}`}>{entry.phone}</a></> : ''}</span>
      <span>{entry.item_count} items: {entry.items}</span>
      <div><button type="button" className="primary" disabled={busy} onClick={() => run(async () => { await onApprove(entry); await service.adminCloseHandledRequest(entry.id, 'approved'); })}>Approve and make their link</button> <button type="button" className="text-button" disabled={busy} onClick={() => run(() => service.adminCloseHandledRequest(entry.id, 'declined'))}>Decline</button></div>
    </div>)}
  </section>;
}
