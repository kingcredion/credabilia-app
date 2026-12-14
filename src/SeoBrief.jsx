import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Sparkles } from 'lucide-react';
import { actionEvidence, claudeSeoBrief, comparisonLines, seoFigures } from './seoBrief.js';
import './seoBrief.css';

const path = url => url.replace('https://credabilia.com', '') || '/';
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

function TrackEdit({ onTrack }) {
  const [mode, setMode] = useState('idle');
  async function track() {
    setMode('saving');
    try { await onTrack(); setMode('idle'); } catch { setMode('error'); }
  }
  if (mode === 'idle') return <button className="text-button" type="button" onClick={() => setMode('confirm')}>I updated this page</button>;
  return <div className="seo-confirm">
    <span>Track a change already published today? This only records the date.</span>
    <button type="button" className="text-button" disabled={mode === 'saving'} onClick={track}>Track change</button>
    <button type="button" className="text-button" disabled={mode === 'saving'} onClick={() => setMode('idle')}>Cancel</button>
    {mode === 'error' && <p role="alert">Couldn’t confirm the change. Please retry.</p>}
  </div>;
}

export function SeoBrief({ service, report }) {
  const [brief, setBrief] = useState(null);
  const [pending, setPending] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    let alive = true, timer;
    async function load() {
      try {
        const data = await service.adminSeoBrief();
        if (!alive) return;
        setBrief(data);
        if (data?.latest?.status === 'running') timer = setTimeout(load, 12000);
      } catch { if (alive) setUnavailable(true); }
      finally { if (alive) setPending(false); }
    }
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [service]);
  const { saved, latest, tracked = [] } = brief || {};
  const status = pending ? 'Loading the daily brief…' : unavailable ? 'Couldn’t load AI suggestions. You can still copy the Google report.'
    : !latest ? 'The first AI review will follow a successful Google import.'
    : latest.status === 'running' ? 'Reviewing public pages against Google search data…'
    : latest.status !== 'ready' ? failures[latest.issue] || 'The latest review did not finish.' : '';
  const stale = saved && (latest?.status !== 'ready' || saved.data_day !== report.newest_day);
  const working = entry => tracked.some(t => t.page === entry.page && (t.data_day === saved.data_day || t.changed_on >= saved.data_day));
  async function track(page) {
    await service.trackSeoEdit(saved.data_day, page);
    setBrief(await service.adminSeoBrief());
  }

  return <div className="seo-brief" data-clarity-mask="True">
    <div className="seo-heading">
      <div><span className="seo-kicker"><Sparkles size={15}/>Daily SEO brief</span><h3>Do this first</h3></div>
      {!pending && <Handoff text={claudeSeoBrief(report,brief)}/>}
    </div>
    {status && <p role="status" className="field-note">{status}</p>}
    {saved && <>
      <p className="field-note">{stale ? 'Earlier draft · ' : ''}{saved.model} · 28 days through {saved.data_day} · Suggestions only</p>
      {saved.actions.map((a,i) => {
        const {page,query} = actionEvidence(saved,a);
        return <article className="seo-action" key={a.page}>
          <div className="seo-target"><span>{i+1}</span><a href={a.page} target="_blank" rel="noreferrer">{path(a.page)} <ExternalLink size={13}/></a></div>
          <p className="field-note">Page · {seoFigures(page)}</p>
          {query && <p className="field-note">“{query.query}” · {seoFigures(query)}</p>}
          <p>{a.reason}</p>
          <dl className="seo-copybook">
            <dt>Suggested title</dt><dd>{a.title}</dd>
            <dt>Meta description</dt><dd>{a.description}</dd>
            <dt>Content edit</dt><dd>{a.content}</dd>
            {a.link_from && <><dt>Internal link</dt><dd>Link here from <a href={a.link_from} target="_blank" rel="noreferrer">{path(a.link_from)}</a> using “{a.anchor}”.</dd></>}
          </dl>
          {page?.title && <details><summary>Current copy at review</summary><p>{page.title}</p><p>{page.description}</p></details>}
          {working(a) ? <p className="field-note">Tracking this page below.</p> : <TrackEdit onTrack={() => track(a.page)}/>}
        </article>;
      })}
      {!!saved.articles.length && <div className="seo-stories"><h4>Article ideas from searches</h4>
        {saved.articles.map(story => <article key={story.query}><strong>{story.title}</strong><p>{story.angle}</p>
          <p className="field-note">Search · “{story.query}”</p></article>)}
      </div>}
    </>}
    {(!saved || stale) && !!report.suggestions.length && <div><h4>Current rule-based suggestions</h4>
      <ul className="field-note seo-list">{report.suggestions.map(s => <li key={s}>{s.replace('1 public listings have ', '1 public listing has ')}</li>)}</ul>
    </div>}
    {!!tracked.length && <div className="seo-tracking"><h4>Changes we’re tracking</h4>
      <p className="field-note">Seven complete days on either side of each change. Other factors can affect search results.</p>
      {tracked.map(t => <article key={t.page+t.data_day}><strong>{path(t.page)}</strong>
        <p className="field-note">{t.source === 'operator' ? 'Marked updated' : 'Matching copy first seen'} · {t.changed_on}</p>
        {comparisonLines(t).map(line => <p key={line}>{line}</p>)}</article>)}
    </div>}
  </div>;
}
