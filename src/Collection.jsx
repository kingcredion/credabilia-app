import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Eye, EyeOff, Pencil, Plus, ShieldCheck, Tag, Trash2, UserRound } from 'lucide-react';
import { Avatar } from './Avatar.jsx';
import { RatingStars } from './ItemArt.jsx';
import { DealerBadge } from './Dealer.jsx';
import { bioProblem } from './profileRules.js';
import './collection.css';

// Looking each other up: members whose name or link matches what was typed in the search box. Only public details are shown.
export function CollectorResults({ service, query }) {
  const [results, setResults] = useState([]);
  useEffect(() => {
    const text = String(query || '').trim();
    if (text.length < 2 || !service.searchCollectors) { setResults([]); return undefined; }
    let alive = true;
    const timer = setTimeout(() => { service.searchCollectors(text).then(list => { if (alive) setResults(list || []); }).catch(() => { if (alive) setResults([]); }); }, 250);
    return () => { alive = false; clearTimeout(timer); };
  }, [query, service]);
  if (!results.length) return null;
  return <section className="collector-results" aria-label="Collectors">
    <p className="eyebrow"><span className="small-line"/>COLLECTORS</p>
    <ul>{results.map(person => <li key={person.id}>
      <a href={`/${person.slug}`} className="collector-result">
        <Avatar name={person.display_name} url={person.avatar_url} size={44}/>
        <span className="collector-result-text"><strong>{person.display_name}</strong>
          <span>{person.rating_count > 0 ? <RatingStars value={person.rating_avg} count={person.rating_count} size={13}/> : <span className="field-note">New collector</span>}</span></span>
        {person.trusted_dealer && <DealerBadge/>}
      </a>
    </li>)}</ul>
  </section>;
}

// A picture from the phone or computer, resized to a JPEG that fits the 1.5 MB limit.
export async function resizePhoto(file, max = 1200) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 1500000) return blob;
  }
  throw new Error('That photo is too large. Try a smaller one.');
}

function CollectionCard({ item, children }) {
  return <div className="collection-card" role="listitem">
    <div className="collection-card-photo">{item.photo_url ? <img src={item.photo_url} alt={item.title} loading="lazy"/> : <UserRound size={32}/>}</div>
    <div className="collection-card-body">
      <h3>{item.title}</h3>
      <p className="collection-card-tag">{item.bought_here ? <><ShieldCheck size={13}/> Bought on Credabilia</> : 'Added by owner'}</p>
      {item.note && <p className="collection-card-note">{item.note}</p>}
      {children}
    </div>
  </div>;
}

// What a visitor sees: only what the owner has chosen to show.
function PublicShelf({ items, name }) {
  return <section className="collection-shelf" aria-label="Collection">
    <div className="section-heading"><div><p className="eyebrow">WHAT THEY OWN</p><h2>{name ? `${name}'s collection` : 'Collection'}</h2></div><span className="item-count">{items.length} {items.length === 1 ? 'item' : 'items'}</span></div>
    <div className="collection-carousel" role="list">{items.map(item => <CollectionCard key={item.id} item={item}/>)}</div>
  </section>;
}

