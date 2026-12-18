import React, { useEffect, useState } from 'react';
import { Bot, ExternalLink, TrendingUp, Undo2 } from 'lucide-react';
import './seoBrief.css';

// The SEO autopilot's screen: its switch, what it changed, how each change turned out, and what it held back and why.
// It needs nothing from the operator. Undo and the switch are here for the day they are wanted.
const day = value => value ? new Date(String(value).length === 10 ? value + 'T12:00:00' : value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
// One line per change: what happened and when, then the reason the run recorded (or a plain default).
export const autopilotStatus = change => {
  const [what, fallback] = ({
    live: [`Changed ${day(change.applied_on)}`, 'Being measured: three weeks, or up to seven when few people search for it.'],
    kept: [`Kept ${day(change.decided_on)}`, 'It brought more clicks, so it is left alone.'],
    flat: [`Checked ${day(change.decided_on)}`, 'No clear difference, so it stays and another angle may be tried.'],
    reverted: [`Put back ${day(change.decided_on)}`, 'The old wording did better.'],
    undone: [`Undone by you ${day(change.decided_on)}`, ''],
  })[change.status] || ['', ''];
  return [what, change.why || fallback].filter(Boolean).join(' · ');
};
// Why a change was made, when the run recorded it: "rising search: signed mantle card" reads as a sentence.
export const whyLine = note => /^rising search: /.test(note || '') ? `More people are searching Google for “${note.slice(15)}”.` : note ? note[0].toUpperCase() + note.slice(1) + '.' : '';
const held = entry => `${day(entry.at)} · ${entry.page || ''} · ${entry.detail || ''}`;
// A trend never writes anything. It only decides what gets attention first.
const FROM = { search: 'our own Google searches', claude: 'added by Claude', astra: 'Astra’s news search' };
const THEN = {
  guide: 'It has a guide, so that guide is reviewed first.', queue: 'Moved to the front of the waiting list for a guide.',
  skipped: 'No guide: too few confirmed sales were found last time.', unlisted: 'Not on the list of guides to write yet.' };
export const trendLine = trend => [`${day(trend.seen_on)} · ${FROM[trend.source] || ''}`, THEN[trend.place], trend.note].filter(Boolean).join(' · ');
// Whether Astra's news search ran. A refused request most often means the OpenAI key is not allowed to search the web.
export const newsLine = news => !news?.issue ? ''
  : ['TRENDS_DENIED', 'TRENDS_REJECTED'].includes(news.issue) ? 'Astra’s news search is not available yet: the OpenAI key does not allow web search. Trends still come from our own Google searches and from Claude.'
  : 'Astra’s news search could not finish on its last run. It tries again tomorrow.';

export function SeoAutopilot({ service, refreshed = 0 }) {
  const [state, setState] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const load = () => service.adminSeoAutopilot().then(data => { setState(data); setError(''); }).catch(() => setError('Couldn’t load the autopilot. Please try again.'));
  useEffect(() => { load(); }, [service, refreshed]);
  async function act(work) {
    setBusy(true); setError('');
    try { await work(); await load(); } catch { setError('Couldn’t save that. Please try again.'); }
    setBusy(false);
  }
  if (!state) return error ? <p role="alert" className="error">{error}</p> : null;
  const { enabled, changes = [], log = [], trends = [], news = null } = state;
  const waiting = log.filter(entry => entry.kind === 'held').slice(0, 8);
  return <div className="seo-brief seo-autopilot" data-clarity-mask="True">
    <div className="seo-heading">
      <div><span className="seo-kicker"><Bot size={15}/>SEO autopilot</span><h3>{enabled ? 'On: it updates guides by itself' : 'Off: nothing changes by itself'}</h3></div>
      <button type="button" className="primary compact" disabled={busy} aria-pressed={enabled} onClick={() => act(() => service.setSeoAutopilot(!enabled))}>{enabled ? 'Turn off' : 'Turn on'}</button>
    </div>
    <p className="field-note">Each morning it takes the suggestions above for autograph guides and updates the search title, the description and the opening question itself. It changes at most three guides a day, never writes a price (prices come only from each guide’s confirmed sales), keeps what brings more clicks and puts back what does worse. It also watches what is rising: a search for a kind of signed item can choose the question a guide opens with, and a name in the news is looked at first.</p>
    {error && <p role="alert">{error}</p>}
    {!changes.length && <p>No changes yet. The first ones appear after the next morning review.</p>}
    {changes.map(change => <article key={change.id}>
      <div className="seo-target"><a href={'https://credabilia.com' + change.page} target="_blank" rel="noreferrer">{change.page} <ExternalLink size={13}/></a></div>
      <p className="field-note">{autopilotStatus(change)}</p>
      <dl className="seo-copybook">
        {change.note && <><dt>Why</dt><dd>{whyLine(change.note)}</dd></>}
        {change.after?.title && <><dt>Search title</dt><dd>{change.after.title}</dd></>}
        {change.after?.description && <><dt>Search description</dt><dd>{change.after.description}</dd></>}
        {change.after?.focus && <><dt>Opening question</dt><dd>What a signed {change.after.focus} is worth, answered from the guide’s own sales</dd></>}
      </dl>
      {change.shown && ['live', 'kept', 'flat'].includes(change.status) &&
        <button type="button" className="text-button" disabled={busy} onClick={() => act(() => service.undoSeoAutopilot(change.id))}><Undo2 size={15} aria-hidden="true"/>Undo this change</button>}
    </article>)}
    {(!!trends.length || !!newsLine(news)) && <details className="seo-finished"><summary><TrendingUp size={15} aria-hidden="true"/> Trends it is watching ({trends.length})</summary>
      {newsLine(news) && <p className="field-note">{newsLine(news)}</p>}
      <ul className="field-note seo-list">{trends.map(trend => <li key={trend.id}><strong>{trend.name}</strong> · {trendLine(trend)}</li>)}</ul>
    </details>}
    {!!waiting.length && <details className="seo-finished"><summary>Held back ({waiting.length})</summary>
      <ul className="field-note seo-list">{waiting.map(entry => <li key={entry.id}>{held(entry)}</li>)}</ul>
    </details>}
  </div>;
}
