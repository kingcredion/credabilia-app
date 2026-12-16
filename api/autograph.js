// Autograph guides: /autograph (every signer we have a guide for) and /autograph/<signer> (what that person's autograph sells for, why, what moves the price,
// and how to check one). Written for searches like "Babe Ruth autograph value" and "is my Muhammad Ali autograph real".
// Every fact and price comes from the researched, sourced entry in src/signerGuides.js, shown with its source; nothing is added here. The live parts (Credabilia
// listings, Kingdom stories and videos about that person) are optional: if they cannot be read, the guide still shows.
import { SIGNERS, signerPath } from '../src/signerGuides.js';
import { guideRing } from '../src/guideNeighbors.js';
import { guideFor } from '../src/certificateGuides.js';
import { ISSUERS } from '../src/certificates.js';
import { SITE, escapeHtml, safeHttps, breadcrumb, page, sendHtml } from '../src/guideShell.js';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/, STORY_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, LISTING_ID = /^[0-9a-f-]{36}$/i;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
// A statement followed by a small link to where it comes from.
const cite = url => { const href = safeHttps(url); return href ? ` <a class="note" href="${escapeHtml(href)}" rel="noopener nofollow">(${escapeHtml(host(href))})</a>` : ''; };
const points = items => `<ul>${items.map(p => `<li>${escapeHtml(p.text)}${cite(p.url)}</li>`).join('')}</ul>`;
const money = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

// Every source a guide cites, once each and in the order it first appears, labelled from the guide's own titles.
export function sourcesOf(s) {
  const urls = [s.whoUrl, ...(s.answer?.points || []).map(x => x.url), ...s.sales.map(x => x.url), ...s.ranges.map(x => x.url), ...['rarity', 'factors', 'checks'].flatMap(k => s[k].map(x => x.url))];
  return [...new Set(urls.filter(Boolean))].map(url => ({ url, title: s.titles?.[url] || host(url) }));
}

// The sales table. When sales carry a `group` label (worn in a fight, signed but not worn, a particular card), each group gets its own table under its
// label, in the order the groups first appear, so readers compare like with like.
const salesTables = sales => {
  const groups = [];
  for (const x of sales) { const label = x.group || ''; let g = groups.find(g => g.label === label); if (!g) groups.push(g = { label, rows: [] }); g.rows.push(x); }
  const table = rows => `<table><thead><tr><th>Item</th><th>Price</th><th>Sold</th></tr></thead><tbody>${rows.map(x => `<tr><td>${escapeHtml(x.item)}</td><td class="price">${escapeHtml(x.price)}</td><td>${escapeHtml(x.when)}${x.where ? `, ${escapeHtml(x.where)}` : ''}${cite(x.url)}</td></tr>`).join('')}</tbody></table>`;
  return groups.map(g => `${g.label ? `<h3>${escapeHtml(g.label)}</h3>` : ''}${table(g.rows)}`).join('');
};

