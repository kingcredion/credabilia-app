import React, { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, Check, UserPlus, X } from 'lucide-react';
import './follow.css';
import { readyForPush } from './follow.js';

// Follow on a member's profile. Following puts a quiet item in your bell when they list something new; the bell next to the button also sends it to
// your phone (or this browser) as a push. The first follow explains both, with King Credion ringing his bell.
const INTRO_SEEN = 'credabilia-follow-intro-seen';
const introSeen = () => { try { return localStorage.getItem(INTRO_SEEN) === '1'; } catch { return true; } };
const rememberIntro = () => { try { localStorage.setItem(INTRO_SEEN, '1'); } catch { /* shows again next time */ } };

export function FollowButton({ service, store, session, info, onInfo, onJoin }) {
  const [busy, setBusy] = useState(false), [note, setNote] = useState(''), [intro, setIntro] = useState(false), [ringing, setRinging] = useState(false);
  if (!session) return <button type="button" className="primary compact follow-button" onClick={onJoin}><UserPlus size={15}/>Follow</button>;
  const following = !!info?.is_following, push = !!info?.push;

  async function toggleFollow() {
    if (busy) return;
    setBusy(true); setNote('');
    try {
      const next = following ? await service.unfollowMember(store.id) : await service.followMember(store.id);
      onInfo(next);
      if (!following && !introSeen()) setIntro(true);
    } catch (err) { setNote(err.message); } finally { setBusy(false); }
  }
  async function setBell(on) {
    if (busy) return;
    setBusy(true); setNote('');
    try {
      onInfo(await service.setFollowPush(store.id, on));
      if (on) { setRinging(true); setTimeout(() => setRinging(false), 900); setNote(await readyForPush(service)); }
    } catch (err) { setNote(err.message); } finally { setBusy(false); }
  }
  function closeIntro() { rememberIntro(); setIntro(false); }

  return <>
    <span className="follow-controls">
      <button type="button" className={following ? 'compact follow-button is-following' : 'primary compact follow-button'} onClick={toggleFollow} disabled={busy} aria-pressed={following}>
        {following ? <><Check size={15}/><span className="follow-label">Following</span><span className="unfollow-label" aria-hidden="true">Unfollow</span></> : <><UserPlus size={15}/>Follow</>}
      </button>
      {following && <button type="button" className={`icon-button follow-bell${push ? ' is-on' : ''}${ringing ? ' is-ringing' : ''}`} onClick={() => setBell(!push)} disabled={busy} aria-pressed={push}
        aria-label={push ? `Stop notifications when ${store.display_name} lists an item` : `Notify me when ${store.display_name} lists an item`} title={push ? 'Notifications on' : 'Get notified about new items'}>
        {push ? <BellRing size={18}/> : <Bell size={18}/>}
      </button>}
    </span>
    {note && <p role="status" className="field-note follow-note">{note}</p>}
    {intro && <FollowIntro name={store.display_name} push={push} onRing={async () => { closeIntro(); await setBell(true); }} onClose={closeIntro}/>}
  </>;
}

function FollowIntro({ name, push, onRing, onClose }) {
  const dialog = useRef(null);
  useEffect(() => { const el = dialog.current; el.showModal?.(); return () => { if (el.open) el.close(); }; }, []);
  return <dialog ref={dialog} className="follow-intro" onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === dialog.current) onClose(); }} aria-labelledby="follow-intro-title">
    <header className="dialog-header"><h2 id="follow-intro-title">You're following {name}</h2><button className="icon-button" aria-label="Close" onClick={onClose}><X size={20}/></button></header>
    <img className="follow-intro-art" src="/brand/king-credion-new-item-bell-v1-480.webp" srcSet="/brand/king-credion-new-item-bell-v1-240.webp 240w, /brand/king-credion-new-item-bell-v1-480.webp 480w" sizes="200px" width="200" height="200" alt="King Credion ringing a gold bell"/>
    <p>When {name} lists something new, it shows up in your bell.</p>
    <p className="follow-intro-strong">Ring the bell to never miss a drop. We'll send new items straight to your phone.</p>
    <div className="follow-intro-actions">
      {!push && <button type="button" className="primary" onClick={onRing}><BellRing size={17}/>Ring the bell</button>}
      <button type="button" className="text-button" onClick={onClose}>{push ? 'Done' : 'Not now'}</button>
    </div>
  </dialog>;
}