// The owner's own shelf: everything they keep, what is shown on their profile, and how to add more. Everything starts private.
function OwnShelf({ service }) {
  const [items, setItems] = useState(null), [purchases, setPurchases] = useState([]), [adding, setAdding] = useState(false), [editing, setEditing] = useState(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = () => service.myCollection().then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  // The checker answers a few seconds after an item is added or changed; look again then.
  useEffect(() => {
    if (!items?.some(item => item.check_status === 'pending')) return undefined;
    const timer = setTimeout(load, 6000); return () => clearTimeout(timer);
  }, [items]);
  useEffect(() => { if (adding) service.myPurchases().then(setPurchases).catch(() => setPurchases([])); }, [adding]);
  if (items === null) return null;
  const onShelf = new Set(items.filter(item => item.purchase_id).map(item => item.purchase_id));
  const buyable = purchases.filter(purchase => purchase.purchase_id && !onShelf.has(purchase.purchase_id));
  const run = async action => { setBusy(true); setError(''); try { await action(); await load(); } catch (err) { setError(err.message || 'Something went wrong.'); } finally { setBusy(false); } };
  // "Sell this": opens the same form as relisting something you bought, filled in with this item's name, note and photo. A Credabilia purchase brings its full details.
  async function sell(item) {
    setError('');
    let from = null;
    if (item.purchase_id) { try { from = (await service.myPurchases()).find(purchase => purchase.purchase_id === item.purchase_id) || null; } catch { from = null; } }
    if (!from) from = { title: item.title, description: item.note || '', media: item.photo_url ? [{ url: item.photo_url, kind: 'item' }] : [] };
    window.dispatchEvent(new CustomEvent('credabilia:sell-from-collection', { detail: from }));
  }
  const shownCount = items.filter(item => item.show_on_profile && item.check_status === 'ok').length;
  return <section className="collection-shelf collection-own" aria-label="My collection">
    <div className="section-heading"><div><p className="eyebrow">MY COLLECTION</p><h2>What I own</h2></div>
      <button type="button" className="primary compact" onClick={() => { setAdding(value => !value); setEditing(null); }}><Plus size={15}/>{adding ? 'Close' : 'Add to my collection'}</button></div>
    <p className="field-note">Everything here is private until you tap <strong>Show on my profile</strong>. {shownCount > 0 ? `${shownCount} ${shownCount === 1 ? 'item is' : 'items are'} on your public profile.` : 'Nothing is on your public profile yet.'}</p>
    {error && <p role="alert" className="error">{error}</p>}
    {adding && <AddToCollection service={service} buyable={buyable} onAdded={() => { setAdding(false); load(); }}/>}
    {!items.length && !adding && <div className="empty-state"><Camera size={30}/><h3>Start your collection.</h3><p>Add what you own, whether you bought it here or not. It stays private until you choose to show it.</p></div>}
    {items.length > 0 && <div className="collection-carousel" role="list">{items.map(item => editing === item.id
      ? <EditItem key={item.id} item={item} busy={busy} onCancel={() => setEditing(null)} onSave={(title, note) => run(async () => { await service.updateCollectionItem(item.id, { title, note, show: item.show_on_profile }); setEditing(null); })}/>
      : <CollectionCard key={item.id} item={item}>
        {item.check_status === 'pending' && <p className="field-note">Checking this item…</p>}
        {item.check_status === 'removed' && <p role="alert" className="error">This item did not meet our community guidelines, so it is hidden. Edit it to try again.</p>}
        <div className="collection-card-actions">
          <button type="button" className={`text-button${item.show_on_profile ? ' is-on' : ''}`} disabled={busy || item.check_status === 'removed'} aria-pressed={item.show_on_profile}
            onClick={() => run(() => service.updateCollectionItem(item.id, { title: item.title, note: item.note, show: !item.show_on_profile }))}>
            {item.show_on_profile ? <><Eye size={15}/> Shown on my profile</> : <><EyeOff size={15}/> Show on my profile</>}</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => sell(item)}><Tag size={14}/> Sell this</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => setEditing(item.id)}><Pencil size={14}/> Edit</button>
          <button type="button" className="text-button" disabled={busy} onClick={() => { if (window.confirm('Remove this from your collection?')) run(() => service.removeCollectionItem(item.id)); }}><Trash2 size={14}/> Remove</button>
        </div>
      </CollectionCard>)}</div>}
  </section>;
}

