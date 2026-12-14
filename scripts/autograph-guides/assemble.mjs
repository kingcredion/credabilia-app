// Checks every researched guide in ./guides against the site's rules and writes the good ones into a batch file.
// Usage: node assemble.mjs <batch number>   (writes src/signerGuidesBatch<n>.js; then add it to SIGNERS in src/signerGuides.js).
// Each JSON also needs "group": "Sports", "Music" or "Movies and TV" (and "band": true for a group act).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';

const dir = new URL('./guides/', import.meta.url);
const good = [], bad = [];
const https = u => typeof u === 'string' && u.startsWith('https://');
for (const file of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const problems = [];
  let s;
  try { s = JSON.parse(readFileSync(new URL(file, dir), 'utf8')); } catch (e) { bad.push([file, ['does not parse']]); continue; }
  for (const key of ['slug', 'name', 'who', 'whoUrl', 'summary', 'teaser', 'description', 'reviewed', 'wikipedia']) if (!s[key]) problems.push('missing ' + key);
  for (const [key, min] of [['match', 1], ['sales', 8], ['rarity', 4], ['factors', 4], ['checks', 4], ['caveats', 2]]) if (!(s[key]?.length >= min)) problems.push(key + ' below ' + min);
  s.ranges ||= []; s.issuers ||= []; s.titles ||= {};
  for (const x of s.sales || []) if (!x.item || !x.when || !String(x.price).startsWith('$')) problems.push('bad sale: ' + x.item);
  const cited = [s.whoUrl, ...['sales', 'ranges', 'rarity', 'factors', 'checks'].flatMap(k => (s[k] || []).map(x => x.url))];
  for (const url of cited) { if (!https(url)) problems.push('not https: ' + url); else if (!s.titles[url]) problems.push('no title: ' + url); }
  if (problems.length) bad.push([file, [...new Set(problems)]]); else good.push(s);
}
const n = Number(process.argv[2]);
if (!(n > 3)) throw new Error('Give the batch number (4 or higher): earlier batches are already written.');
const out = new URL(`../../src/signerGuidesBatch${n}.js`, import.meta.url);
writeFileSync(out, `// Researched autograph guides, same shape and rules as signerGuides.js.\nexport const BATCH${n}_SIGNERS = ` + JSON.stringify(good, null, 2) + ';\n');
console.log('written', good.length, good.map(s => `${s.slug}(${s.sales.length} sales, issuers ${s.issuers.join('/')})`).join(', '));
for (const [file, problems] of bad) console.log('NOT written', file, problems.slice(0, 8));
