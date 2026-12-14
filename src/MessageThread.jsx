import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, MessageCircle } from 'lucide-react';

function money(cents) { return typeof cents === 'number' ? '$' + (cents / 100).toFixed(2) : ''; }

function timeLabel(at, prior) {
  const date = new Date(at), previous = new Date(prior);
  if (!at || !Number.isFinite(+date)) return '';
  const clock = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === previous.toDateString()) return date - previous >= 10 * 60000 ? clock : '';
  const today = new Date();
  const day = date.toDateString() === today.toDateString() ? 'Today' : date.toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
  });
  return day + ' · ' + clock;
}

// A poll can contain a message before the send response arrives, or have started before it was sent.
// Both message histories are append-only. Keep each ID once, in chronological order.
function mergeMessages(current, incoming) {
  if (!current?.length) return incoming;
  const seen = new Set(current.map(message => message.id));
  const additions = incoming.filter(message => !seen.has(message.id));
  return additions.length ? [...current, ...additions].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)) : current;
}

export function MessageThread(props) {
  // The purchase details view can switch conversations without unmounting this component.
  return <Thread key={`${props.session?.user.id}:${props.conversationId}`} {...props}/>;
}

function Thread({ conversationId, service, session, counterpartyLabel, messageCount, autoOpen, onFocused, onRead, onSent, latestAt, pinnedListing, onOpenListing, forceOpen, pickupStation, locked, lockedCard, placeholder = 'Ask a question…' }) {
  const [open, setOpen] = useState(!!forceOpen);
  const [messages, setMessages] = useState(undefined);
  const [loadError, setLoadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [showJump, setShowJump] = useState(false);
  const logRef = useRef(null), followEnd = useRef(true), reload = useRef(null);
  const readId = useRef(null), onReadRef = useRef(onRead);
  const userId = session?.user.id;

  useEffect(() => { onReadRef.current = onRead; }, [onRead]);
  useEffect(() => { if (autoOpen) { setOpen(true); onFocused?.(); } }, [autoOpen]);

  useEffect(() => {
    if (!open) return;
    let active = true, running = false;
    async function load() {
      if (running || document.visibilityState !== 'visible') return;
      running = true;
      try {
        const rows = await service.getMessages(conversationId);
        if (!active || document.visibilityState !== 'visible') return;
        setMessages(current => mergeMessages(current, rows));
        setLoadError('');
      } catch (err) {
        if (active) setLoadError(err.message || 'Could not load messages.');
      } finally { running = false; }
    }
    reload.current = load;
    load();
    const timer = setInterval(load, 12000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    window.addEventListener('online', load);
    return () => {
      active = false;
      reload.current = null;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
      window.removeEventListener('online', load);
    };
  }, [open, conversationId, service, latestAt]);

  function jumpToEnd() {
    followEnd.current = true;
    setShowJump(false);
    const log = logRef.current;
    log?.scrollTo({top: log.scrollHeight, behavior: 'instant'});
  }
  function onScroll(event) {
    const log = event.currentTarget;
    followEnd.current = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    if (followEnd.current) setShowJump(false);
  }
  useLayoutEffect(() => {
    if (!open || !messages?.length) return;
    if (followEnd.current) jumpToEnd();
    else setShowJump(true);
  }, [messages, open]);

  // Only acknowledge a loaded, visible tail. The current API marks through server time,
  // so wait for a newer inbox preview to arrive in the log before marking anything.
  useEffect(() => {
    const tail = logRef.current?.lastElementChild;
    if (!open || !tail || !messages?.length || loadError || showJump) return;
    if (Date.parse(latestAt) > Date.parse(messages[messages.length - 1].created_at)) return;
    let lastIncoming = messages.length - 1;
    while (lastIncoming >= 0 && messages[lastIncoming].sender_id === userId) lastIncoming--;
    const id = messages[lastIncoming]?.id;
    if (!id || id === readId.current) return;
    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (!active || !entry.isIntersecting || document.visibilityState !== 'visible' || !followEnd.current || readId.current === id) return;
      readId.current = id;
      service.markMessagesRead(conversationId).then(() => onReadRef.current?.()).catch(() => {
        if (readId.current === id) readId.current = null;
      });
    });
    observer.observe(tail);
    return () => { active = false; observer.disconnect(); };
  }, [open, messages, loadError, showJump, latestAt, service, conversationId, userId]);

  async function submit(event) {
    event.preventDefault(); if (busy || !body.trim() || !messages) return;
    setBusy(true); setSendError('');
    try {
      const sent = await service.sendMessage(conversationId, body);
      followEnd.current = true;
      setMessages(list => mergeMessages(list, [sent]));
      setBody('');
      onSent?.(sent, conversationId);
    } catch (err) { setSendError(err.message || 'Message could not be sent. Please try again.'); }
    finally { setBusy(false); }
  }

  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}><MessageCircle size={16}/>Message {counterpartyLabel}{messageCount ? ` (${messageCount})` : ''}</button>;

  const activeListing = pinnedListing?.listing_status === 'active';
  return <div className={forceOpen ? 'message-thread' : 'message-thread evidence-box'} data-clarity-mask="True">
    {!forceOpen && <h3><MessageCircle size={18}/>Message {counterpartyLabel}</h3>}
    {pinnedListing && <button type="button" className="pinned-listing" onClick={() => onOpenListing?.(pinnedListing.listing_id)}>
      {pinnedListing.media?.[0]?.url && <img src={pinnedListing.media[0].url} alt=""/>}
      <span><strong>{pinnedListing.listing_title}</strong><em>{activeListing ? [money(pinnedListing.listing_price_cents), 'View listing'].filter(Boolean).join(' · ') : pinnedListing.listing_status === 'sold' ? 'Sold' : 'No longer available'}</em></span>
      <ChevronRight size={16} aria-hidden="true"/>
    </button>}
    {pickupStation && <div className="field-note-caution"><strong>Meeting at {pickupStation.jurisdiction}{pickupStation.city ? ` — ${pickupStation.city}` : ''}.</strong> Always meet in a public, well-lit area. Payment stays in Credabilia — never send it outside the app.</div>}
    {messages === undefined ? !loadError && <p role="status" className="field-note">Loading messages…</p>
      : !messages.length ? <p className="field-note">No messages yet. Say hello.</p>
      : <div className="chat-log" role="log" aria-label="Messages" aria-relevant="additions" tabIndex={0} ref={logRef} onScroll={onScroll}>
        {messages.map((message, index) => {
          const mine = message.sender_id === userId;
          const label = timeLabel(message.created_at, messages[index - 1]?.created_at);
          return <React.Fragment key={message.id}>
            {label && <time className="chat-time" dateTime={message.created_at}>{label}</time>}
            <div className={`recorded chat-bubble ${mine ? 'mine' : 'theirs'}`}><div>
              <strong className={forceOpen ? 'chat-sr-only' : undefined}>{mine ? 'You' : message.sender_name || counterpartyLabel}</strong>
              <p>{message.body}</p>
            </div></div>
          </React.Fragment>;
        })}
      </div>}
    {showJump && <button type="button" className="text-button chat-jump" onClick={jumpToEnd}><ArrowDown size={14}/>New messages</button>}
    {loadError && <div className="error chat-error" role="alert">{loadError} <button type="button" className="text-button" onClick={() => reload.current?.()}>Retry</button></div>}
    {sendError && <p role="alert" className="error chat-error">{sendError}</p>}
    {lockedCard ? lockedCard : locked ? <p className="field-note dm-locked" role="status">{locked}</p> : <form className="message-composer" onSubmit={submit}>
      <label><span className={forceOpen ? 'chat-sr-only' : undefined}>Your message</span><textarea value={body} onChange={event => setBody(event.target.value)} rows={forceOpen ? 1 : 2} maxLength={2000} placeholder={placeholder} disabled={busy}/></label>
      <button type="submit" className={forceOpen ? 'primary chat-send' : 'primary'} disabled={!messages || busy || !body.trim()} aria-label={busy ? 'Sending…' : 'Send'}>{forceOpen ? <ArrowUp size={20} aria-hidden="true"/> : busy ? 'Sending…' : 'Send'}</button>
    </form>}
    {!forceOpen && <><button type="button" className="text-button" onClick={() => reload.current?.()} disabled={busy}>Refresh</button>
    <button type="button" className="text-button" onClick={() => setOpen(false)}>Hide</button></>}
  </div>;
}
