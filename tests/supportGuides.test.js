import test from 'node:test';
import assert from 'node:assert/strict';
import { guidesIn, guideText, guideLoader } from '../supabase/functions/support-chat/guideFacts.js';
import { createHandler } from '../supabase/functions/support-chat/handler.js';
import { SIGNERS } from './signers.js';

const names = text => guidesIn(text, SIGNERS).map(g => g.slug);
const guideTable = log => ({ select: cols => { const q = { order: () => q, limit: async () => ({ data: SIGNERS.map(({ slug, name, match }) => ({ slug, name, match })) }), in: async (_, slugs) => { log?.push(slugs); return { data: SIGNERS.filter(s => slugs.includes(s.slug)).map(guide => ({ guide })) }; } }; return q; } });

test('the bot finds the person a member asks about, and nobody when nobody is named', () => {
  assert.deepEqual(names("How much is a Tom Glavine signed baseball worth?"), ['tom-glavine']);
  assert.deepEqual(names("what's Pelé's autograph worth"), ['pele']);
  assert.deepEqual(names('is my mantle ball real'), ['mickey-mantle']);
  assert.deepEqual(names('shaquille oneal signed shoe'), ['shaquille-oneal']);
  assert.deepEqual(names('I have a Beatles album signed by all four'), ['the-beatles']);
  assert.deepEqual(names('griffey rookie card value'), ['ken-griffey-jr']);
  assert.deepEqual(names('signed bruce lee photo').sort(), ['bruce-lee']);
  assert.ok(names('signed jackson jersey').length > 1, 'several people share the name: the bot sees each and can ask');
  for (const text of ['Where is my order?', 'how do I get paid', 'how do credibility scores work', 'did my king size box ship', '', 'hello']) assert.deepEqual(names(text), [], text);
  // Every guide can be found by its own name, and its text stays a sensible size.
  for (const s of SIGNERS) { assert.ok(names(`what is a ${s.name} autograph worth`).includes(s.slug), s.slug); assert.ok(guideText(s).length < 12000, `${s.slug} ${guideText(s).length}`); }
});

test('the text the bot gets holds only what the guide says, with every price beside its item', () => {
  const s = SIGNERS.find(x => x.slug === 'tom-glavine'), text = guideText(s);
  assert.match(text, /credabilia\.com\/autograph\/tom-glavine/);
  for (const x of s.sales.slice(0, 24)) assert.ok(text.includes(`- ${x.price}: ${x.item.slice(0, 60)}`), x.item);
  assert.ok(!/undefined|null|\[object/.test(text));
});

test('a follow-up question keeps the person, guides are read only when named, and a failure leaves the bot working', async () => {
  const asked = [], load = guideLoader({ log: { warn() {} } }), client = { from: () => guideTable(asked) };
  assert.match(await load(client, ['and what about his jersey?', 'how much is a Tom Glavine autograph?']), /GUIDE: Tom Glavine/);
  assert.deepEqual(asked, [['tom-glavine']]);
  assert.match(await load(client, ['where is my order?']), /did not name anyone/);
  assert.equal(asked.length, 1);
  assert.equal(await guideLoader({ log: { warn() {} } })({ from: () => { throw new Error('down'); } }, ['Tom Glavine autograph']), '');
});

test('the chat sends the guide with its rules after it: past sales only, no value for their item, no real or fake', async () => {
  let sent;
  const rpc = async (name, args) => ({ data: { get_support_messages: [], my_purchases: [], my_sales: [], my_credit_balance: 0 }[name] ?? { id: 'a', body: args?.p_body }, error: null });
  const handler = createHandler({ env: () => 'x', createClient: () => ({ auth: { getUser: async () => ({ data: { user: { id: 'u' } } }) }, rpc, from: () => guideTable() }),
    fetcher: async (_, options) => { sent = JSON.parse(options.body); return { ok: true, json: async () => ({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }) }; } });
  const res = await handler(new Request('http://x', { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ body: 'What is a Tom Glavine signed ball worth?' }) }));
  assert.equal(res.status, 200);
  const guide = sent.instructions.indexOf('GUIDE: Tom Glavine'), rules = sent.instructions.indexOf('Autograph prices and checks:');
  assert.ok(guide > 0 && rules > guide);
  assert.match(sent.instructions, /past sales and not an appraisal/); assert.match(sent.instructions, /Never put a value on the member's own item/); assert.match(sent.instructions, /Never give a price from memory/);
});
