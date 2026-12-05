// Tells Bing and the other IndexNow search engines (Yandex, Seznam, Naver) that pages are new or changed, so they are crawled sooner. Google does not use IndexNow.
// The key is not a secret: IndexNow requires it to be published at https://credabilia.com/<key>.txt, which proves we own the site.
// Usage: node scripts/indexnow.mjs            sends the sitemap's pages (the public ones: home, info pages, categories, listings, stores)
//        node scripts/indexnow.mjs /help /sell sends just those paths
import { readdirSync } from 'node:fs';

const HOST = 'credabilia.com';
const ORIGIN = 'https://' + HOST;
const key = readdirSync(new URL('../public/', import.meta.url)).find(name => /^[0-9a-f]{32}\.txt$/.test(name))?.replace('.txt', '');
if (!key) { console.error('No IndexNow key file (32 hex characters .txt) found in public/.'); process.exit(1); }

async function sitemapUrls() {
  const res = await fetch(ORIGIN + '/sitemap.xml', { headers: { 'user-agent': 'Googlebot' } });
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
}

const paths = process.argv.slice(2);
const urlList = (paths.length ? paths.map(p => ORIGIN + (p.startsWith('/') ? p : '/' + p)) : await sitemapUrls()).filter(u => u.startsWith(ORIGIN)).slice(0, 10000);
const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: HOST, key, keyLocation: `${ORIGIN}/${key}.txt`, urlList }),
});
console.log(`IndexNow: sent ${urlList.length} URL(s), response ${res.status} ${res.statusText} (200 or 202 means accepted)`);
