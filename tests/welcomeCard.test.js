import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DAY_MS, NEW_MEMBER_MS, RELEASE_NOTE, afterWelcomeShown, afterWelcomeSkipped, chooseWelcome, inviteMessage, readWelcomeState, welcomeCopy, writeWelcomeState, WELCOME_KEY} from '../src/welcomeCard.js';
import {shareInvite} from '../src/shareInvite.js';

const NOW = Date.parse('2026-12-03T12:00:00Z');
const giveaway = {id: 'g1', status: 'active', listing_id: 'x', me: {entered: false}};
const base = {giveaway, now: NOW};
const hoursAgo = hours => new Date(NOW - hours * 3600000).toISOString();

test('the app\'s first open: a card for everyone, whether or not they have an account', () => {
  assert.deepEqual(chooseWelcome({...base, native: true}), {kind: 'first'}, 'no account yet: the prize and a Join button');
  assert.deepEqual(chooseWelcome({...base, native: true, signedIn: true, userId: 'u1', userCreatedAt: hoursAgo(2)}), {kind: 'share'}, 'a brand-new member: their invite link');
  assert.deepEqual(chooseWelcome({...base, native: true, signedIn: true, userId: 'u1', userCreatedAt: hoursAgo(24 * 200)}), {kind: 'update'}, 'an existing member updating gets the update card');
  // the same first open once it has been seen: nothing, until something changes
  const seen = {firstSeen: NOW - 5 * DAY_MS, version: '1.0.5', prizeId: 'g1', lastShownAt: NOW - 5 * DAY_MS};
  assert.equal(chooseWelcome({...base, native: true, appVersion: '1.0.5', state: seen}), null);
});

test('a person sees at most one pop-up: joining straight after the first-open card does not bring a second one', () => {
  const afterFirst = afterWelcomeShown({}, {kind: 'first', giveaway, now: NOW - 10 * 60000}); // the first-open card, ten minutes ago
  const joined = {...base, native: true, signedIn: true, userId: 'u9', userCreatedAt: hoursAgo(0.1), state: afterFirst};
  assert.equal(chooseWelcome(joined), null, "no second card: the invite link is offered on the 'You're in' screen instead");
  assert.deepEqual(chooseWelcome({...joined, now: NOW + 2 * DAY_MS, userCreatedAt: new Date(NOW + 2 * DAY_MS - 3600000).toISOString()}), {kind: 'share'}, 'a day later, a new member still gets their link once');
});

test('a website visitor does not get the first-open card, but a brand-new member gets their invite link once', () => {
  assert.equal(chooseWelcome({...base, native: false}), null, 'a first visit to the website is left alone');
  const fresh = {...base, signedIn: true, userId: 'u1', userCreatedAt: hoursAgo(1)};
  assert.deepEqual(chooseWelcome(fresh), {kind: 'share'});
  const state = afterWelcomeShown({}, {kind: 'share', userId: 'u1', giveaway, now: NOW});
  assert.equal(chooseWelcome({...fresh, state}), null, 'once per member on this device');
  assert.equal(chooseWelcome({...fresh, userId: 'u2', state}), null, 'not straight after another card');
  const later = NOW + 2 * DAY_MS;
  assert.deepEqual(chooseWelcome({...fresh, userId: 'u2', state, now: later, userCreatedAt: new Date(later - 3600000).toISOString()}), {kind: 'share'}, 'a different new member on the same device gets theirs later');
  assert.equal(chooseWelcome({...base, signedIn: true, userId: 'u3', userCreatedAt: hoursAgo(24 * 3)}), null, 'a member from last week is not new');
  assert.ok(NEW_MEMBER_MS === DAY_MS);
});

