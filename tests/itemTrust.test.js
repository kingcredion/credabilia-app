import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('the note under the buy button says only what the Terms say, and never promises a guarantee or escrow', async () => {
  const note = await read('src/BuyAssurance.jsx'), legal = await read('src/Legal.jsx');
  const shown = note.split('export function BuyAssurance')[1];
  assert.doesNotMatch(shown, /guarantee|escrow|money[- ]back|authentic/i);
  assert.match(shown, /King's Collection: Credabilia has this item and ships it\./);
  assert.match(shown, /kings \? 'You can request a refund within 30 days of delivery\.' : 'You can request a refund from your purchase\.'/, '30 days is promised for King\'s Collection items only');
  assert.match(shown, /held through delivery or the pickup handoff and a short inspection period/);
  assert.match(shown, /trusted_dealer && Number\(item\.price_cents\) <= 100000/, 'a seller who is paid on delivery never shows an inspection period');
  assert.match(legal, /priced at \$1,000 or less, we release their payout as soon as carrier tracking confirms delivery/);
  assert.match(legal, /For King's Collection items, a buyer has 30 days from delivery to request a refund/);
  assert.match(legal, /Credabilia does not guarantee a 30-day window/);
  assert.match(legal, /the seller's payout is held for an inspection period/);
  assert.match(shown, /href="\/terms#refunds"/);
  assert.match(legal, /<h2 id="refunds">10\. Refunds, returns, and disputes<\/h2>/);
  assert.match(legal, /window\.location\.hash\.slice\(1\)/, 'the link lands on the refund section');
  assert.match(await read('src/showroom.css'), /\.legal-page h2\[id\] \{ scroll-margin-top: 100px; \}/, 'and the pinned bar at the top does not cover its heading');
});

test('it sits right under the buy button on a listing, but not on your own item or the giveaway prize', async () => {
  const app = await read('src/App.jsx');
  assert.match(app, /onBid=\{refresh\}\/>\}\{!own && !\(giveaway && selected\.id === giveaway\.listing_id\) && <BuyAssurance item=\{selected\}\/>\}/);
  assert.equal(app.split('<BuyAssurance').length - 1, 1);
});

test('on phones the name, price and buy button come before the certificate photos and King Credion\'s opinion, which stay on the page', async () => {
  const app = await read('src/App.jsx'), css = await read('src/showroom.css');
  const line = app.split('\n').find(l => l.includes('className="detail-grid item-layout"'));
  assert.ok(line);
  const proof = line.indexOf('<div className="detail-proof">');
  assert.ok(line.indexOf('<div className="detail-photo">') < proof);
  for (const evidence of ['kind="certificate"', 'kind="signature"', '<KingOpinion']) assert.ok(line.indexOf(evidence) > proof, evidence + ' is in the evidence block');
  assert.ok(line.indexOf('<div className="item-more">') > line.indexOf('<BuyAssurance'));
  const phone = css.slice(css.indexOf('/* Phones show one column'), css.indexOf('/* Phone comfort'));
  assert.match(phone, /@media \(max-width: 600px\)/);
  assert.match(phone, /\.detail-photo \{ order: 0;[\s\S]*\.item-info > \* \{ order: 1;[\s\S]*\.detail-proof \{ order: 2;[\s\S]*\.item-more \{ order: 3;/);
  assert.doesNotMatch(phone, /detail-proof[^}]*display: none/, 'the evidence is moved, never hidden');
});
