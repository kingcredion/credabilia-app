// The autograph guides as written in content/signer-guides, one file each. The database fetches them from here once an hour (sync_signer_guides, see the
// signer_guides migration) and the site, the sitemap and the support bot then read the database. Public facts only: the same ones the guide pages show.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const PER_PAGE = 40;
let files;
const read = () => {
  const dir = join(process.cwd(), 'content', 'signer-guides');
  return files ||= readdirSync(dir).filter(f => /^[a-z0-9]+(-[a-z0-9]+)*\.json$/.test(f)).map(f => JSON.parse(readFileSync(join(dir, f), 'utf8'))).sort((a, b) => a.position - b.position);
};

export default function handler(req, res) {
  if (req.method !== 'GET') { res.statusCode = 405; res.setHeader('Allow', 'GET'); return res.end(); }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Robots-Tag', 'noindex');
  const n = Number(req.query?.page ?? 1);
  if (!Number.isInteger(n) || n < 1) { res.statusCode = 400; return res.end('{"error":"page must be 1 or more"}'); }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400');
  res.statusCode = 200;
  res.end(JSON.stringify({ guides: read().slice((n - 1) * PER_PAGE, n * PER_PAGE) }));
}
