import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Ellipsis, MessageCircle, Search, X } from 'lucide-react';
import { HeroMural } from './HeroMural.jsx';
import './inbox.css';

function Face({ thread, item = false }) {
  const photo = item ? thread.media?.[0]?.url : thread.counterparty_avatar_url;
  const initials = (thread.counterparty_name || 'Member').trim().split(/\s+/).slice(0, 2).map(s => Array.from(s)[0]).join('').toUpperCase();
  return <span className={'inbox-face' + (item && photo ? ' is-item' : '')} aria-hidden="true">
    {photo ? <img loading="lazy" decoding="async" alt="" src={photo}/> : initials}
  </span>;
}

function When({ at }) {
  const date = new Date(at);
  if (!at || !Number.isFinite(+date)) return null;
  const minutes = Math.max(0, Math.floor((Date.now() - date) / 60000));
  const label = minutes < 1 ? 'Now' : minutes < 60 ? minutes + 'm' : minutes < 1440 ? Math.floor(minutes / 60) + 'h'
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  return <time dateTime={at} title={date.toLocaleString()}>{label}</time>;
}

function ConversationMenu({ tools, canClear, onClear }) {
  const menu = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = e => { if (!menu.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <div ref={menu} className="inbox-menu" onKeyDown={e => {
    if (e.key === 'Escape' && !menu.current?.querySelector('dialog[open], [role="dialog"]')) { setOpen(false); trigger.current?.focus(); }
  }}>
    <button type="button" ref={trigger} className="inbox-icon" aria-label="Conversation options" aria-expanded={open} onClick={() => setOpen(!open)}><Ellipsis size={21}/></button>
    {open && <div className="inbox-options">
      {canClear ? <button type="button" className="text-button" onClick={() => { setOpen(false); onClear(); }}><X size={16}/>Clear conversation</button>
        : <p>Messages stay in your inbox while this order is open.</p>}
      {tools}
    </div>}
  </div>;
}

function ConversationHeader({ selected, profile, onBack, tools, onClear, canClear }) {
  const contact = selected.kind === 'direct' ? '' : selected.role === 'seller' ? 'Buyer' : 'Seller';
  const content = <><Face thread={selected}/><span className="inbox-lines">
    <strong>{selected.counterparty_name || contact || 'Member'}</strong>
    <small>{[contact, profile && 'View profile'].filter(Boolean).join(' · ')}</small>
  </span></>;
  return <div className="inbox-thread-head">
    <button type="button" className="inbox-icon inbox-back" aria-label="Back to messages" onClick={onBack}><ChevronLeft size={23}/></button>
    {profile ? <a className="inbox-person" {...profile}>{content}</a> : <div className="inbox-person">{content}</div>}
    <ConversationMenu key={selected.id} tools={tools} canClear={canClear} onClear={onClear}/>
  </div>;
}

const incoming = c => c.kind === 'direct' && c.status === 'pending' && c.incoming;
const filters = {
  All: () => true,
  Selling: c => c.kind !== 'direct' && c.role === 'seller',
  Unread: c => c.unread,
  Requests: incoming
};

export function InboxLayout({ conversations, selected, onSelect, onBrowse, onSignIn, inbox, actionLabels, subtitle, profile,
  canClear, onClear, tools, children }) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const rows = conversations.filter(c => filters[filter](c) && (!search ||
    [c.counterparty_name, c.listing_title].some(s => s?.toLowerCase().includes(search))));
  const counts = { Unread: conversations.filter(filters.Unread).length, Requests: conversations.filter(incoming).length };
  const actions = conversations.filter(c => actionLabels.has(c.id)).length;
  const back = useRef(null);
  const pane = useRef(null);
  useEffect(() => {
    if (!selected) return;
    // A phone swaps the list for the thread. Move focus and reset the scroll left by a long inbox.
    if (window.matchMedia('(max-width: 900px)').matches) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      pane.current?.querySelector('.inbox-back')?.focus({ preventScroll: true });
    }
  }, [selected?.id]);
  function close() {
    onSelect(null);
    requestAnimationFrame(() => {
      const target = back.current?.isConnected ? back.current : document.querySelector('.inbox-filters [aria-pressed=true]');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'nearest' });
    });
  }
  const retry = inbox.error && <div role="alert" className="inbox-retry">Couldn’t refresh messages. <button type="button" className="text-button" onClick={inbox.reload}>Retry</button></div>;
  const empty = onSignIn ? 'Sign in to see your messages' : !inbox.ready && !selected ? (inbox.error ? '' : 'Loading messages…')
    : !conversations.length ? 'No conversations yet' : '';
  return <section className={'inbox' + (selected ? ' has-thread' : '')} aria-label="Messages">
    <div className="messages-hero">
      <h1>Messages</h1>
      {onSignIn || !inbox.ready ? <span>Conversations with buyers and sellers</span>
        : <span><strong>{counts.Unread} unread</strong>{actions > 0 && ('  ·  ' + actions + (actions === 1 ? ' order needs action' : ' orders need action'))}</span>}
      <HeroMural scene="messages"/>
    </div>
    {retry}
    {empty ? <div className="inbox-empty">
      <MessageCircle size={32} aria-hidden="true"/><h2>{empty}</h2>
      {(onSignIn || inbox.ready) && <><p>{onSignIn ? 'Keep track of your sales, questions and orders.' : 'Message a seller from a listing or a collector from their profile.'}</p>
        <button className="primary compact" type="button" onClick={onSignIn || onBrowse}>{onSignIn ? 'Sign in' : 'Browse items'}</button></>}
    </div> : !!conversations.length && <div className="inbox-shell">
      <div className="inbox-list">
        <label className="inbox-search"><Search size={18} aria-hidden="true"/>
          <input type="search" placeholder="Search people or items" aria-label="Search people or items" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <div className="inbox-filters" role="group" aria-label="Filter conversations">
          {Object.keys(filters).map(key => <button type="button" key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            <span>{key}{counts[key] ? ' ' + counts[key] : ''}</span>
          </button>)}
        </div>
        <div className="inbox-rows">
          {rows.map(c => <button type="button" key={c.id} className="inbox-row" aria-current={c.id === selected?.id ? 'true' : undefined}
            onClick={e => { back.current = e.currentTarget; onSelect(c.id); }}>
            <Face thread={c} item={c.kind !== 'direct'}/>
            <span className="inbox-lines">
              <span className="inbox-meta"><strong>{c.counterparty_name || 'Member'}</strong><When at={c.last_message_at}/>
                {c.unread && <span className="inbox-dot" role="img" aria-label="Unread"/>}</span>
              <span className="inbox-topic">{subtitle(c)}</span>
              <span className="inbox-excerpt">{c.last_message_body || 'No messages yet. Say hello.'}</span>
              {actionLabels.has(c.id) && <span className="inbox-urgent">{actionLabels.get(c.id)}</span>}
            </span>
          </button>)}
          {!rows.length && <div className="inbox-empty" role="status"><p>{search ? 'No matching conversations.' :
            filter === 'Selling' ? 'No questions about your listings yet.' : filter === 'Requests' ? 'No new requests.' : 'You’re all caught up.'}</p>
            <button type="button" className="text-button" onClick={() => { setFilter('All'); setQuery(''); }}>Show all messages</button></div>}
        </div>
      </div>
      <div ref={pane} className="inbox-pane">
        {selected ? <><ConversationHeader selected={selected} onBack={close} profile={profile} onClear={onClear} canClear={canClear} tools={tools}/>
          {children}</> : <div className="inbox-empty"><MessageCircle size={34} aria-hidden="true"/><h2>Choose a conversation</h2><p>Select a name to read and reply.</p></div>}
      </div>
    </div>}
  </section>;
}
