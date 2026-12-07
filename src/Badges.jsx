import React from 'react';
import { BADGES, BADGE_IMAGE } from './rewards.js';
import './badges.css';

// Small chips for a member's earned badges, on their public page. Each chip is the badge's medallion plus its name.
// Keys the page does not know are ignored, so a newer database never breaks an older page. The database decides which badges are earned (member_badges).
export function BadgeChips({ keys, className = '' }) {
  const known = (keys || []).filter(key => BADGES[key]);
  if (!known.length) return null;
  return <ul className={`badge-chips ${className}`.trim()} aria-label="Badges">
    {known.map(key => <li key={key} title={BADGES[key].blurb}>
      <img src={`${BADGE_IMAGE(key)}-64.webp`} width="22" height="22" alt="" loading="lazy" decoding="async"/>{BADGES[key].label}
    </li>)}
  </ul>;
}

// The full set on the Rewards tab: earned medallions in colour, locked ones greyed with what is still needed.
export function BadgeShelf({ shelf }) {
  if (!shelf) return null;
  return <ul className="badge-shelf" aria-label={`Badges: ${shelf.earnedCount} of ${shelf.total} earned`}>
    {shelf.items.map(b => <li key={b.key} className={b.earned ? 'earned' : 'locked'}>
      <img src={`${BADGE_IMAGE(b.key)}-160.webp`} width="72" height="72" alt="" loading="lazy" decoding="async"/>
      <strong>{b.label}</strong>
      <span>{b.earned ? 'Earned' : b.need}</span>
      <span className="visually-hidden">{b.earned ? '' : 'Locked. '}{b.blurb}</span>
    </li>)}
  </ul>;
}
