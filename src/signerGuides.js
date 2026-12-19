// Autograph guides: where the site reads them. Each guide is written in content/signer-guides/<slug>.json and copied to the signer_guides table (see its
// migration); the pages, the sitemap, the Kingdom stories and the support bot all read that table. Every sale, statement and figure in a guide carries the address of
// the source it came from, and the page lists every source it used. Guides are researched from pages that were actually opened; anything that could not be confirmed
// there is left out or marked, and the open questions are listed in `caveats`. `match` is the names searched for in listing, story and video titles; `issuers` are
// the certificate guides to link. Prices are what each source reported; premiums are noted only where the source says so.
export const signerPath = slug => `/autograph/${slug}`;

const LIST = 'slug,name:guide->>name,group:guide->>group,band:guide->band,teaser:guide->>teaser,reviewed:guide->>reviewed,match:guide->match';
const PAGE = 500, FRESH_MS = 60000;

// list(): every guide's name, kind and dates. listWithSales(): the same with its sales. guide(slug): one whole guide, or null when there is none.
// Each throws when the database cannot be read, except that a list already read once is used again.
export function createGuideStore({ url, key, fetcher = fetch, now = Date.now }) {
  const kept = new Map();
  const read = async query => {
    if (!url || !key) throw new Error('Supabase is not configured');
    const r = await fetcher(`${url}/rest/v1/signer_guides?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    const rows = r.ok ? await r.json() : null;
    if (!Array.isArray(rows)) throw new Error('signer guides ' + r.status);
    return rows;
  };
  const all = async select => {
    const hit = kept.get(select);
    if (hit && now() - hit.at < FRESH_MS) return hit.rows;
    try {
      const rows = [];
      for (let from = 0; ; from += PAGE) { const part = await read(`select=${select}&order=position,slug&limit=${PAGE}&offset=${from}`); rows.push(...part); if (part.length < PAGE) break; }
      if (!rows.length) throw new Error('signer guides: empty');
      kept.set(select, { at: now(), rows });
      return rows;
    } catch (error) { if (hit) return hit.rows; throw error; }
  };
  return { list: () => all(LIST), listWithSales: () => all(LIST + ',sales:guide->sales'), guide: async slug => (await read(`select=guide&slug=eq.${encodeURIComponent(slug)}`))[0]?.guide || null };
}