export function signerPage(s, { listings = [], stories = [], videos = [] } = {}) {
  const path = signerPath(s.slug);
  // "an Elvis Presley autograph", "a Beatles autograph".
  const short = s.name.replace(/^The /, ''), one = `${/^[AEIOU]/.test(short) ? 'an' : 'a'} ${escapeHtml(short)}`;
  const title = `${s.title || `${s.name} Autograph Value: What It's Worth & How to Check It`} | Credabilia`;
  const description = s.description || `What ${/^[AEIOU]/.test(short) ? 'an' : 'a'} ${short} autograph sells for, why, what makes one worth more, and how to check one is real, with real sale prices and sources.`;
  const items = listings.filter(l => LISTING_ID.test(l?.id || '') && l.title).slice(0, 8);
  const tales = stories.filter(k => STORY_SLUG.test(k?.slug || '') && k.title).slice(0, 5);
  const clips = videos.filter(v => VIDEO_ID.test(v?.video_id || '') && v.title).slice(0, 4);
  const issuers = (s.issuers || []).map(id => ({ issuer: ISSUERS.find(i => i.id === id), path: guideFor(id) })).filter(x => x.issuer && x.path);
  const related = (s.related || []).map(r => ({ ...r, signer: SIGNERS.find(x => x.slug === r.slug) })).filter(r => r.signer && r.text);
  const more = guideRing(s, SIGNERS).filter(x => !related.some(r => r.slug === x.slug));
  const who = `<p>${escapeHtml(s.who)}${cite(s.whoUrl)}</p>`, summary = s.summary ? `<div class="box">${escapeHtml(s.summary)}</div>` : '';
  // A guide can open with the question searchers ask ("How much is a signed glove worth?"), answered from the sales below, before the biography.
  const opening = s.answer ? `<h2>${escapeHtml(s.answer.heading)}</h2>${s.answer.points.map(p => `<p>${escapeHtml(p.text)}${cite(p.url)}</p>`).join('')}${summary}${who}` : `${who}${summary}`;
  const body = `<small><a href="/autograph">Autograph guides</a></small>
<h1>${escapeHtml(s.name)} autographs: what they're worth and how to check one</h1>
${opening}
<h2>What ${one} autograph sells for</h2>
<p>Real sales, from everyday pieces to records. Prices include the buyer's premium where the source says so.</p>
${salesTables(s.sales)}
${s.ranges?.length ? `<h2>Typical prices by item</h2><ul>${s.ranges.map(r => `<li><strong>${escapeHtml(r.type)}:</strong> ${escapeHtml(r.range)}. ${escapeHtml(r.basis)}${cite(r.url)}</li>`).join('')}</ul>` : ''}
<p class="note">These are past sales and published prices, not an appraisal. What one item is worth depends on the item itself, its condition and its authentication.</p>
<h2>Why: how rare they are</h2>
${points(s.rarity)}
<h2>What makes one worth more or less</h2>
${points(s.factors)}
<h2>How to check ${one} autograph</h2>
${points(s.checks)}
${issuers.length ? `<p>Certificates you will often see on ${escapeHtml(s.name)} items, and how to check each one: ${issuers.map(x => `<a href="${x.path}">${escapeHtml(x.issuer.name)}</a>`).join(', ')}.</p>` : ''}
${related.length ? `<p>Related guides: ${related.map(r => `<a href="${signerPath(r.signer.slug)}">${escapeHtml(r.text)}</a>`).join(', ')}.</p>` : ''}
<div class="box"><strong>No certificate is a guarantee.</strong> A certificate that checks out shows who gave the opinion, not that the item in your hands is the one they examined. Credabilia does not authenticate items.</div>
${items.length ? `<h2>${escapeHtml(s.name)} items on Credabilia</h2><ul>${items.map(l => `<li><a href="/item/${escapeHtml(l.id)}">${escapeHtml(l.title)}</a>${Number.isInteger(l.price_cents) && l.price_cents > 0 ? ` · ${money(l.price_cents)}` : ''}</li>`).join('')}</ul>` : ''}
${tales.length || clips.length ? `<h2>${escapeHtml(s.name)} in the Memorabilia Kingdom</h2><ul>${tales.map(k => `<li><a href="/kingdom/${k.slug}">${escapeHtml(k.title)}</a></li>`).join('')}${clips.map(v => `<li>Video: <a href="https://www.youtube.com/watch?v=${v.video_id}" rel="noopener">${escapeHtml(v.title)}</a></li>`).join('')}</ul>` : ''}
<h2>Have ${one} item to sell?</h2>
<p>List it on Credabilia with clear photos and its certificate details, and buyers can see the evidence for themselves. You pay a fee only when it sells.</p>
<p><a class="cta" href="/sell">Sell your memorabilia</a><a class="cta" href="/">Browse the marketplace</a></p>
${s.caveats?.length ? `<h2>What we could not confirm</h2><ul>${s.caveats.map(c => `<li>${escapeHtml(c)}</li>`).join('')}</ul>` : ''}
${more.length ? `<h2>More autograph guides</h2><ul>${more.map(x => `<li><a href="${signerPath(x.slug)}">${escapeHtml(x.name)} autograph value</a></li>`).join('')}</ul>` : ''}
<h2>Sources</h2>
<ol class="sources">${sourcesOf(s).map(x => `<li>${safeHttps(x.url) ? `<a href="${escapeHtml(safeHttps(x.url))}" rel="noopener nofollow">${escapeHtml(x.title)}</a>` : escapeHtml(x.title)}</li>`).join('')}</ol>
<p class="note">Last reviewed ${escapeHtml(s.reviewed)}. Found something wrong or out of date? Email support@credabilia.com.</p>`;
  return page({ title, description, path, body, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: `${s.name} autographs: what they're worth and how to check one`, description, dateModified: s.reviewed, url: SITE + path,
      about: { '@type': s.band ? 'MusicGroup' : 'Person', name: s.name, ...(safeHttps(s.wikipedia) ? { sameAs: safeHttps(s.wikipedia) } : {}) }, publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph'], [s.name, SITE + path]]),
  ] });
}

