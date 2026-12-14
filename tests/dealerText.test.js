import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../supabase/functions/dealer-text/handler.js';

const ID = '11111111-2222-3333-4444-555555555555';
const ENV = { SUPABASE_URL: 'https://db.example', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', SMS_TRIGGER_SECRET: 'sms-secret' };

// A stand-in database: one sale, the dealer's contact phone, the phone on their account, and a label link.
function setup({ operator = true, contactPhone = '(702) 555-0142', accountPhone = null, labelError = null, sms = { status: 200, body: { sent: 1 } } } = {}) {
  const calls = [], rpcs = [];
  const rows = { purchases: { id: ID, seller_id: 'dealer-1', listings: { title: 'Signed helmet' } }, dealer_profiles: { contact_phone: contactPhone }, profiles: { phone_number: accountPhone } };
  const from = table => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: rows[table] }) }) }) });
  const createClient = (url, key) => key === 'anon'
    ? { auth: { getUser: async () => ({ data: { user: { id: 'op' } } }) }, rpc: async () => ({ data: operator }) }
    : { from, rpc: async (name, args) => { rpcs.push({ name, args }); return labelError ? { error: { message: labelError } } : { data: { label_page_url: 'https://credabilia.com/dealer/label/abc' } }; } };
  const fetcher = async (url, init) => { calls.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return Response.json(sms.body, { status: sms.status }); };
  const handler = createHandler({ createClient, env: name => ENV[name], fetcher });
  const run = async body => { const r = await handler(new Request('https://fn.example', { method: 'POST', headers: { Authorization: 'Bearer user', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
  return { run, calls, rpcs };
}
const text = { action: 'text_label', purchase_id: ID };

test('the label link is texted to the number on the dealer account, through our own sender, without emailing again', async () => {
  const w = setup();
  const r = await w.run({ ...text, phone: '+19999999999' });
  assert.equal(r.status, 200);
  assert.equal(r.body.sent, true);
  assert.equal(w.calls.length, 1);
  assert.equal(w.calls[0].url, 'https://db.example/functions/v1/send-sms');
  assert.equal(w.calls[0].headers['x-sms-secret'], 'sms-secret');
  assert.equal(w.calls[0].body.phone, '(702) 555-0142', 'the number comes from the account, never from the browser');
  assert.match(w.calls[0].body.body, /^Credabilia: "Signed helmet" sold\..*https:\/\/credabilia\.com\/dealer\/label\/abc Reply STOP to opt out\.$/);
  assert.deepEqual(w.rpcs[0], { name: 'issue_dealer_label_link', args: { p_purchase: ID, p_notify: false } });
});

test('the phone on the account is used when there is no contact phone', async () => {
  const w = setup({ contactPhone: null, accountPhone: '+17025550199' });
  assert.equal((await w.run(text)).status, 200);
  assert.equal(w.calls[0].body.phone, '+17025550199');
});

test('nothing is sent without a phone, without a label, or for anyone but an operator', async () => {
  for (const [options, status] of [[{ contactPhone: '555' }, 400], [{ labelError: 'Buy the label first.' }, 400], [{ operator: false }, 403]]) {
    const w = setup(options);
    assert.equal((await w.run(text)).status, status, JSON.stringify(options));
    assert.equal(w.calls.length, 0);
  }
});

test('a text that does not go out is reported, not claimed as sent', async () => {
  const failed = await setup({ sms: { status: 503, body: { error: 'x', detail: 'Twilio send failed' } } }).run(text);
  assert.equal(failed.status, 502);
  assert.match(failed.body.error, /did not send/);
  assert.match((await setup({ sms: { status: 503, body: { detail: 'code 21610' } } }).run(text)).body.error, /replied STOP/);
  assert.equal((await setup({ sms: { status: 200, body: { sent: 0 } } }).run(text)).status, 502);
});
