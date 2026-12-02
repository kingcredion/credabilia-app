import React, { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

// On the Messages screen in the iPhone and Android apps: offers notifications where a member can see why they would want them. The phone's own
// permission box only appears after the button is pressed. Nothing shows on the website, once alerts are on, when the phone has them switched off,
// or after "Not now". They can always be changed in Account, under Notifications.
const DISMISSED = 'credabilia-phone-alerts-dismissed';
const wasDismissed = () => { try { return localStorage.getItem(DISMISSED) === '1'; } catch { return false; } };

export function PhoneAlertsPrompt({ service, userId }) {
  const [offer, setOffer] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    let alive = true; setOffer(false);
    if (wasDismissed()) return;
    service.pushSubscriptionStatus().then(status => { if (alive) setOffer(!!(status.native && status.supported && !status.subscribed && !status.blocked)); }).catch(() => {});
    return () => { alive = false; };
  }, [userId]);
  if (!offer) return null;
  async function turnOn() {
    setBusy(true); setError('');
    try { await service.enableNotifications(); setOffer(false); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  function notNow() { try { localStorage.setItem(DISMISSED, '1'); } catch { /* it will offer again */ } setOffer(false); }
  return <div className="phone-alerts" role="region" aria-label="Notifications">
    <Bell size={20} aria-hidden="true"/>
    <div>
      <strong>Know when someone replies</strong>
      <p>Get a notification on this phone for messages, sales, shipping, bids and refunds.</p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="phone-alerts-actions">
        <button type="button" className="primary" onClick={turnOn} disabled={busy}>{busy ? 'Turning on…' : 'Turn on notifications'}</button>
        <button type="button" className="text-button" onClick={notNow} disabled={busy}>Not now</button>
      </div>
    </div>
  </div>;
}
