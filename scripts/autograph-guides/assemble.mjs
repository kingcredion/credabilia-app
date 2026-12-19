// Checks every researched guide in ./guides against the site's rules and writes the good ones to content/signer-guides, one file each.
// Usage: node assemble.mjs   (a guide that is already there keeps its place in the order; a new one goes last). Add new sports names to src/guideNeighbors.js.
// After the site is deployed the database copies them within the hour (sync_signer_guides; run it twice by hand to copy at once).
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
const out = new URL('../../content/signer-guides/', import.meta.url);
const placed = new Map(readdirSync(out).map(f => JSON.parse(readFileSync(new URL(f, out), 'utf8'))).map(g => [g.slug, g.position]));
let last = Math.max(0, ...placed.values());
for (const { position, ...s } of good) writeFileSync(new URL(s.slug + '.json', out), JSON.stringify({ position: placed.get(s.slug) ?? ++last, ...s }, null, 1) + '\n');
console.log('written', good.length, good.map(s => `${s.slug}(${s.sales.length} sales, issuers ${s.issuers.join('/')})`).join(', '));
for (const [file, problems] of bad) console.log('NOT written', file, problems.slice(0, 8));
