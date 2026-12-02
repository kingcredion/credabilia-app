import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createDemoService, DEMO_ACCOUNTS} from '../src/demo.js';
import {messageProblem, hasContactInfo, MESSAGE_RULES_NOTE, DM_SETTINGS, FIRST_MESSAGE_MAX} from '../src/profileRules.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const [ALEX, JORDAN] = DEMO_ACCOUNTS;

function demo() {
  const values = new Map();
  return createDemoService({getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)});
}

test('direct messages in the practice preview follow the same rules as the connected app', async () => {
  const service = demo();
  await service.signIn(ALEX.id);
  await assert.rejects(service.startDirectThread(ALEX.id, 'hello me'), /cannot message yourself/);
  await assert.rejects(service.startDirectThread(JORDAN.id, 'text me on 702 555 0123'), /keep links, emails, phone numbers/);
  await assert.rejects(service.startDirectThread(JORDAN.id, ''), /between 1 and 500/);
  const request = await service.startDirectThread(JORDAN.id, 'Hi Jordan, love your pennants.');
  assert.equal(request.status, 'pending');
  const mine = (await service.listConversations()).find(c => c.id === request.thread_id);
  assert.deepEqual([mine.kind, mine.status, mine.incoming, mine.counterparty_id], ['direct', 'pending', false, JORDAN.id]);
  await assert.rejects(service.sendMessage(request.thread_id, 'Are you there?'), /Waiting for them to accept/);
  await service.signOut(); await service.signIn(JORDAN.id);
  const theirs = (await service.listConversations()).find(c => c.id === request.thread_id);
  assert.deepEqual([theirs.status, theirs.incoming, theirs.unread], ['pending', true, true]);
  await assert.rejects(service.respondDirectRequest(request.thread_id + 'x', true), /not found/);
  assert.equal(await service.respondDirectRequest(request.thread_id, true), 'accepted');
  await service.sendMessage(request.thread_id, 'Thanks! Happy to chat.');
  await service.signOut(); await service.signIn(ALEX.id);
  await service.sendMessage(request.thread_id, 'Great.'); // now allowed
  assert.equal((await service.getMessages(request.thread_id)).length, 3);
  // declining: gone for the decliner and the sender cannot try again
  await service.signOut(); await service.signIn(JORDAN.id);
  const other = demo(); await other.signIn(JORDAN.id);
  const fresh = await other.startDirectThread(ALEX.id, 'A second thread in a fresh preview');
  await other.signOut(); await other.signIn(ALEX.id);
  assert.equal(await other.respondDirectRequest(fresh.thread_id, false), 'declined');
  assert.ok(!(await other.listConversations()).some(c => c.id === fresh.thread_id));
  await other.signOut(); await other.signIn(JORDAN.id);
  await assert.rejects(other.startDirectThread(ALEX.id, 'Please?'), /not accepting messages from you/);
  // who can message me
  await service.setDmSetting('nobody');
  await service.signOut(); await service.signIn(ALEX.id);
  await service.setDmSetting('traded');
  await assert.rejects(service.setDmSetting('whenever'), /Choose who can message you/);
});

test('the message rule is the same as the bio rule and tells people why', () => {
  assert.equal(messageProblem('Collecting since 1986. Love the 1991-92 sets.'), null);
  for (const text of ['see www.example.com', 'bob@example.org', 'call 702 555 0123', 'add me @bobcards', 'pay by venmo']) assert.equal(messageProblem(text), MESSAGE_RULES_NOTE, text);
  assert.ok(hasContactInfo('find me on Instagram'));
  assert.equal(FIRST_MESSAGE_MAX, 500);
  assert.deepEqual(DM_SETTINGS.map(option => option.value), ['everyone', 'traded', 'nobody']);
});

test('the app shows requests, locks the composer while waiting, and has a Message button and a privacy setting', () => {
  const app = read('../src/App.jsx'), thread = read('../src/MessageThread.jsx'), service = read('../src/service.js'), css = read('../src/styles.css');
  for (const piece of ['function DirectRequestBar', 'function MessageMemberButton', 'function MessagePrivacy', 'function directLockedNote', 'respondDirectRequest(thread.id, accept)', 'Decline and block', 'Message request', 'Waiting for a reply'])
    assert.ok(app.includes(piece), piece);
  assert.ok(app.includes('<MessageMemberButton store={store} onStarted={openDirectThread}/>'), 'on every other member\'s profile');
  assert.ok(app.includes('<MessagePrivacy key={profile?.dm_setting'), 'Account > Privacy');
  assert.ok(app.includes("selected.kind === 'direct' && selected.counterparty_id") && app.includes('targetType="user" targetId={selected.counterparty_id}'), 'report and block inside a direct conversation');
  assert.ok(thread.includes('locked ? <p className="field-note dm-locked"'), 'nothing to type while waiting for them to accept');
  // the live service keeps the two kinds of conversation apart in the database and together in the app
  for (const rpc of ['start_direct_thread', 'send_direct_message', 'get_direct_messages', 'mark_direct_read', 'clear_direct_thread', 'respond_direct_request', 'list_direct_threads', 'set_dm_setting']) assert.ok(service.includes("'" + rpc + "'"), rpc);
  assert.ok(service.includes('directIds.has(conversationId)'));
  assert.ok(css.includes('.dm-request-actions') && css.includes('.dm-settings'));
});
