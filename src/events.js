import { track } from '@vercel/analytics';
import { trackMeta } from './metaPixel.js';
import { trackGa4 } from './ga4.js';
import { isUncounted } from './ownTraffic.js';

// Funnel events for Vercel Web Analytics (and Microsoft Clarity, the Meta pixel and Google Analytics 4, when they are running), so we can see where people drop off:
// sign_up, listing_published, payout_setup_started, request_to_buy, and two from /sell/start (a photo picked, then the "where should we save it" step). Real sites only, never localhost, previews or the native apps.
// Properties are plain labels (a category, a sale type, a sign-in provider). Never an email, a name, a price or an id.
// sign_up is reported from trackSignUpIfNew in analytics.js, which already decides who is a new member.
export const FUNNEL_EVENTS = ['sign_up', 'listing_published', 'payout_setup_started', 'request_to_buy', 'start_photo_added', 'start_save_step'];
const REAL_SITE = /^(www\.)?credabilia\.(com|app)$/;

export function trackEvent(name, props) {
  try {
    if (!FUNNEL_EVENTS.includes(name)) return false;
    if (typeof window === 'undefined' || !REAL_SITE.test(window.location.hostname) || isUncounted()) return false;
    track(name, props);
    if (typeof window.clarity === 'function') window.clarity('event', name);
    trackMeta(name);
    trackGa4(name, props);
    return true;
  } catch { return false; }
}
