import React from 'react';
import { Share2 } from 'lucide-react';
import { GiveawayRibbon, PrizeCutout } from './Giveaway.jsx';
import { GIVEAWAY_REQUIREMENT, prizeShortName } from './giveaway.js';
import { welcomeCopy } from './welcomeCard.js';

// The inside of the welcome pop-up (the frame, close button and title come from the app's Modal). It shows the current prize, one sentence about what to do, one main
// button and one quiet one. It never says that sharing enters anyone: tickets come from friends who join and finish Stripe setup.
export function GiveawayWelcome({ kind, giveaway, item, signedIn, entered, busy = false, shareNote = '', manualLink = '', onPrimary, onSecondary, onClose, onOptOut }) {
  const prize = prizeShortName(giveaway);
  const copy = welcomeCopy(kind, { prize, signedIn, entered });
  return <div className="welcome-card" data-welcome-kind={kind}>
    <div className="welcome-prize">
      <GiveawayRibbon/>
      {item?.media?.length ? <PrizeCutout giveaway={giveaway} item={item} sharp/> : null}
    </div>
    <p className="eyebrow welcome-eyebrow"><span className="small-line"/>{copy.eyebrow}</p>
    <h3 className="welcome-title">{copy.title}</h3>
    {copy.note && <p className="welcome-note">{copy.note}</p>}
    <p className="welcome-body">{copy.body}</p>
    <div className="welcome-actions">
      <button type="button" className="primary welcome-primary" onClick={onPrimary} disabled={busy}>{copy.primary === 'share' && <Share2 size={17}/>}{copy.primaryLabel}</button>
      {copy.secondary && <button type="button" className="welcome-secondary" onClick={onSecondary} disabled={busy}>{copy.secondaryLabel}</button>}
      <button type="button" className="welcome-quiet" onClick={onClose}>{copy.dismissLabel}</button>
    </div>
    {shareNote && <p role="status" className="welcome-share-note">{shareNote}</p>}
    {manualLink && <code className="welcome-link">{manualLink}</code>}
    <p className="welcome-fine">{GIVEAWAY_REQUIREMENT} 18+. <a href={giveaway.rules_url || '/giveaway-rules'} target="_blank" rel="noopener noreferrer">Official rules</a>. <button type="button" className="welcome-optout" onClick={onOptOut}>Don't show this again</button></p>
  </div>;
}
