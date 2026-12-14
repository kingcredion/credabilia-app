import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bestModelFetcher, BEST_MODEL } from '../supabase/functions/analyze-signature/bestModel.js';

const URL_RESPONSES = 'https://api.openai.com/v1/responses';
const answer = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{}' }] }] };
const request = { method: 'POST', body: JSON.stringify({ model: 'everyday-model', max_output_tokens: 400, input: [] }) };
const quiet = { log() {}, warn() {} };
function run(replies, env = () => undefined) {
  const sent = [];
  const fetcher = async (url, init) => { sent.push(JSON.parse(init.body)); const next = replies.shift(); if (next instanceof Error) throw next; return next; };
  return { sent, ask: () => bestModelFetcher({ env, fetcher, log: quiet })(URL_RESPONSES, { ...request }) };
}

test('the better model is asked first, with light thinking and room to answer', async () => {
  const w = run([Response.json(answer)]);
  assert.deepEqual(await (await w.ask()).json(), answer);
  assert.equal(w.sent.length, 1);
  assert.equal(w.sent[0].model, BEST_MODEL);
  assert.deepEqual(w.sent[0].reasoning, { effort: 'low' });
  assert.equal(w.sent[0].max_output_tokens, 4400);
});

test('if it is refused, errors, times out or gives no answer, the everyday model answers exactly as before', async () => {
  for (const bad of [new Response('no access', { status: 404 }), new Error('timeout'), Response.json({ status: 'incomplete', output: [] })]) {
    const w = run([bad, Response.json(answer)]);
    assert.equal((await w.ask()).status, 200);
    assert.equal(w.sent.length, 2);
    assert.deepEqual(w.sent[1], JSON.parse(request.body));
  }
});

test('the model can be changed with a setting, and every AI feature carries the same file and uses it', async () => {
  const w = run([Response.json(answer)], name => name === 'BEST_AI_MODEL' ? 'another-model' : undefined);
  await w.ask(); assert.equal(w.sent[0].model, 'another-model');
  const read = async path => (await readFile(new URL('../supabase/functions/' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const shared = await read('analyze-signature/bestModel.js');
  for (const fn of ['analyze-signature', 'draft-listing', 'extract-certificate', 'check-listing-fit', 'generate-trivia', 'support-chat']) {
    assert.equal(await read(fn + '/bestModel.js'), shared, fn);
    assert.match(await read(fn + '/index.ts'), /fetcher: bestModelFetcher\(\{ env \}\)/, fn);
  }
});
