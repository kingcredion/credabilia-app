// Sends one notification to one Android phone through Firebase Cloud Messaging. It signs in with the Firebase project's service account (the JSON file
// from the Firebase console), which gives a one-hour access token.
import { signJwt } from './jwt.js';

// Fixed addresses: the service account file is never allowed to say where the sign-in is sent.
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export function createFcmSender({ fetcher = (...args) => fetch(...args), now = () => Date.now() } = {}) {
  let cached = null;
  async function accessToken(account) {
    if (cached && cached.owner === account.client_email && now() < cached.expires) return cached.token;
    const issued = Math.floor(now() / 1000);
    const assertion = await signJwt({ algorithm: 'RS256', pem: account.private_key, claims: { iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: issued, exp: issued + 3600 } });
    const response = await fetcher(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
    });
    if (!response.ok) throw new Error('android sign-in ' + response.status);
    const data = await response.json();
    cached = { owner: account.client_email, token: data.access_token, expires: now() + 50 * 60 * 1000 };
    return cached.token;
  }
  return async function send(token, { title, body, url }, { serviceAccount }) {
    let account;
    try { account = JSON.parse(serviceAccount); } catch { throw new Error('android service account is not valid JSON'); }
    const response = await fetcher(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(account.project_id)}/messages:send`, {
      method: 'POST',
      headers: { authorization: 'Bearer ' + await accessToken(account), 'content-type': 'application/json' },
      // `data.url` is what the app reads when the notification is tapped.
      body: JSON.stringify({ message: { token, notification: { title, body }, data: { url }, android: { priority: 'HIGH' } } }),
    });
    if (response.ok) return;
    let code = '';
    try { const data = await response.json(); code = String(data.error?.details?.find(d => d.errorCode)?.errorCode || data.error?.status || '').replace(/[^A-Z_]/g, '').slice(0, 60); } catch { /* no body */ }
    throw Object.assign(new Error(`android ${response.status} ${code}`.trim()), { gone: code === 'UNREGISTERED' });
  };
}