test('updates and new prizes: once, only for people who have not entered, at most one card a day', () => {
  const seen = {firstSeen: NOW - 9 * DAY_MS, version: '1.0.4', prizeId: 'g1', lastShownAt: NOW - 5 * DAY_MS};
  const member = {...base, native: true, signedIn: true, userId: 'u1', userCreatedAt: hoursAgo(24 * 60), appVersion: '1.0.5', state: seen};
  assert.deepEqual(chooseWelcome(member), {kind: 'update'}, 'a new version of the app');
  const after = afterWelcomeShown(seen, {kind: 'update', userId: 'u1', appVersion: '1.0.5', giveaway, now: NOW});
  assert.equal(after.version, '1.0.5');
  assert.equal(chooseWelcome({...member, state: after, now: NOW + 2 * DAY_MS}), null, 'the same version never shows it twice');
  assert.equal(chooseWelcome({...member, entered: true}), null, 'someone who has entered is not nudged');
  assert.equal(chooseWelcome({...member, state: {...seen, lastShownAt: NOW - 3 * 3600000}}), null, 'not twice in a day');
  // a new prize (the giveaway switched)
  const nextPrize = {...giveaway, id: 'g2'};
  assert.deepEqual(chooseWelcome({...base, giveaway: nextPrize, state: {...seen, version: '1.0.5'}, native: true, appVersion: '1.0.5', signedIn: true, userId: 'u1', userCreatedAt: hoursAgo(24 * 60)}), {kind: 'prize'});
  assert.deepEqual(chooseWelcome({...base, giveaway: nextPrize, state: seen}), {kind: 'prize'}, 'on the website too, for anyone who saw the old prize');
  const seenNew = afterWelcomeShown(seen, {kind: 'prize', giveaway: nextPrize, now: NOW});
  assert.equal(chooseWelcome({...base, giveaway: nextPrize, state: seenNew, now: NOW + 2 * DAY_MS}), null, 'once per prize');
});

test('never when there is nothing to give away, for the reviewers\' account, or after "don\'t show this again"', () => {
  assert.equal(chooseWelcome({now: NOW, native: true, giveaway: null}), null);
  assert.equal(chooseWelcome({now: NOW, native: true, giveaway: {id: 'g', status: 'ended'}}), null);
  assert.equal(chooseWelcome({...base, native: true, signedIn: true, userId: 'r', isReviewAccount: true, userCreatedAt: hoursAgo(1)}), null);
  assert.equal(chooseWelcome({...base, native: true, state: {optOut: true}}), null);
});

test('what is remembered: the first open is seen once a card is shown or skipped, and the version and prize are always recorded', () => {
  const skipped = afterWelcomeSkipped({}, {appVersion: '1.0.5', giveaway, native: true, now: NOW});
  assert.deepEqual([skipped.version, skipped.prizeId, skipped.firstSeen], ['1.0.5', 'g1', NOW]);
  assert.equal(afterWelcomeSkipped({}, {giveaway, native: false, now: NOW}).firstSeen, undefined, 'a website visit is not an app first open');
  assert.deepEqual(afterWelcomeSkipped({version: '1.0.4', prizeId: 'g0', firstSeen: 1}, {appVersion: '1.0.5', giveaway, native: true}).version, '1.0.4', 'an older remembered version is kept so the change can be noticed');
  const shown = afterWelcomeShown({}, {kind: 'first', appVersion: '1.0.5', giveaway, now: NOW});
  assert.deepEqual([shown.firstSeen, shown.lastShownAt, shown.version, shown.prizeId], [NOW, NOW, '1.0.5', 'g1']);
  // storage that is empty, broken or full never throws
  assert.deepEqual(readWelcomeState({getItem: () => 'not json'}), {});
  assert.deepEqual(readWelcomeState({getItem: () => '[1]'}), {});
  assert.doesNotThrow(() => writeWelcomeState({setItem: () => { throw new Error('full'); }}, {a: 1}));
  const values = new Map(); const storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)};
  writeWelcomeState(storage, {firstSeen: 5}); assert.deepEqual(readWelcomeState(storage), {firstSeen: 5}); assert.ok(values.has(WELCOME_KEY));
});

test('the words never say that sharing is an entry, always say what earns a ticket, and the update card carries the release note', () => {
  for (const kind of ['first', 'share', 'update', 'prize']) for (const signedIn of [true, false]) {
    const copy = welcomeCopy(kind, {prize: 'Mike Tyson glove', signedIn});
    const words = [copy.eyebrow, copy.title, copy.body, copy.note, copy.primaryLabel, copy.secondaryLabel].join(' ');
    assert.doesNotMatch(words, /share (to|for) (enter|win|a chance)|chance to win|for sharing/i, kind);
    assert.match(copy.title, /Win this Mike Tyson glove/);
  }
  assert.match(welcomeCopy('share').body, /joins through it and finishes Stripe setup earns you a giveaway ticket/);
  assert.equal(welcomeCopy('update').note, RELEASE_NOTE);
  assert.equal(welcomeCopy('first').primary, 'join'); assert.equal(welcomeCopy('share').primary, 'share');
  assert.equal(welcomeCopy('first').secondary, 'shareGeneric', 'someone with no account can still share the giveaway');
  assert.equal(welcomeCopy('prize', {signedIn: false}).secondary, 'shareGeneric');
  assert.equal(welcomeCopy('update', {entered: true}).secondary, null, 'no "enter" button for someone who has entered');
  assert.equal(welcomeCopy('prize', {signedIn: false}).primary, 'join'); assert.equal(welcomeCopy('prize', {signedIn: true}).primary, 'share');
  assert.match(inviteMessage('Mike Tyson glove'), /free to enter/i);
});

