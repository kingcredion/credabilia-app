import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, Sparkles } from 'lucide-react';
import { actionEvidence, claudeSeoBrief, comparisonLines, isNew, refreshSeo, seoFigures, sortSuggestions } from './seoBrief.js';
import './seoBrief.css';

const path = url => url.replace('https://credabilia.com', '') || '/';
const shortDay = value => value ? new Date(String(value).length === 10 ? value + 'T12:00:00' : value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
const dayAndTime = value => new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const failures = {
  SEO_NO_KEY: 'The AI connection needs attention.',
  SEO_TIMEOUT: 'The AI review timed out.',
  SEO_INVALID_OUTPUT: 'The draft did not pass the evidence checks.',
  SEO_NO_INPUT: 'No eligible public pages were available to review.',
  SEO_UNAVAILABLE: 'The AI service was unavailable.'
};

function Handoff({ text }) {
  const [mode, setMode] = useState('idle');
  const field = useRef(null);
  useEffect(() => {
    if (mode === 'manual') { field.current?.focus(); field.current?.select(); }
    if (mode === 'copied') {
      const timer = setTimeout(() => setMode('idle'), 3500);
      return () => clearTimeout(timer);
    }
  }, [mode]);
  async function copy() {
    try { await navigator.clipboard.writeText(text); setMode('copied'); }
    catch { setMode('manual'); field.current?.select(); }
  }
  return <>
    <button type="button" className="primary compact seo-copy" onClick={copy}>
      {mode === 'copied' ? <Check size={16}/> : <Copy size={16}/>}
      <span aria-live="polite">{mode === 'copied' ? 'Copied for Claude' : 'Copy for Claude'}</span>
    </button>
    {mode === 'manual' && <label className="seo-manual">Select and copy the brief below
      <textarea ref={field} readOnly rows={6} value={text} onFocus={e => e.target.select()}/>
    </label>}
  </>;
}

// Starts the nightly check now. It reloads the figures and the suggestions when it finishes.
export function SeoRefresh({ service, onDone }) {
  const [step, setStep] = useState(''), [note, setNote] = useState('');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function run() {
    setNote(''); setStep('Starting…');
    let message;
    try { message = await refreshSeo(service, { onStep: s => alive.current && setStep(s) }); }
    catch { message = 'The refresh did not finish. Please try again.'; }
    if (!alive.current) return;
    setStep(''); setNote(message); onDone();
  }
  return <div className="seo-refresh">
    <button type="button" disabled={!!step} onClick={run}><RefreshCw size={16} className={step ? 'seo-spin' : ''} aria-hidden="true"/>{step ? 'Checking…' : 'Refresh'}</button>
    <p role="status" className="field-note">{step || note}</p>
  </div>;
}

function Finish({ item, onDone, onSkip }) {
  const [mode, setMode] = useState('idle'), [pick, setPick] = useState('');
  async function save() {
    setMode('saving');
    try { await (pick === 'done' ? onDone() : onSkip()); } catch { setMode('error'); }
  }
  const choose = next => { setPick(next); setMode('confirm'); };
  if (mode === 'idle') return <div className="seo-finish">
    <button className="text-button" type="button" onClick={() => choose('done')}><Check size={15} aria-hidden="true"/>Mark done</button>
    <button className="text-button" type="button" onClick={() => choose('skip')}>Skip</button>
  </div>;
  return <div className="seo-confirm">
    <span>{pick === 'skip' ? 'Skip this one? It moves to the finished list.' : item.kind === 'page' ? 'Is this change already live? We’ll measure the page from today.' : 'Is this article already published?'}</span>
    <button type="button" className="text-button" disabled={mode === 'saving'} onClick={save}>{pick === 'skip' ? 'Yes, skip it' : 'Yes, mark done'}</button>
    <button type="button" className="text-button" disabled={mode === 'saving'} onClick={() => setMode('idle')}>Cancel</button>
    {mode === 'error' && <p role="alert">Couldn’t save that. Please try again.</p>}
  </div>;
}

const Age = ({ seen }) => isNew(seen) ? <span className="seo-age is-new">New</span> : seen ? <span className="seo-age">Since {shortDay(seen)}</span> : null;

function ActionDetails({ saved, action: a }) {
  const { page, query } = actionEvidence(saved, a);
  return <>
    <p className="field-note">Page · {seoFigures(page)}</p>
    {query && <p className="field-note">“{query.query}” · {seoFigures(query)}</p>}
    <p>{a.reason}</p>
    <dl className="seo-copybook">
      <dt>Suggested title</dt><dd>{a.title}</dd>
      <dt>Meta description</dt><dd>{a.description}</dd>
      <dt>Content edit</dt><dd>{a.content}</dd>
      {a.link_from && <><dt>Internal link</dt><dd>Link here from <a href={a.link_from} target="_blank" rel="noreferrer">{path(a.link_from)}</a> using “{a.anchor}”.</dd></>}
    </dl>
    {page?.title && <details><summary>Page copy before the change</summary><p>{page.title}</p><p>{page.description}</p></details>}
  </>;
}

export function SeoBrief({ service, report, refreshed = 0 }) {
  const [brief, setBrief] = useState(null);
  const [pending, setPending] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let alive = true, timer;
    async function load() {
      try {
        const data = await service.adminSeoBrief();
        if (!alive) return;
        setBrief(data); setUnavailable(false);
        if (data?.latest?.status === 'running') timer = setTimeout(load, 12000);
      } catch { if (alive) setUnavailable(true); }
      finally { if (alive) setPending(false); }
    }
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [service, refreshed]);
  const { saved, latest, tracked = [] } = brief || {};
  const { open, finished } = sortSuggestions(brief);
  const actions = open.filter(i => i.action), stories = open.filter(i => i.story);
  const status = pending ? 'Loading the daily brief…' : unavailable ? 'Couldn’t load AI suggestions. You can still copy the Google report.'
    : !latest ? 'The first AI review will follow a successful Google import.'
    : latest.status === 'running' ? 'Reviewing public pages against Google search data…'
    : latest.status !== 'ready' ? failures[latest.issue] || 'The latest review did not finish.' : '';
  const stale = saved && (latest?.status !== 'ready' || saved.data_day !== report.newest_day);
  const finish = item => ({
    onDone: async () => { await (item.kind === 'page' ? service.trackSeoEdit(saved.data_day, item.target) : service.closeSeoSuggestion(saved.data_day, 'article', item.target, 'done')); setBrief(await service.adminSeoBrief()); },
    onSkip: async () => { await service.closeSeoSuggestion(saved.data_day, item.kind, item.target, 'skipped'); setBrief(await service.adminSeoBrief()); }
  });
  const [undoError, setUndoError] = useState('');
  async function undo(item) {
    setUndoError('');
    try { await service.closeSeoSuggestion(saved.data_day, item.kind, item.target, null); setBrief(await service.adminSeoBrief()); }
    catch { setUndoError('Couldn’t bring that one back. Please try again.'); }
  }
  const caughtUp = saved && !open.length;

  return <div className="seo-brief" data-clarity-mask="True">
    <div className="seo-heading">
      <div><span className="seo-kicker"><Sparkles size={15}/>Daily SEO brief</span><h3>{caughtUp ? 'You’re all caught up' : 'Do this first'}</h3></div>
      {!pending && !caughtUp && <Handoff text={claudeSeoBrief(report,brief)}/>}
    </div>
    {status && <p role="status" className="field-note">{status}</p>}
    {saved && <>
      <p className="field-note">{saved.generated_at && <>Written {dayAndTime(saved.generated_at)} · </>}Google numbers through {shortDay(saved.data_day)} · {saved.model}{stale && report.newest_day > saved.data_day ? ' · Newer numbers are in, new suggestions are on the way' : ''}</p>
      <p className="seo-progress"><strong>{open.length} to do</strong> · {finished.length} finished</p>
      {caughtUp && <p>Every suggestion on this list is done or skipped. New ones show up here when Google has something new to work on. It checks every night.</p>}
      {actions.map((item,i) => <article className="seo-action" key={item.target}>
        <div className="seo-target"><span>{i+1}</span><a href={item.target} target="_blank" rel="noreferrer">{path(item.target)} <ExternalLink size={13}/></a><Age seen={item.seen}/></div>
        <ActionDetails saved={saved} action={item.action}/>
        <Finish item={item} {...finish(item)}/>
      </article>)}
      {!!stories.length && <div className="seo-stories"><h4>Article ideas from searches</h4>
        {stories.map(item => <article key={item.target}><strong>{item.story.title}</strong> <Age seen={item.seen}/><p>{item.story.angle}</p>
          <p className="field-note">Search · “{item.target}”</p><Finish item={item} {...finish(item)}/></article>)}
      </div>}
      {!!finished.length && <details className="seo-finished"><summary>Finished ({finished.length})</summary>
        {finished.map(item => <details key={item.kind+item.target} className="seo-finished-row">
          <summary><Check size={16} aria-hidden="true"/><span>{item.action ? path(item.target) : item.story.title}</span><em>{item.status === 'skipped' ? 'Skipped' : 'Done'} {shortDay(item.on)}</em></summary>
          {item.action ? <ActionDetails saved={saved} action={item.action}/> : <><p>{item.story.angle}</p><p className="field-note">Search · “{item.target}”</p></>}
          {item.tracked ? <p className="field-note">The results are measured below.</p> : <button type="button" className="text-button" onClick={() => undo(item)}>Put back on the list</button>}
        </details>)}
        {undoError && <p role="alert">{undoError}</p>}
      </details>}
    </>}
    {(!saved || stale) && !!report.suggestions.length && <div><h4>Current rule-based suggestions</h4>
      <ul className="field-note seo-list">{report.suggestions.map(s => <li key={s}>{s.replace('1 public listings have ', '1 public listing has ')}</li>)}</ul>
    </div>}
    {!!tracked.length && <div className="seo-tracking"><h4>Changes we’re tracking</h4>
      <p className="field-note">Seven complete days on either side of each change. Other factors can affect search results.</p>
      {tracked.map(t => <article key={t.page+t.data_day}><strong>{path(t.page)}</strong>
        <p className="field-note">{t.source === 'operator' ? 'Marked updated' : t.source === 'autopilot' ? 'Updated by the autopilot' : 'Matching copy first seen'} · {t.changed_on}</p>
        {comparisonLines(t).map(line => <p key={line}>{line}</p>)}</article>)}
    </div>}
  </div>;
}
