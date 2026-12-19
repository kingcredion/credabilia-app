import React from 'react';
import { createRoot } from 'react-dom/client';
import { isSellHost } from './listIntent.js';
import { inject } from '@vercel/analytics';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { startClarity } from './clarity.js';
import { startMetaPixel } from './metaPixel.js';
import { startGa4 } from './ga4.js';
import { isStaffDevice, isUncounted, markStaffDevice } from './ownTraffic.js';
import './theme.css';
import './styles.css';
import './branding.css';
import './showroom.css';

// The phone apps already block pinch zoom, so a page that iOS zooms by itself (tapping a text box) would stay stuck. Turn that off there; the website keeps normal zoom.
if (window.Capacitor?.isNativePlatform?.()) document.querySelector('meta[name="viewport"]')?.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover');

// Vercel Web Analytics: cookieless page-view counts, loaded only on the real sites (not localhost, previews or the native apps).
if (/^(www\.)?credabilia\.(com|app)$/.test(window.location.hostname)) inject({ beforeSend: event => isUncounted() ? null : event });
// Our own devices, and dealers' private links, are left out of every count (see src/ownTraffic.js).
const uncounted = isUncounted();
if (isStaffDevice()) markStaffDevice();
// Microsoft Clarity session recordings (real sites only; see src/clarity.js for who is excluded).
if (!uncounted) startClarity();
// Meta (Instagram) pixel: real sites only, off in Europe and for Global Privacy Control, and does nothing until its ID is set (see src/metaPixel.js).
if (!uncounted) startMetaPixel();
// Google Analytics 4: real sites only, off in Europe and for Global Privacy Control (see src/ga4.js).
if (!uncounted) startGa4();
const collectSpeedInsights = !uncounted && import.meta.env.PROD && /^(www\.)?credabilia\.com$/.test(window.location.hostname);

// The seller landing page (credabilia.app root and /sell) is a simple page: it loads on its own, without the ~700 KB marketplace code that every other page needs.
const isSellRoute = (isSellHost(window.location.hostname) && window.location.pathname === '/') || window.location.pathname === '/sell';
// "Two ways to sell". YouTube visitors were sent here 12/16 to 12/18 and now open the home page (vercel.json): the same light loading, with a photo picker instead of a sign-in box.
const isStartRoute = /^\/sell\/start\/?$/.test(window.location.pathname);
const Page = React.lazy(() => isStartRoute ? import('./StartPage.jsx').then(module => ({ default: module.StartPage })) : isSellRoute ? import('./SellPage.jsx').then(module => ({ default: module.SellPage })) : import('./App.jsx'));

class ErrorBoundary extends React.Component {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  render() {
    if (this.state.error) return <main className="setup"><h1>Something didn’t load.</h1><p>Please refresh to try again. Your saved data is unaffected.</p><button onClick={() => window.location.reload()}>Refresh</button></main>;
    return this.props.children;
  }
}
createRoot(document.getElementById('root')).render(<ErrorBoundary><React.Suspense fallback={isSellRoute || isStartRoute ? null : <main className="setup" role="status">Loading Credabilia…</main>}><Page /></React.Suspense>{collectSpeedInsights && <SpeedInsights />}</ErrorBoundary>);
