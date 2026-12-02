import React from 'react';
import { avatarInitial } from './profileRules.js';

// A member's photo, or the first letter of their name when they have not added one. Decorative: the name always sits next to it.
export function Avatar({ name, url, size = 40, className = '' }) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  return url
    ? <img className={`profile-avatar ${className}`.trim()} src={url} alt="" width={size} height={size} style={style} loading="lazy" decoding="async"/>
    : <span className={`profile-avatar is-initial ${className}`.trim()} style={style} aria-hidden="true">{avatarInitial(name)}</span>;
}
