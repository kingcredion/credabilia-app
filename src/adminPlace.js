// Where the operator was in the admin area: which section, which dealer's files were open, and how far down. Kept for this browser tab only, so Back
// (or a trip to Orders and back) returns to the same place instead of the top of Disputes.
const KEY = { tab: 'credabilia-admin-tab', dealer: 'credabilia-admin-dealer', scroll: 'credabilia-admin-scroll' };
const read = name => { try { return window.sessionStorage.getItem(KEY[name]); } catch { return null; } };
const write = (name, value) => { try { if (value == null || value === '') window.sessionStorage.removeItem(KEY[name]); else window.sessionStorage.setItem(KEY[name], String(value)); } catch { /* private window: it opens at the start, as before */ } };

export const adminPlace = {
  tab: () => read('tab') || 'disputes',
  setTab: tab => { if (tab !== read('tab')) write('scroll', null); write('tab', tab); },
  dealer: () => read('dealer'),
  setDealer: id => write('dealer', id),
  scroll: () => Number(read('scroll')) || 0,
  setScroll: y => write('scroll', Math.round(y) || null),
};

// Opens the phone's own Messages app with the text filled in; the operator picks or checks the recipient and presses send themselves.
export const smsLink = (phone, text) => `sms:${String(phone || '').replace(/[^+\d]/g, '')}?&body=${encodeURIComponent(text)}`;

export const INTRO_TEXT = 'Hi, this is David from Credabilia. We can list your memorabilia from your photos and handle buyer questions. Take a look: https://credabilia.com/sell-for-me';
