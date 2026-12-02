// The giveaway welcome card: a pop-up that shows the current prize and asks people to invite friends and family. This file decides WHO sees WHICH card and WHEN;
// the card itself is src/GiveawayWelcome.jsx. Nothing here talks to a server, so it can be tested on its own.
//
// The kinds:
//   first   the app's very first open, and the person has no account yet: the prize, "free to enter", and a button to join
//   share   a brand-new member (signed up in the last day, on the website or in the app), or a signed-in member's first open of the app: their invite link and a Share button
//   update  an existing member opens the app after updating it (once per version): what is new, plus the prize and the invite link
//   prize   the giveaway's prize has changed since this person last saw one (once per prize), for anyone who has not entered
// A person sees at most ONE of these pop-ups in a day: someone who just saw the first-open card and then joins is not shown a second card; the invite link is offered on the
// "You're in" screen of the entry flow they are already in (see GiveawayEnterForm). Every card is optional to act on, closes with one tap, never blocks signing in, and never says that sharing is an entry: a ticket is earned when a friend joins through
// the link and finishes Stripe setup (see docs/giveaway-and-tickets-spec.md). Sweepstakes rules still apply, so every card carries "No purchase necessary" and the rules link.

export const WELCOME_KEY = 'credabilia-welcome-v1';
export const DAY_MS = 24 * 60 * 60 * 1000;
export const NEW_MEMBER_MS = DAY_MS; // "new" means signed up in the last day
export const WELCOME_KINDS = ['first', 'share', 'update', 'prize'];
// What the "update" card says is new. Change this line for each release.
export const RELEASE_NOTE = 'New: member profiles with photos and bios, and message requests so collectors can say hello.';

export function readWelcomeState(storage) {
  try { const value = JSON.parse(storage.getItem(WELCOME_KEY)); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
export function writeWelcomeState(storage, state) { try { storage.setItem(WELCOME_KEY, JSON.stringify(state)); } catch { /* private browsing: the card may show again, nothing breaks */ } }

// Which card (if any) to show right now. `state` is what was remembered on this phone or browser.
export function chooseWelcome({ giveaway, signedIn = false, userId = null, userCreatedAt = null, entered = false, isReviewAccount = false, native = false, appVersion = null, state = {}, now = Date.now() }) {
  if (!giveaway || (giveaway.status && giveaway.status !== 'active')) return null; // nothing to give away: nothing to show
  if (isReviewAccount || state.optOut) return null; // the store reviewers' account never sees it, and "don't show again" is final
  const newMember = signedIn && !!userCreatedAt && now - Date.parse(userCreatedAt) >= 0 && now - Date.parse(userCreatedAt) < NEW_MEMBER_MS;
  const sharedAlready = Array.isArray(state.shareShownFor) && state.shareShownFor.includes(userId);

  // The first open of the app, for everyone (an existing member updating from a version that had no card counts as an update, not a first install).
  if (native && !state.firstSeen) {
    if (!signedIn) return { kind: 'first' };
    return { kind: newMember ? 'share' : 'update' };
  }
  // A brand-new member, wherever they signed up: their invite link, right when they are excited. Once per member on this device, and never straight after another card.
  if (newMember && !sharedAlready && now - (state.lastShownAt || 0) >= DAY_MS) return { kind: 'share' };

  if (entered) return null; // someone who has entered does not need to be told again
  if (now - (state.lastShownAt || 0) < DAY_MS) return null; // at most one card a day
  if (native && signedIn && state.version && appVersion && state.version !== appVersion) return { kind: 'update' };
  if (state.prizeId && giveaway.id && state.prizeId !== giveaway.id) return { kind: 'prize' };
  return null;
}

// What to remember once a card has been shown.
export function afterWelcomeShown(state, { kind, userId, appVersion, giveaway, now = Date.now() }) {
  const next = { ...state, firstSeen: state.firstSeen || now, lastShownAt: now };
  if (appVersion) next.version = appVersion;
  if (giveaway?.id) next.prizeId = giveaway.id;
  if (kind === 'share' && userId) next.shareShownFor = [...new Set([...(state.shareShownFor || []), userId])].slice(-20);
  return next;
}

// No card this time: still remember the version and the prize, so a later change to either is noticed. (The first open is only "seen" once a card is shown or declined.)
export function afterWelcomeSkipped(state, { appVersion, giveaway, native = false, now = Date.now() }) {
  const next = { ...state };
  if (appVersion && !next.version) next.version = appVersion;
  if (giveaway?.id && !next.prizeId) next.prizeId = giveaway.id;
  if (native && !next.firstSeen) next.firstSeen = now; // an app that opened with no giveaway running has still had its first open
  return next;
}

// The words on each card. `prize` is the short name ("Mike Tyson glove").
export function welcomeCopy(kind, { prize = 'signed item', signedIn = false, entered = false } = {}) {
  const invite = 'Invite friends and family with your link. Everyone who joins through it and finishes Stripe setup earns you a giveaway ticket.';
  if (kind === 'first') return { eyebrow: 'WELCOME TO CREDABILIA', title: `Win this ${prize}`, body: 'The giveaway is free to enter. Join Credabilia to get in the draw, and invite friends and family for more chances.', primary: 'join', primaryLabel: 'Join and enter', secondary: 'shareGeneric', secondaryLabel: 'Share with friends', dismissLabel: 'Maybe later' };
  if (kind === 'update') return { eyebrow: 'NEW IN THIS UPDATE', title: `Win this ${prize}`, note: RELEASE_NOTE, body: invite, primary: 'share', primaryLabel: 'Share my link', secondary: entered ? null : 'enter', secondaryLabel: 'Enter the giveaway', dismissLabel: 'Not now' };
  if (kind === 'prize') return signedIn
    ? { eyebrow: 'A NEW GIVEAWAY', title: `Win this ${prize}`, body: `A new prize just went up. ${invite}`, primary: 'share', primaryLabel: 'Share my link', secondary: 'enter', secondaryLabel: 'Enter the giveaway', dismissLabel: 'Not now' }
    : { eyebrow: 'A NEW GIVEAWAY', title: `Win this ${prize}`, body: 'A new prize just went up. Free to enter. Join Credabilia to get in the draw.', primary: 'join', primaryLabel: 'Join and enter', secondary: 'shareGeneric', secondaryLabel: 'Share with friends', dismissLabel: 'Maybe later' };
  return { eyebrow: 'WELCOME TO CREDABILIA', title: `Win this ${prize}`, body: invite, primary: 'share', primaryLabel: 'Share my link', secondary: entered ? null : 'enter', secondaryLabel: 'Enter the giveaway', dismissLabel: 'Not now' };
}

// The message that goes out with the invite link.
export const inviteMessage = prize => `I'm going for the ${prize} on Credabilia. It's free to enter. Join with my link:`;
