import { EUROPE_LIKE_ZONES } from './clarity.js';

// Google Analytics 4: where visitors come from and what they do, linked to Google Ads and Search Console. It reuses the Google tag
// that index.html already loads for Google Ads, so this only adds one "config" call. Started only on the real sites (never localhost,
// previews or the phone apps, whose pages run on localhost); not for visitors whose time zone is in Europe, because the site has no
// consent banner there; and not for anyone whose browser sends the Global Privacy Control opt-out signal. Page views (including
// in-app page changes) come from GA4's enhanced measurement; the only other events are our funnel steps, with plain labels and
// never a name, email, price or id.
export const GA4_MEASUREMENT_ID = 'G-3C0ZC2GYKZ';

const REAL_SITE = /^(www\.)?credabilia\.(com|app)$/;
let started = false;

export function shouldStartGa4({ measurementId, hostname, timeZone, globalPrivacyControl } = {}) {
  if (!/^G-[A-Z0-9]{6,}$/.test(String(measurementId || ''))) return false;
  if (!REAL_SITE.test(hostname || '')) return false;
  if (EUROPE_LIKE_ZONES.test(timeZone || '')) return false;
  if (globalPrivacyControl === true) return false;
  return true;
}

export function startGa4(measurementId = GA4_MEASUREMENT_ID, zoneOverride) {
  try {
    if (started) return true;
    if (typeof window === 'undefined' || typeof window.gtag !== 'function') return false;
    let timeZone = zoneOverride ?? '';
    if (zoneOverride === undefined) { try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* unknown zone: treated as not Europe */ } }
    if (!shouldStartGa4({ measurementId, hostname: window.location.hostname, timeZone, globalPrivacyControl: globalThis.navigator?.globalPrivacyControl })) return false;
    window.gtag('config', measurementId);
    started = true;
    return true;
  } catch { return false; }
}

// Called from trackEvent, which already limits events to our funnel list and the real sites. A no-op unless GA4 started.
export function trackGa4(name, props) {
  try {
    if (!started || typeof window.gtag !== 'function') return false;
    window.gtag('event', name, { ...(props || {}), send_to: GA4_MEASUREMENT_ID });
    return true;
  } catch { return false; }
}

export function resetGa4ForTests() { started = false; }
