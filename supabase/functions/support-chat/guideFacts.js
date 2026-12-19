// What the bot may say about what autographs sell for and how to check one: the guide (or two) about the person the member is asking about, read from the
// signer_guides table the guide pages are built from. The bot never sees a guide nobody asked about, and the rules for using one are in handler.js.
export const GUIDES_PAGE = 'https://credabilia.com/autograph';
const LIST_TTL_MS = 10 * 60 * 1000;

const plain = text => ` ${String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019]s\b/g, '').replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const TOPIC = / (autograph\w*|auto|autos|sign|signed|signature\w*|worth|value\w*|price\w*|sell|sells|selling|sold|real|fake|forge\w*|authentic\w*|card|cards|ball|balls|baseball|basketball|football|helmet|jersey|glove|gloves|photo|photos|guitar|album|poster|memorabilia|guide) /;
const lastName = name => plain(name).trim().replace(/ (jr|sr|ii|iii|iv)$/, '').split(' ').pop();

// The guides a message is about: anyone named in full, or, when the message is about signed items, anyone whose last name is used. More than three people
// sharing a last name is too vague to guess from.
export function guidesIn(message, list) {
  const text = plain(message);
  if (!text.trim() || !Array.isArray(list)) return [];
  const full = list.filter(g => [g.name, String(g.name).replace(/^The /, ''), ...(g.match || [])].some(name => plain(name).trim().length > 3 && text.includes(plain(name))));
  const named = new Set(full.map(g => lastName(g.name)));
  const byLast = TOPIC.test(text) ? list.filter(g => { const last = lastName(g.name); return last.length > 2 && !named.has(last) && text.includes(` ${last} `); }) : [];
  const groups = new Map();
  for (const g of byLast) { const last = lastName(g.name); groups.set(last, [...(groups.get(last) || []), g]); }
  return [...full, ...[...groups.values()].filter(same => same.length <= 3).flat()].slice(0, 3);
}

const cut = (text, max) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); return t.length > max ? t.slice(0, max - 1).trimEnd() + '\u2026' : t; };
const lines = (title, items, max) => items?.length ? `${title}:\n${items.slice(0, max).map(x => '- ' + x).join('\n')}` : '';
export function guideText(g) {
  return [
    `GUIDE: ${g.name} autographs. Link: ${GUIDES_PAGE}/${g.slug} (last reviewed ${g.reviewed})`,
    cut(g.who, 300), cut(g.summary, 700),
    lines('Past sales', (g.sales || []).map(s => `${cut(s.price, 40)}: ${cut(s.item, 170)} (${cut([s.when, s.where].filter(Boolean).join(', '), 90)})`), 24),
    lines('Typical prices by item', (g.ranges || []).map(r => `${cut(r.type, 80)}: ${cut(r.range, 90)}. ${cut(r.basis, 200)}`), 8),
    lines('How rare', (g.rarity || []).map(x => cut(x.text, 260)), 4),
    lines('What makes one worth more or less', (g.factors || []).map(x => cut(x.text, 260)), 6),
    lines('How to check one', (g.checks || []).map(x => cut([x.lead, x.text].filter(Boolean).join(' '), 260)), 8),
    lines('Not confirmed', (g.caveats || []).map(x => cut(x, 220)), 4),
  ].filter(Boolean).join('\n');
}

// Reads the list of guides at most every 10 minutes and the guides themselves as they are asked for. Any failure leaves the section out; the bot still answers.
export function guideLoader({ now = Date.now, log = console } = {}) {
  let list = null, at = 0;
  return async (client, messages) => {
    try {
      if (!list || now() - at > LIST_TTL_MS) {
        const { data, error } = await client.from('signer_guides').select('slug,name:guide->>name,match:guide->match').order('position').limit(1000);
        if (error || !Array.isArray(data)) throw new Error(error?.message || 'no list');
        list = data; at = now();
      }
      // The newest message first; if it names nobody ("and what about his jersey?"), the one before it, up to four back.
      const found = messages.slice(0, 4).map(m => guidesIn(m, list)).find(g => g.length) || [];
      const about = `Autograph guides: Credabilia has free guides to what ${list.length} famous people's autographs sell for and how to check one, A to Z at ${GUIDES_PAGE}.`;
      if (!found.length) return `${about} This question did not name anyone we have a guide for.`;
      const { data, error } = await client.from('signer_guides').select('guide').in('slug', found.map(g => g.slug));
      if (error || !data?.length) throw new Error(error?.message || 'no guide');
      return `${about}\nThe guide${data.length > 1 ? 's' : ''} for this question:\n\n${data.map(r => guideText(r.guide)).join('\n\n')}`;
    } catch (error) { log.warn('bot guides: not read', error?.message); return ''; }
  };
}
