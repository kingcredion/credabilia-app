import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {avatarPublicUrl} from '../src/profileRules.js';

// Exercise the connected service with a local RPC double, without Vite, credentials or network.
const source = readFileSync(new URL('../src/service.js', import.meta.url), 'utf8');
const build = new Function('client', 'avatarPublicUrl', `
  const env = {VITE_SUPABASE_URL:'https://example.test', VITE_SUPABASE_PUBLISHABLE_KEY:'test'};
  const createClient = () => client, nativePushPlatform = () => null, isNativeApp = () => false;
  ${source.slice(source.indexOf('const url = import.meta.env')).replaceAll('import.meta.env', 'env').replace('export function makeService', 'function makeService')}
  return makeService();
`);

function inbox() {
  const calls = [];
  const replies = {
    list_conversations: {data: [{id: 'item', role: 'seller', last_message_at: '2026-12-01'}]},
    list_direct_threads: {data: [{id: 'dm', kind: 'direct', last_message_at: '2026-12-02'}]},
    start_direct_thread: {data: {thread_id: 'new', status: 'pending'}},
    send_direct_message: {data: {status: 'accepted', message: {id: 'sent'}}},
    send_message: {data: {id: 'item-reply'}},
  };
  let listener;
  const service = build({
    rpc(name, args) { calls.push([name, args]); return replies[name] ?? {data: []}; },
    auth: {onAuthStateChange(fn) { listener = fn; return {data: {subscription: {unsubscribe() {}}}}; }},
  }, avatarPublicUrl);
  service.onAuthChange(() => {});
  return {service, calls, replies, signOut: () => listener('SIGNED_OUT', null)};
}

test('failed and malformed refreshes retain the direct route for reads, sends and Clear', async () => {
  const {service, calls, replies} = inbox();
  const rows = await service.listConversations();
  assert.deepEqual(rows.map(row => row.id), ['dm', 'item']);
  for (const failed of [{error: {code: '503'}}, {error: {code: 'PGRST202'}}, {data: null}]) {
    replies.list_direct_threads = failed;
    await assert.rejects(service.listConversations(), /Could not load direct messages/);
  }
  await service.getMessages('dm');
  await service.markMessagesRead('dm');
  assert.deepEqual(await service.sendMessage('dm', 'Hi'), {id: 'sent'});
  await service.clearConversation('dm');
  assert.deepEqual(await service.sendMessage('item', 'Yes'), {id: 'item-reply'});
  assert.deepEqual(calls.slice(-5).map(([name]) => name), [
    'get_direct_messages', 'mark_direct_read', 'send_direct_message', 'clear_direct_thread', 'send_message',
  ]);
});

test('legacy item-only fallback is limited to a missing direct-list RPC with no known DMs', async () => {
  const {service, replies, signOut} = inbox();
  replies.list_direct_threads = {error: {code: '42501'}};
  await assert.rejects(service.listConversations(), /Could not load direct messages/);
  replies.list_direct_threads = {error: {code: 'PGRST202'}};
  assert.equal((await service.listConversations())[0].role, 'seller');
  await service.startDirectThread('peer', 'Hello');
  await assert.rejects(service.listConversations(), /Could not load direct messages/);
  signOut();
  assert.equal((await service.listConversations())[0].id, 'item');
});

test('a delayed inbox snapshot cannot change the route of a just-created direct thread', async () => {
  const {service, calls, replies} = inbox();
  let finish;
  replies.list_direct_threads = new Promise(resolve => { finish = resolve; });
  const refresh = service.listConversations();
  const started = await service.startDirectThread('peer', 'Hello');
  finish({data: []});
  await refresh;
  await service.getMessages(started.thread_id);
  assert.deepEqual(calls.at(-1), ['get_direct_messages', {p_thread: 'new'}]);
});
