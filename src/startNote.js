import { LIST_INTENT_KEY } from './listIntent.js';

// What to open once someone from /sell/start is signed in. Both notes are ones App.jsx already understands: the listing form, or the Managed page.
export const JOIN_MANAGED_KEY = 'credabilia-join-handled';
export function leaveNote(kind, win = window) {
  try {
    if (kind === 'list') win.localStorage.setItem(LIST_INTENT_KEY, String(Date.now()));
    else win.sessionStorage.setItem(JOIN_MANAGED_KEY, '1');
  } catch { /* private window: they tap again after signing in */ }
}