test('sharing: the phone\'s share sheet in the apps, the browser\'s where it has one, otherwise the link is copied; closing the sheet is not an error', async () => {
  const payload = {title: 'T', text: 'Join', url: 'https://credabilia.com/x'};
  const calls = [];
  assert.equal(await shareInvite(payload, {native: true, loadSharePlugin: async () => ({Share: {share: async args => { calls.push(args); }}})}), 'shared');
  assert.deepEqual(calls[0], {...payload, dialogTitle: 'T'});
  assert.equal(await shareInvite(payload, {nav: {share: async () => {}}}), 'shared');
  const copied = []; assert.equal(await shareInvite(payload, {nav: {clipboard: {writeText: async text => { copied.push(text); }}}}), 'copied'); assert.equal(copied[0], 'Join https://credabilia.com/x');
  assert.equal(await shareInvite(payload, {nav: {share: async () => { throw Object.assign(new Error('Share canceled'), {name: 'AbortError'}); }}}), 'cancelled');
  assert.equal(await shareInvite(payload, {native: true, loadSharePlugin: async () => ({Share: {share: async () => { throw new Error('Share canceled'); }}})}), 'cancelled');
  assert.equal(await shareInvite(payload, {nav: {clipboard: {writeText: async () => { throw new Error('denied'); }}}}), 'failed');
  assert.equal(await shareInvite(payload, {native: true, loadSharePlugin: async () => { throw new Error('plugin missing'); }, nav: {clipboard: {writeText: async () => {}}}}), 'copied', 'a missing plugin falls back to copying');
});

test('the card is wired in: it waits for the page, never opens over another pop-up, and the share plugin is installed', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8'), pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')), card = readFileSync(new URL('../src/GiveawayWelcome.jsx', import.meta.url), 'utf8');
  assert.ok(app.includes('if (welcome || legalPage || soldPreview || !authReady || loading || modal || listHandoff || !giveaway || appVersion === undefined) return;'));
  assert.ok(app.includes("isReviewAccount: session?.user?.email === APP_REVIEW_EMAIL"), 'the reviewers\' account never sees it');
  assert.ok(app.includes("import.meta.env.DEV ? new URLSearchParams(window.location.search).get('welcome') : null"), 'the design-check switch exists in development builds only');
  assert.ok(app.includes('<Modal className="welcome-dialog"'));
  assert.ok(pkg.dependencies['@capacitor/share'], 'the phone share sheet');
  for (const piece of ['GIVEAWAY_REQUIREMENT', 'Official rules', "Don't show this again", 'PrizeCutout']) assert.ok(card.includes(piece), piece);
});

test('the prize sits straight on the pop-up with no box behind it, and the card is sized to the screen so it does not scroll', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.welcome-prize\{[^}]*background:none;border:0;box-shadow:none/, 'no card behind the picture');
  assert.match(css, /dialog\.welcome-dialog\{[^}]*max-height:calc\(100dvh - 24px\)/, 'never taller than the screen');
  assert.match(css, /\.welcome-dialog \.dialog-header h2\{position:absolute;width:1px/, 'the title is read aloud but takes no room');
  assert.match(css, /@media\(max-height:740px\)\{[^}]*giveaway-ribbon\{display:none\}/, 'short screens drop the ribbon and shrink the picture');
});

test('the "You\'re in" screen carries a Share my link button, and the first card can share the giveaway before an account exists', () => {
  const giveawayJsx = readFileSync(new URL('../src/Giveaway.jsx', import.meta.url), 'utf8'), app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  assert.ok(giveawayJsx.includes('onShare && <button type="button" className="primary giveaway-share" onClick={share}><Share2 size={17}/> Share my link</button>'));
  assert.ok(giveawayJsx.includes('Invite friends and family: everyone who joins through your link and finishes Stripe setup earns you a ticket.'), 'says what earns a ticket');
  assert.ok(app.includes("onShare={() => shareLinkNow(false)}"), 'wired to the member\'s own link');
  assert.ok(app.includes("publicOrigin() + '/?giveaway=1'"), 'a friend who opens the generic link lands on the giveaway entry');
});
