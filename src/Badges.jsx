import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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

const SEEN_KEY = 'credabilia-badges-seen';
const ROLL_MS = 1200;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
function readSeen() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); } catch { return []; } }

// Which badges were earned since this device last showed the roller. They light up once.
export function newlyEarned(items, seen) {
  const known = new Set(seen || []);
  return items.filter(b => b.earned && !known.has(b.key)).map(b => b.key);
}

// The full set on the Rewards tab as a roller: one row that curves away on both sides, the middle medallion
// large and bright. It rolls into place when it scrolls into view on the middle badge, and a badge earned since the last visit lights up.
export function BadgeShelf({ shelf }) {
  const track = useRef(null);
  const [fresh, setFresh] = useState([]);
  const [active, setActive] = useState(0);
  const items = shelf?.items || [];

  // Tilt, shrink and fade each medallion by its distance from the middle of the track.
  function paint() {
    const el = track.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2, half = Math.max(el.clientWidth / 2, 1);
    let best = 0, bestDist = Infinity;
    [...el.children].forEach((li, i) => {
      const center = li.offsetLeft + li.offsetWidth / 2;
      const d = Math.max(-1.6, Math.min(1.6, (center - mid) / half));
      li.style.setProperty('--d', d.toFixed(3));
      li.style.setProperty('--ad', Math.abs(d).toFixed(3));
      if (Math.abs(center - mid) < bestDist) { bestDist = Math.abs(center - mid); best = i; }
    });
    setActive(best);
  }

  function leftFor(i) {
    const el = track.current, li = el?.children[i];
    return li ? li.offsetLeft + li.offsetWidth / 2 - el.clientWidth / 2 : 0;
  }

  function goTo(i) {
    const el = track.current;
    if (!el) return;
    const index = Math.max(0, Math.min(items.length - 1, i));
    el.scrollTo({ left: leftFor(index), behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  useEffect(() => {
    const el = track.current;
    if (!el || !items.length) return;
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(paint); };
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    const lit = newlyEarned(items, readSeen());
    const target = Math.floor(items.length / 2); // always comes to rest on the middle badge
    // Start at the far end, then roll back to the resting badge once the card is on screen.
    el.scrollLeft = el.scrollWidth;
    paint();
    let rollFrame = 0, observer = null;
    const roll = () => {
      setFresh(lit);
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(items.filter(b => b.earned).map(b => b.key))); } catch { /* private mode */ }
      const to = leftFor(target);
      if (reducedMotion()) { el.scrollLeft = to; paint(); return; }
      const from = el.scrollLeft, start = performance.now();
      el.classList.add('rolling');
      const step = now => {
        const t = Math.min(1, (now - start) / ROLL_MS), ease = 1 - Math.pow(1 - t, 3);
        el.scrollLeft = from + (to - from) * ease;
        paint();
        if (t < 1) rollFrame = requestAnimationFrame(step); else el.classList.remove('rolling');
      };
      rollFrame = requestAnimationFrame(step);
    };
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) { observer.disconnect(); roll(); }
      }, { threshold: 0.5 });
      observer.observe(el);
    } else roll();

    return () => {
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame); cancelAnimationFrame(rollFrame);
      observer?.disconnect();
    };
  }, [items.map(b => `${b.key}:${b.earned}`).join(',')]);

  if (!shelf) return null;
  const current = items[active];
  return <div className="badge-roller">
    <button type="button" className="badge-roller-arrow prev" aria-label="Previous badge" disabled={active === 0} onClick={() => goTo(active - 1)}><ChevronLeft size={20}/></button>
    <ul ref={track} className="badge-roller-track" tabIndex={0} aria-label={`Badges: ${shelf.earnedCount} of ${shelf.total} earned. Use the arrow keys to roll.`}
      onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); } if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); } }}>
      {items.map((b, i) => <li key={b.key} className={`${b.earned ? 'earned' : 'locked'}${fresh.includes(b.key) ? ' just-earned' : ''}${i === active ? ' active' : ''}`} onClick={() => goTo(i)}>
        <span className="badge-roller-medal"><img src={`${BADGE_IMAGE(b.key)}-160.webp`} width="96" height="96" alt="" decoding="async"/></span>
        <strong>{b.label}</strong>
        <span className="badge-roller-status">{b.earned ? 'Earned' : b.need}</span>
        <span className="visually-hidden">{b.earned ? '' : 'Locked. '}{b.blurb}</span>
      </li>)}
    </ul>
    <button type="button" className="badge-roller-arrow next" aria-label="Next badge" disabled={active === items.length - 1} onClick={() => goTo(active + 1)}><ChevronRight size={20}/></button>
    {current && <p className="badge-roller-blurb" aria-live="polite">{current.blurb}</p>}
  </div>;
}
