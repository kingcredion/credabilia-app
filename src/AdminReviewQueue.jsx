import React, { useEffect, useState } from 'react';
import { applicableChecks, passedChecks, reviewDate, reviewPayload } from './listingReview.js';
import { resolveIssuer } from './certificates.js';

const FILTERS = [['none', 'To review'], ['changes', 'Waiting on seller'], ['reviewed', 'Reviewed']];
const PHOTO_GROUPS = [['item', 'Item photos'], ['certificate', 'Certificate photos'], ['signature', 'Signature close-up']];
const SIGNATURE_WORDS = { consistent: 'consistent', concerns: 'concerns', inconclusive: 'inconclusive' };
const money = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0 });

// One listing, with everything an admin needs to judge it on one card: every photo, the certificate details, King Credion's signature opinion and the description.
function ReviewCard({ item, service, onDone }) {
  const [ticked, setTicked] = useState({}), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [error, setError] = useState('');
  const facts = { hasCertificate: !!item.certificate_issuer, hasSignature: (item.media || []).some(m => m.kind === 'signature') };
  const checks = applicableChecks(facts);
  const allTicked = checks.every(check => ticked[check.key]);
  const issuer = resolveIssuer(item.certificate_issuer);
  const lookup = issuer && !issuer.noLookup ? issuer.lookup : null;
  async function run(name, action) {
    setBusy(name); setError('');
    try { await action(); await onDone(); } catch (err) { setError(err.message); } finally { setBusy(''); }
  }
  return <article className="evidence-box review-card">
    <header><strong>{item.title}</strong><span className="field-note">{item.own_item ? 'Credabilia’s own item' : 'By ' + item.seller_name} · {item.category} · {money(item.price_cents)}</span></header>
    {PHOTO_GROUPS.map(([kind, heading]) => {
      const photos = (item.media || []).filter(m => m.kind === kind);
      return <div key={kind} className="review-photos"><h4>{heading} ({photos.length})</h4>
        {photos.length ? <div>{photos.map((m, i) => m.url
          ? <a key={m.path} href={m.url} target="_blank" rel="noopener noreferrer"><img src={m.url} alt={`${heading} ${i + 1} for ${item.title}`}/></a>
          : <span key={m.path} className="field-note">Photo unavailable</span>)}</div> : <p className="field-note">None provided.</p>}
      </div>;
    })}
    <h4>Description</h4><p className="review-text">{item.description}</p>
    {item.evidence && <><h4>Seller’s evidence notes</h4><p className="review-text">{item.evidence}</p></>}
    {item.attributes?.subject && <p className="field-note">Signed by (seller): {item.attributes.subject}</p>}
    <h4>Certificate</h4>
    {item.certificate_issuer ? <>
      <p className="review-text">{issuer?.name || item.certificate_issuer}{item.certificate_number ? ' · No. ' + item.certificate_number : ' · no number'}{item.certificate_company ? ' · ' + item.certificate_company : ''}</p>
      {lookup && <p className="field-note"><a href={lookup} target="_blank" rel="noopener noreferrer">Open the issuer’s lookup ↗</a></p>}
      {item.certificate_number && !issuer?.noLookup && (item.certificate_checked_at
        ? <p className="field-note">Confirmed with the issuer on {reviewDate(item.certificate_checked_at)}.</p>
        : <button type="button" className="text-button" disabled={!!busy} onClick={() => run('cert', () => service.adminSetCertificateChecked(item.id, true))}>{busy === 'cert' ? 'Saving…' : 'I confirmed this number with the issuer (raises the evidence score)'}</button>)}
    </> : <p className="field-note">No certificate details.</p>}
    {item.signature_ai_label && <p className="field-note">King Credion’s signature opinion: {SIGNATURE_WORDS[item.signature_ai_label] || item.signature_ai_label}. {item.signature_ai_note}</p>}
    {item.review === 'reviewed' ? <>
      <p className="saved-note">Reviewed on {reviewDate(item.decided_at)}.</p>
      <button type="button" className="text-button danger-button" disabled={!!busy} onClick={() => run('clear', () => service.adminClearListingReview(item.id))}>{busy === 'clear' ? 'Removing…' : 'Remove this review'}</button>
    </> : <>
      {item.review === 'changes' && <p className="field-note">You asked on {reviewDate(item.decided_at)}: {item.review_note}</p>}
      <fieldset className="review-checks"><legend>Checklist</legend>
        {checks.map(check => <label key={check.key}><input type="checkbox" checked={!!ticked[check.key]} onChange={event => setTicked(t => ({ ...t, [check.key]: event.target.checked }))}/><span>{check.label}</span></label>)}
      </fieldset>
      <button type="button" className="primary compact" disabled={!allTicked || !!busy} onClick={() => run('review', () => service.adminMarkListingReviewed(item.id, reviewPayload(facts, ticked), item.updated_at))}>{busy === 'review' ? 'Saving…' : 'Mark reviewed'}</button>
      <label className="review-ask">Something wrong? Tell the seller what to change<textarea value={note} onChange={event => setNote(event.target.value)} maxLength={500} rows={2}/></label>
      <button type="button" className="text-button" disabled={note.trim().length < 5 || !!busy} onClick={() => run('ask', () => service.adminRequestListingChanges(item.id, note.trim(), item.updated_at))}>{busy === 'ask' ? 'Sending…' : 'Ask for changes'}</button>
    </>}
    {error && <p role="alert" className="error">{error}</p>}
  </article>;
}

// The admin's item reviews. Optional work: nothing waits for it. Other members' items are listed first, the most expensive at the top.
export function AdminReviewQueue({ service }) {
  const [list, setList] = useState(undefined), [error, setError] = useState(''), [filter, setFilter] = useState('none'), [openId, setOpenId] = useState(null);
  const load = () => service.adminListingReviewQueue().then(value => { setList(value); setError(''); }).catch(err => setError(err.message));
  useEffect(() => { load(); }, []);
  if (error && list === undefined) return <p role="alert" className="error">{error}</p>;
  if (list === undefined) return <p role="status">Loading items…</p>;
  const shown = list.filter(item => item.review === filter);
  return <div className="form-stack">
    <p className="field-note">Reviews are extra trust. Listing, buying and payouts do not wait for them. Other sellers’ items come first, highest price at the top.</p>
    <div className="categories" role="group" aria-label="Review status">{FILTERS.map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} className={filter === key ? 'active' : ''} onClick={() => { setFilter(key); setOpenId(null); }}>{label} ({list.filter(item => item.review === key).length})</button>)}</div>
    {!shown.length && <p className="field-note">Nothing here.</p>}
    {shown.map(item => openId === item.id
      ? <ReviewCard key={item.id + item.updated_at} item={item} service={service} onDone={load}/>
      : <button key={item.id} type="button" className="evidence-box review-row" onClick={() => setOpenId(item.id)}>
          <strong>{item.title}</strong>
          <span className="field-note">{item.own_item ? 'Credabilia’s own item' : 'By ' + item.seller_name} · {money(item.price_cents)}{item.certificate_issuer ? ' · has certificate details' : ''}</span>
        </button>)}
  </div>;
}
