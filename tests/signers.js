// The written guides (content/signer-guides), in their site order, as the database hands them to the pages.
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../content/signer-guides/', import.meta.url);
export const GUIDE_FILES = readdirSync(dir).map(file => ({ file, ...JSON.parse(readFileSync(new URL(file, dir), 'utf8')) })).sort((a, b) => a.position - b.position);
export const SIGNERS = GUIDE_FILES.map(({ file, position, ...guide }) => guide);

// The database's answer to a read of signer_guides, for tests with a stand-in fetch. undefined for any other address.
export function guideRows(url) {
  const u = new URL(url, 'https://x.test');
  if (!u.pathname.endsWith('/signer_guides')) return undefined;
  const slug = u.searchParams.get('slug')?.replace('eq.', ''), from = Number(u.searchParams.get('offset') || 0), sales = u.searchParams.get('select').includes('sales');
  if (slug) return SIGNERS.filter(s => s.slug === slug).map(guide => ({ guide }));
  return SIGNERS.slice(from, from + Number(u.searchParams.get('limit'))).map(s => ({ slug: s.slug, name: s.name, group: s.group ?? null, band: s.band ?? null, teaser: s.teaser, reviewed: s.reviewed, match: s.match, ...(sales && { sales: s.sales }) }));
}
