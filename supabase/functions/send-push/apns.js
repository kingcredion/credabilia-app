// Sends one notification to one iPhone or iPad through Apple's push service. Apple wants a short signed token (made from the .p8 push key in the Apple
// developer account) and only accepts HTTP/2, which fetch() negotiates by itself.
import { signJwt } from './jwt.js';

const HOST = 'https://api.push.apple.com';
const BUNDLE_ID = 'com.credabilia.app';
// Apple rejects a new token more than once every 20 minutes and any token older than an hour, so one is reused for 40 minutes.
const REUSE_MS = 40 * 60 * 1000;

export function createApnsSender({ fetcher = (...args) => fetch(...args), now = () => Date.now() } = {}) {
  let cached = null;
  async function providerToken({ keyP8, keyId, teamId }) {
    const owner = teamId + '.' + keyId;
    if (cached && cached.owner === owner && now() - cached.at < REUSE_MS) return cached.jwt;
    const jwt = await signJwt({ algorithm: 'ES256', pem: keyP8, header: { kid: keyId }, claims: { iss: teamId, iat: Math.floor(now() / 1000) } });
    cached = { owner, jwt, at: now() };
    return jwt;
  }
  return async function send(token, { title, body, url }, config) {
    if (!/^[A-Fa-f0-9]{32,200}$/.test(token)) throw Object.assign(new Error('ios invalid token'), { gone: true });
    const response = await fetcher(`${HOST}/3/device/${token}`, {
      method: 'POST',
      headers: {
        authorization: 'bearer ' + await providerToken(config),
        'apns-topic': BUNDLE_ID,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      },
      // `url` sits beside `aps`: the app reads it when the notification is tapped. No badge number, so the app icon can never show a count that gets stuck.
      body: JSON.stringify({ aps: { alert: { title, body }, sound: 'default' }, url }),
    });
    if (response.ok) return;
    let reason = '';
    try { reason = String((await response.json()).reason || '').replace(/[^A-Za-z]/g, '').slice(0, 60); } catch { /* no body */ }
    // 410 and BadDeviceToken mean this phone will never accept it again (the app was removed, or the token is spent), so it is forgotten.
    throw Object.assign(new Error(`ios ${response.status} ${reason}`.trim()), { gone: response.status === 410 || reason === 'BadDeviceToken' });
  };
}