export function signersIndexPage() {
  const title = 'Autograph Values & How to Check Them | Credabilia';
  const description = 'What famous autographs sell for, why some are rare, and how to check one is real: guides for Babe Ruth, Michael Jordan, Elvis Presley, the Beatles and more, with real sale prices.';
  const body = `<h1>Autograph guides</h1>
<p>What famous autographs really sell for, why some are rare, what moves the price, and how to check one before you buy. Every price is a real sale, with its source.</p>
${['Sports', 'Music', 'Movies and TV', 'Books and art'].map(group => ({ group, list: SIGNERS.filter(s => (s.group || 'Sports') === group) })).filter(x => x.list.length).map(({ group, list }) => `<h2>${group}</h2><ul>${list.map(s => `<li><a href="${signerPath(s.slug)}"><strong>${escapeHtml(s.name)}</strong></a>: ${escapeHtml(s.teaser)}</li>`).join('')}</ul>`).join('')}
<p>Checking a certificate? See <a href="/certificate/guides">how to verify a certificate from PSA/DNA, JSA, Beckett and other companies</a>.</p>
<p><a class="cta" href="/">Browse the marketplace</a><a class="cta" href="/sell">Sell your memorabilia</a></p>`;
  return page({ title, description, path: '/autograph', body, jsonLd: [breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph']])] });
}

const NOT_FOUND = page({ title: 'Guide not found | Credabilia', description: 'This autograph guide does not exist.', path: '/autograph', robots: 'noindex', body: '<h1>Guide not found</h1><p><a href="/autograph">See every autograph guide</a>.</p>' });

// A PostgREST filter matching any of the signer's names in a title, e.g. or=(title.ilike.*Babe Ruth*,title.ilike.*George Herman Ruth*).
// Only names that survive the cleaning whole: a stripped one ("CR7", or a name in another script) would match far more than the person, even every listing.
export const searchable = name => /^[A-Za-z .'-]{4,}$/.test(name);
const titleFilter = names => 'or=' + encodeURIComponent(`(${names.filter(searchable).map(n => `title.ilike.*${n}*`).join(',')})`);

export function createHandler({ env, fetcher = fetch }) {
  const supabaseUrl = env('VITE_SUPABASE_URL'), key = env('VITE_SUPABASE_PUBLISHABLE_KEY');
  const read = async query => {
    if (!supabaseUrl || !key) return [];
    try { const r = await fetcher(`${supabaseUrl}/rest/v1/${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }); return r.ok ? await r.json() : []; }
    catch { return []; }
  };
  return async (req, res) => {
    const raw = Array.isArray(req.query?.signer) ? req.query.signer[0] : req.query?.signer;
    if (!raw) return sendHtml(res, 200, signersIndexPage(), 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
    const s = SIGNERS.find(x => x.slug === raw);
    if (!s) return sendHtml(res, 404, NOT_FOUND, 'public, max-age=300');
    const f = titleFilter(s.match);
    const [listings, stories, videos] = await Promise.all([
      read(`listings?select=id,title,price_cents&status=eq.active&${f}&order=created_at.desc&limit=8`),
      read(`kingdom_articles?select=slug,title&${f}&order=published_on.desc&limit=5`),
      read(`youtube_videos?select=video_id,title&${f}&order=published_at.desc&limit=4`),
    ]);
    return sendHtml(res, 200, signerPage(s, { listings, stories, videos }), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  };
}

export default createHandler({ env: name => process.env[name] });
