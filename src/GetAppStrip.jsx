import React, { useState } from 'react';
import { X } from 'lucide-react';
import { APP_STORE_URL, playStoreUrl } from './storeLinks.js';
import { storeBadgesFor } from './shareItem.js';

const KEY = 'credabilia-get-app-strip';
const read = () => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } };

// A slim bar for someone who opened a shared item link on the website: the app badge for their phone (both on a computer). It sits above the item, so the item and the
// Buy button stay where they are, and it closes for the rest of the visit.
export function GetAppStrip({ userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent }) {
  const [hidden, setHidden] = useState(read);
  if (hidden) return null;
  const badges = storeBadgesFor(userAgent);
  return <aside className="get-app-strip" aria-label="Get the Credabilia app">
    <p><strong>Get the Credabilia app</strong><span className="get-app-more"> · message sellers, get alerts and enter the giveaway</span></p>
    <span className="get-app-badges">
      {badges.includes('apple') && <a className="badge-apple" href={APP_STORE_URL} target="_blank" rel="noopener noreferrer"><img src="/brand/app-store-badge-en.svg" width="120" height="40" alt="Download on the App Store"/></a>}
      {badges.includes('google') && <a className="badge-google" href={playStoreUrl('item_share')} target="_blank" rel="noopener noreferrer"><img src="/brand/google-play-official-en.png" width="646" height="250" alt="Get it on Google Play"/></a>}
    </span>
    <button type="button" className="icon-button get-app-close" aria-label="Close" onClick={() => { try { sessionStorage.setItem(KEY, '1'); } catch { /* the bar just shows again next time */ } setHidden(true); }}><X size={16}/></button>
  </aside>;
}
