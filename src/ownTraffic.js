// Keeps our own visits out of the visitor numbers. A device is marked the first time a staff account signs in on it, and stays marked after signing
// out, so the founder's signed-out browsing is not counted either. Everything that counts visitors asks isStaffDevice() first.
export const STAFF_DEVICE_KEY = 'credabilia-staff-device';

export function isStaffDevice(win = globalThis.window) {
  try { return win.localStorage.getItem(STAFF_DEVICE_KEY) === '1'; } catch { return false; }
}

// A dealer's personal links (/dealer/upload/<key>, /dealer/prices/<key> and so on) work like a key, so their addresses are never sent to any visitor counter.
export function isPrivatePage(win = globalThis.window) {
  try { return /^\/dealer(\/|$)/i.test(win.location.pathname); } catch { return false; }
}

// Nothing is counted on our own devices or on a private page.
export const isUncounted = (win = globalThis.window) => isStaffDevice(win) || isPrivatePage(win);

// Also switches off what is already running on this page.
export function markStaffDevice(win = globalThis.window) {
  try { win.localStorage.setItem(STAFF_DEVICE_KEY, '1'); } catch { /* private window: counted, as before */ }
  try {
    win['ga-disable-G-3C0ZC2GYKZ'] = true;
    if (typeof win.clarity === 'function') win.clarity('stop');
  } catch { /* a blocked script has nothing to stop */ }
}
