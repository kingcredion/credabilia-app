// Fetch only the site's public, editorial or catalog routes. A Search Console row is
// untrusted input. Never forward credentials, follow redirects or crawl a discovered link.
const ORIGIN = 'https://credabilia.com';
const PAGE_LIMIT = 6, MAX_BYTES = 256 * 1024, TIMEOUT_MS = 5000;
const PUBLIC_PAGE = /^\/(?:(?:help|sell|sell-for-me)|category\/(?:sports|comics|art|entertainment|history)|(?:kingdom|podcast|autograph|certificate)(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?|item\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})?$/;

function address(value, allowRelative = false) {
  if (typeof value !== 'string' || value.length > 256 || /[\s\\?#%]/.test(value)) return null;
  if (value === ORIGIN) return ORIGIN + '/';
  const path = value.startsWith(ORIGIN) ? value.slice(ORIGIN.length) : allowRelative ? value : '';
  return PUBLIC_PAGE.test(path) ? ORIGIN + path : null;
}

async function readHtml(response) {
  const reader = response.body?.getReader();
  if (!reader) return '';
  let size = 0, html = '';
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return html + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BYTES) {
      reader.cancel().catch(() => {});
      return '';
    }
    html += decoder.decode(value, { stream: true });
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’' };
function plain(html, limit) {
  return html.replace(/<[^<>]*>/g, ' ').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity) => {
    const key = entity.toLowerCase();
    if (key[0] !== '#') return Object.hasOwn(ENTITIES, key) ? ENTITIES[key] : match;
    const n = key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  }).replace(/\s+/g, ' ').trim().slice(0, limit);
}

// Credabilia's server-rendered templates escape values and quote attributes.
// Work only with the small subset of tags those templates use, without executing HTML.
function attributes(tag) {
  const result = Object.create(null);
  for (const [, name, , value] of tag.matchAll(/\s([\w:-]+)\s*=\s*(["'])(.*?)\2/gs)) result[name.toLowerCase()] = value;
  return result;
}

const excluded = value => /\b(noindex|none)\b/i.test(value || '');
function extract(html, page) {
  const clean = html.replace(/<!--[\s\S]*?-->|<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const head = clean.split(/<\/head\s*>/i, 1)[0];
  let description = '';
  for (const [tag] of head.matchAll(/<(?:meta|link)\b[^<>]*>/gi)) {
    const { name, content, rel, href } = attributes(tag);
    if (/^(?:googlebot|robots)$/i.test(name) && excluded(content)) return null;
    if (rel?.toLowerCase() === 'canonical' && address(href, true) !== page) return null;
    if (name?.toLowerCase() === 'description' && content) description = plain(content, 350);
  }
  const title = plain(head.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '', 180);
  const main = clean.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? clean.split(/<body\b[^>]*>/i)[1];
  if (!main) return null;
  const content = main.replace(/<(nav|header|footer)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const headings = [];
  for (const [, , inner] of content.matchAll(/<(h[1-3])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const heading = plain(inner, 120);
    if (heading) headings.push(heading);
    if (headings.length === 8) break;
  }
  const links = new Set();
  for (const [tag] of content.matchAll(/<a\b[^<>]*>/gi)) {
    const link = address(attributes(tag).href, true);
    if (link && link !== page) links.add(link);
    if (links.size === 12) break;
  }
  const excerpt = plain(content, 700);
  if (!excerpt) return null;
  return { title, description, headings, excerpt, links: [...links] };
}

async function readPage(page, row, fetchFn) {
  try {
    const response = await fetchFn(page, {
      method: 'GET', redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS),
      // middleware.js returns public HTML to crawler clients instead of the JS app shell.
      headers: { Accept: 'text/html', 'User-Agent': 'Credabilia-SEO-Crawler/1.0' }
    });
    if (response.status !== 200 || response.redirected || (response.url && response.url !== page) ||
        !/^text\/html(?:\s*;|$)/i.test(response.headers.get('content-type') || '') ||
        excluded(response.headers.get('x-robots-tag')) || Number(response.headers.get('content-length')) > MAX_BYTES) {
      response.body?.cancel().catch(() => {});
      return null;
    }
    const html = await readHtml(response);
    const fields = html && extract(html, page);
    return fields ? { ...row, ...fields } : null;
  } catch {
    // An unreachable or retired page must not prevent analysis of the other pages.
    return null;
  }
}

export async function enrichPages(pages, fetchFn = fetch) {
  const selected = new Map();
  for (const row of pages) {
    const page = address(row?.page);
    if (page && !selected.has(page)) selected.set(page, row);
    if (selected.size >= PAGE_LIMIT) break;
  }
  const entries = [...selected];
  const result = [];
  for (let i = 0; i < entries.length; i += 3) {
    const batch = await Promise.all(entries.slice(i, i + 3).map(([page, row]) => readPage(page, row, fetchFn)));
    result.push(...batch.filter(Boolean));
  }
  return result;
}
