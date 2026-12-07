import React from 'react';
import { Award, BookOpenCheck, Gem, ShieldCheck, Sparkles, Store, Trophy } from 'lucide-react';
import { BADGES } from './rewards.js';
import './badges.css';

// One icon per badge. The words come from BADGES in rewards.js; the database decides which badges a member has earned (member_badges).
const ICONS = { trusted_seller: ShieldCheck, top_seller: Store, active_auditor: BookOpenCheck, senior_auditor: Award, collector: Gem, serious_collector: Trophy, challenger: Sparkles };

// Small chips for a member's earned badges, on their public page and on the Rewards tab. Keys the page does not know are ignored, so a newer database never breaks an older page.
export function BadgeChips({ keys, className = '' }) {
  const known = (keys || []).filter(key => BADGES[key]);
  if (!known.length) return null;
  return <ul className={`badge-chips ${className}`.trim()} aria-label="Badges">
    {known.map(key => { const Icon = ICONS[key] || Award; return <li key={key} title={BADGES[key].blurb}><Icon size={13} aria-hidden="true"/>{BADGES[key].label}</li>; })}
  </ul>;
}