function EditItem({ item, busy, onSave, onCancel }) {
  const [title, setTitle] = useState(item.title), [note, setNote] = useState(item.note || '');
  const problem = note.trim() ? bioProblem(note.trim())?.replace('bio', 'note') : null;
  return <form className="collection-card collection-edit" role="listitem" onSubmit={event => { event.preventDefault(); if (!problem && title.trim()) onSave(title.trim(), note.trim()); }}>
    <label>Name<input value={title} maxLength={100} onChange={event => setTitle(event.target.value)} required/></label>
    <label>Note (optional)<textarea value={note} maxLength={300} onChange={event => setNote(event.target.value)} placeholder="Where it came from, why it matters to you"/></label>
    {problem && <p role="alert" className="error">{problem}</p>}
    <div className="collection-card-actions"><button className="primary compact" disabled={busy || !!problem || !title.trim()}>Save</button><button type="button" className="text-button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

function AddToCollection({ service, buyable, onAdded }) {
  const [mode, setMode] = useState(buyable.length ? 'bought' : 'own');
  const [title, setTitle] = useState(''), [note, setNote] = useState(''), [file, setFile] = useState(null), [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [pickedPurchase, setPickedPurchase] = useState(null);
  const input = useRef(null);
  useEffect(() => { if (!buyable.length && mode === 'bought') setMode('own'); }, [buyable.length]);
  useEffect(() => { if (!file) { setPreview(null); return undefined; } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
  const problem = note.trim() ? bioProblem(note.trim())?.replace('bio', 'note') : null;
  async function submit(event) {
    event.preventDefault(); if (busy || problem) return;
    setBusy(true); setError('');
    try {
      let blob, finalTitle = title.trim(), purchaseId = null;
      if (mode === 'bought') {
        const purchase = buyable.find(entry => entry.purchase_id === pickedPurchase); if (!purchase) throw new Error('Choose one of your purchases.');
        const url = purchase.media?.[0]?.url; if (!url) throw new Error('That item has no photo to copy. Add it as something you own instead.');
        blob = await resizePhoto(await (await fetch(url)).blob());
        finalTitle = finalTitle || purchase.title; purchaseId = purchase.purchase_id;
      } else {
        if (!file) throw new Error('Choose a photo.');
        blob = await resizePhoto(file);
      }
      if (!finalTitle) throw new Error('Give the item a name.');
      await service.addCollectionItem({ title: finalTitle, note: note.trim(), blob, purchaseId });
      onAdded();
    } catch (err) { setError(err.message || 'That could not be added.'); } finally { setBusy(false); }
  }
  return <form className="collection-add form-stack" onSubmit={submit}>
    <div className="categories" role="group" aria-label="What to add">
      {buyable.length > 0 && <button type="button" className={mode === 'bought' ? 'active' : ''} aria-pressed={mode === 'bought'} onClick={() => setMode('bought')}>Bought on Credabilia</button>}
      <button type="button" className={mode === 'own' ? 'active' : ''} aria-pressed={mode === 'own'} onClick={() => setMode('own')}>Something I own</button>
    </div>
    {mode === 'bought' ? <div className="collection-picks" role="radiogroup" aria-label="Your purchases">{buyable.map(purchase => <button type="button" key={purchase.purchase_id} role="radio" aria-checked={pickedPurchase === purchase.purchase_id}
      className={`collection-pick${pickedPurchase === purchase.purchase_id ? ' picked' : ''}`} onClick={() => { setPickedPurchase(purchase.purchase_id); if (!title) setTitle(purchase.title || ''); }}>
      {purchase.media?.[0]?.url ? <img src={purchase.media[0].url} alt=""/> : <UserRound size={22}/>}<span>{purchase.title}</span>{pickedPurchase === purchase.purchase_id && <Check size={16}/>}</button>)}</div>
      : <div className="collection-photo-pick">
        <input ref={input} type="file" accept="image/*" hidden onChange={event => { setFile(event.target.files?.[0] || null); event.target.value = ''; }} aria-label="Choose a photo of the item"/>
        {preview ? <img src={preview} alt="Your photo"/> : <div className="collection-photo-empty"><Camera size={28}/></div>}
        <button type="button" className="text-button" onClick={() => input.current?.click()}><Camera size={16}/>{file ? 'Change photo' : 'Add a photo'}</button>
      </div>}
    <label>Name<input value={title} maxLength={100} onChange={event => setTitle(event.target.value)} placeholder="1989 Upper Deck Ken Griffey Jr. rookie" required/></label>
    <label>Note (optional)<textarea value={note} maxLength={300} onChange={event => setNote(event.target.value)} placeholder="Where it came from, why it matters to you"/></label>
    {mode === 'own' && <p className="field-note">Items you add yourself are labeled "Added by owner". Credabilia cannot verify them.</p>}
    {problem && <p role="alert" className="error">{problem}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy || !!problem}>{busy ? 'Adding…' : 'Add to my collection'}</button>
  </form>;
}

// On a profile page: your own shelf if it is your profile, otherwise the shown items (the shelf is left out when there are none).
export function CollectionShelf({ service, store, isOwn }) {
  if (isOwn && service.myCollection) return <OwnShelf service={service}/>;
  if (!store.collection?.length) return null;
  return <PublicShelf items={store.collection} name={store.display_name}/>;
}
