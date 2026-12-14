// Opens every sale's source and checks that the stated price really appears on the page. Usage: node verify-sales.mjs slug [slug...]
import { readFileSync } from 'node:fs';

const pages = new Map();
async function read(url) {
  if (!pages.has(url)) pages.set(url, (async () => {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (link check)' }, signal: AbortSignal.timeout(25000) });
      return r.ok ? (await r.text()).replace(/<[^>]+>/g, ' ').replace(/&#36;|&dollar;/g, '$').replace(/&#44;/g, ',') : null;
    } catch { return null; }
  })());
  return pages.get(url);
}
// $1,234 may be written 1,234 / 1234 / 1234.00, and round millions as "$1.2 million".
function appears(text, price) {
  const found = [...price.matchAll(/\$([\d,]+(?:\.\d+)?)(\s*million)?/g)];
  return found.length > 0 && found.every(([, digits, million]) => {
    const n = Number(digits.replaceAll(',', '')) * (million ? 1e6 : 1);
    const forms = [n.toLocaleString('en-US'), String(n), digits];
    if (n >= 1e6) forms.push(`${+(n / 1e6).toFixed(3)} million`, `${+(n / 1e6).toFixed(2)} million`, `${+(n / 1e6).toFixed(1)} million`, `${+(n / 1e6).toFixed(1)}m`);
    return forms.some(f => new RegExp(`(?<![\\d,.])${f.replaceAll('.', '\\.')}(?![\\d]|,\\d)`, 'i').test(text));
  });
}
for (const slug of process.argv.slice(2)) {
  const s = JSON.parse(readFileSync(new URL(`./guides/${slug}.json`, import.meta.url), 'utf8'));
  const results = await Promise.all(s.sales.map(async x => { const text = await read(x.url); return { x, state: text === null ? 'unreachable' : appears(text, x.price) ? 'ok' : 'price not on page' }; }));
  const n = state => results.filter(r => r.state === state).length;
  console.log(`${slug}: ${n('ok')}/${results.length} confirmed, ${n('price not on page')} not found, ${n('unreachable')} unreachable`);
  for (const r of results.filter(r => r.state !== 'ok')) console.log(`   ${r.state}: ${r.x.price} ${r.x.url}`);
}
