// Autograph guides: /autograph (every signer we have a guide for) and /autograph/<signer> (what that person's autograph sells for, why, what moves the price,
// and how to check one). Written for searches like "Babe Ruth autograph value" and "is my Muhammad Ali autograph real".
// Every fact and price comes from the researched, sourced entry in the signer_guides table, shown with its source; nothing is added here. The live parts (Credabilia
// listings, Kingdom stories and videos about that person) are optional: if they cannot be read, the guide still shows.
import { signerPath, createGuideStore } from '../src/signerGuides.js';
import { guideRing } from '../src/guideNeighbors.js';
import { guideFor } from '../src/certificateGuides.js';
import { ISSUERS } from '../src/certificates.js';
import { SITE, escapeHtml, safeHttps, breadcrumb, page, sellBox, sendHtml } from '../src/guideShell.js';
import { ITEM_PAGES, itemValuePage, allSalesSummary } from '../src/itemValues.js';
import { ARTICLES, articlePage } from '../src/autographArticles.js';
import { withOverride } from '../src/seoOverrides.js';
import { byLastName } from '../src/signerOrder.js';

const GUIDE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, VIDEO_ID = /^[A-Za-z0-9_-]{11}$/, STORY_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/, LISTING_ID = /^[0-9a-f-]{36}$/i;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
// A statement followed by a small link to where it comes from.
const cite = url => { const href = safeHttps(url); return href ? ` <a class="note" href="${escapeHtml(href)}" rel="noopener nofollow">(${escapeHtml(host(href))})</a>` : ''; };
const points = items => `<ul>${items.map(p => `<li>${p.lead ? `<strong>${escapeHtml(p.lead)}</strong> ` : ''}${escapeHtml(p.text)}${cite(p.url)}</li>`).join('')}</ul>`;
// Checks that carry a `group` label ("Is it handwritten or printed?") are listed under it, in the order the groups first appear.
const checkLists = checks => [...new Set(checks.map(c => c.group || ''))].map(g => `${g ? `<h3>${escapeHtml(g)}</h3>` : ''}${points(checks.filter(c => (c.group || '') === g))}`).join('');
const money = cents => '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 });

// Every source a guide cites, once each and in the order it first appears, labelled from the guide's own titles.
export function sourcesOf(s) {
  const urls = [s.whoUrl, ...(s.answer?.points || []).map(x => x.url), s.check?.url, ...s.sales.map(x => x.url), ...s.ranges.map(x => x.url), ...['rarity', 'factors', 'checks'].flatMap(k => s[k].map(x => x.url))];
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

// `signers` is the list of every guide (names and addresses), for the links to other guides.
export function signerPage(s, { signers = [], listings = [], stories = [], videos = [] } = {}) {
  const path = signerPath(s.slug);
  // "an Elvis Presley autograph", "a Beatles autograph".
  const short = s.name.replace(/^The /, ''), an = /^[AEIOU]/.test(short) ? 'an' : 'a', one = `${an} ${escapeHtml(short)}`;
  const have = `Have ${an} ${short} autograph?`;
  const title = `${s.title || `${s.name} Autograph Value: What It's Worth & How to Check It`} | Credabilia`;
  const description = s.description || `What ${/^[AEIOU]/.test(short) ? 'an' : 'a'} ${short} autograph sells for, why, what makes one worth more, and how to check one is real, with real sale prices and sources.`;
  const items = listings.filter(l => LISTING_ID.test(l?.id || '') && l.title).slice(0, 8);
  const tales = stories.filter(k => STORY_SLUG.test(k?.slug || '') && k.title).slice(0, 5);
  const clips = videos.filter(v => VIDEO_ID.test(v?.video_id || '') && v.title).slice(0, 4);
  const issuers = (s.issuers || []).map(id => ({ issuer: ISSUERS.find(i => i.id === id), path: guideFor(id) })).filter(x => x.issuer && x.path);
  const related = (s.related || []).map(r => ({ ...r, signer: signers.find(x => x.slug === r.slug) })).filter(r => r.signer && r.text);
  const more = guideRing(s, signers).filter(x => !related.some(r => r.slug === x.slug));
  const who = `<p>${escapeHtml(s.who)}${cite(s.whoUrl)}</p>`, summary = s.summary ? `<div class="box">${escapeHtml(s.summary)}</div>` : '';
  // A guide can open with the question searchers ask ("How much is a signed glove worth?"), answered from the sales below, before the biography.
  const opening = s.answer ? `<h2>${escapeHtml(s.answer.heading)}</h2>${s.answer.points.map(p => `<p>${escapeHtml(p.text)}${cite(p.url)}</p>`).join('')}${summary}${who}` : `${who}${summary}`;
  // Guides whose searchers ask whether a signature is real answer that briefly before the prices; every check is further down.
  const check = s.check ? `<h2>${escapeHtml(s.check.heading)}</h2><p>${escapeHtml(s.check.text)}${cite(s.check.url)}</p><p><a href="#check">See every check, step by step</a></p>` : '';
  const body = `<small><a href="/autograph">Autograph guides</a></small>
<h1>${escapeHtml(s.name)} autographs: what they're worth and how to check one</h1>
${opening}
${sellBox(have)}
${check}
<h2>What ${one} autograph sells for</h2>
<p>Real sales, from everyday pieces to records. Prices include the buyer's premium where the source says so.</p>
<div class="sales">${salesTables(s.sales)}</div>
${s.ranges?.length ? `<h2>Typical prices by item</h2><ul>${s.ranges.map(r => `<li><strong>${escapeHtml(r.type)}:</strong> ${escapeHtml(r.range)}. ${escapeHtml(r.basis)}${cite(r.url)}</li>`).join('')}</ul>` : ''}
<p class="note">These are past sales and published prices, not an appraisal. What one item is worth depends on the item itself, its condition and its authentication.</p>
<h2>Why: how rare they are</h2>
${points(s.rarity)}
<h2>What makes one worth more or less</h2>
${points(s.factors)}
<h2 id="check">How to check ${one} autograph</h2>
${checkLists(s.checks)}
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
  return page({ title, description, path, body, have, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: `${s.name} autographs: what they're worth and how to check one`, description, dateModified: s.reviewed, url: SITE + path,
      about: { '@type': s.band ? 'MusicGroup' : 'Person', name: s.name, ...(safeHttps(s.wikipedia) ? { sameAs: safeHttps(s.wikipedia) } : {}) }, publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph'], [s.name, SITE + path]]),
  ] });
}

// The pages under /autograph/ that are not about one signer: the item price pages and the how-to articles. Their slugs never clash with a signer's.
export const EXTRA_PAGES = [...ITEM_PAGES.map(p => ({ slug: p.slug, heading: p.heading, sales: true, render: signers => itemValuePage(p, signers) })), ...ARTICLES.map(a => ({ slug: a.slug, heading: a.heading, render: () => articlePage(a) }))];

// The A to Z list of people: filed by last name, the letter you are in stays at the top while you scroll, and a strip of letters down the side jumps to each one.
const GROUPS = ['Sports', 'Music', 'Movies and TV', 'Books and art'];
const AZ_STYLE = `<style>.az-tools input{width:100%;font:inherit;padding:.7rem 1rem;border:2px solid #cda85d;border-radius:12px;background:#fff;color:#192f2b}.az-kinds{display:flex;flex-wrap:wrap;gap:.5rem;margin:.8rem 0 .4rem}.az-kinds button{font:inherit;font-size:.95rem;padding:.45rem .95rem;border:1px solid #cda85d;border-radius:999px;background:#fff;color:#0b2923;cursor:pointer}.az-kinds button[aria-pressed=true]{background:#0b2923;color:#faf5de}
.az{display:grid;grid-template-columns:minmax(0,1fr) 2rem;gap:.6rem}.az h3{position:sticky;top:0;z-index:2;margin:0;padding:.35rem 0;background:#faf8f1;border-bottom:2px solid #cda85d;font:700 1.5rem/1.2 Georgia,serif;color:#0b2923}.az section{scroll-margin-top:0}.az ul{list-style:none;margin:0 0 1.2rem;padding:0}.az li{margin:0;padding:.65rem 0;border-bottom:1px solid #e2d9c2;line-height:1.4}.az li a{display:block;font-size:1.1rem;text-decoration:none}.az li a b{font-weight:800}.az li span{font-size:.92rem;color:#53665c}.az [hidden],.az-tools[hidden]{display:none}
.az nav{position:sticky;top:.5rem;align-self:start;display:flex;flex-direction:column;height:min(calc(100vh - 7.5rem),40rem)}.az nav a{flex:1;display:flex;align-items:center;justify-content:center;font-size:.9rem;font-weight:700;text-decoration:none;border-radius:8px}.az nav a[aria-current]{background:#0b2923;color:#f0cf7a}.az nav a.is-empty{visibility:hidden}</style>`;
const peopleList = signers => {
  const letters = byLastName(signers), id = letter => `people-${letter === '#' ? '0' : letter.toLowerCase()}`;
  return `${AZ_STYLE}<div class="az-tools" id="people-tools" hidden><input type="search" aria-label="Find a person" placeholder="Find a person" autocomplete="off"><div class="az-kinds" role="group" aria-label="Show"><button type="button" data-group="" aria-pressed="true">Everyone</button>${GROUPS.map(g => `<button type="button" data-group="${escapeHtml(g)}" aria-pressed="false">${escapeHtml(g)}</button>`).join('')}</div></div>
<p class="note" id="people-count" role="status">${signers.length} guides</p>
<div class="az" id="people-list"><div>${letters.map(({ letter, signers: people }) => `<section id="${id(letter)}"><h3>${letter}</h3><ul>${people.map(({ signer: s, before, last }) => `<li data-group="${escapeHtml(s.group || 'Sports')}"><a href="${signerPath(s.slug)}">${escapeHtml(before)}<b>${escapeHtml(last)}</b></a><span>${escapeHtml(s.teaser[0].toUpperCase() + s.teaser.slice(1))}</span></li>`).join('')}</ul></section>`).join('')}</div>
<nav aria-label="Jump to a letter">${letters.map(({ letter }) => `<a href="#${id(letter)}">${letter}</a>`).join('')}</nav></div><script src="/guide-index.js" defer></script>`;
};

export function signersIndexPage(signers) {
  const sum = allSalesSummary(signers), f = sum.fmt;
  const title = 'How Much Is an Autograph Worth? Real Prices for Famous Signatures | Credabilia';
  const description = `How much is an autograph worth? ${sum.n.toLocaleString('en-US')} real sales from ${sum.signers} famous signers: typical prices, what moves the price, and how to check one is real.`;
  const answer = `Most autographs sell for hundreds of dollars, not thousands. Across ${sum.n.toLocaleString('en-US')} real sales in our ${sum.signers} guides, the middle price was ${f(sum.mid)}, and half sold for between ${f(sum.q1)} and ${f(sum.q3)}. ${sum.under500} of them sold for under $500. The few that reach six or seven figures are rare pieces from the biggest names (a Babe Ruth ball, a game-worn Michael Jordan jersey) with strong proof behind them.`;
  const articles = ARTICLES.map(a => `<li><a href="${signerPath(a.slug)}">${escapeHtml(a.heading)}</a></li>`).join('');
  const body = `<h1>How much is an autograph worth?</h1>
<div class="box"><p><strong>Short answer:</strong> ${escapeHtml(answer)}</p><p class="note">Every price in these guides is a real sale with its source. Some include the auction's buyer's premium and some do not.</p></div>
<p><a class="cta" href="#people">Find a person, A to Z</a></p>
<h2>What decides the price</h2>
<ol class="steps">
<li><strong>Who signed it.</strong> Demand for the person, and how many of their signatures exist. Stars who signed little, or died young, sell for more.</li>
<li><strong>What it is signed on.</strong> A signed photo or index card is the cheapest form for almost anyone; a ball, jersey or helmet costs more; a game-worn piece sits in its own range.</li>
<li><strong>Condition.</strong> Fading, toning, smudges and creases all lower the price. A bold, clean signature is worth more than a faint one on the same item.</li>
<li><strong>Proof.</strong> A certificate from PSA/DNA, JSA or Beckett that can be looked up is what most buyers expect. Without one, most buyers pay far less.</li>
<li><strong>The story.</strong> A famous date, a record, a personal note to someone well known, or a clear history of where it has been can multiply the price.</li>
</ol>
<h2>Prices by item</h2>
<ul>${ITEM_PAGES.map(p => `<li><a href="${signerPath(p.slug)}">${escapeHtml(p.heading)}</a></li>`).join('')}</ul>
${articles ? `<h2>Is it real?</h2><ul>${articles}<li><a href="/certificate/guides">How to verify a certificate from PSA/DNA, JSA, Beckett and others</a></li></ul>` : ''}
<h2 id="people">Autograph values by person, A to Z</h2>
<p>What each person's autograph really sells for, why some are rare, and how to check one before you buy. Listed by last name.</p>
${peopleList(signers)}
<p>Selling one? See <a href="/sell/where-to-sell-sports-memorabilia">where to sell sports memorabilia</a>, or list it on Credabilia and pay a fee only when it sells.</p>
<p><a class="cta" href="/">Browse the marketplace</a><a class="cta" href="/sell">Sell your memorabilia</a></p>`;
  return page({ title, description, path: '/autograph', body, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: 'How much is an autograph worth?', acceptedAnswer: { '@type': 'Answer', text: answer } }] },
    breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph']]),
  ] });
}

const NOT_FOUND = page({ title: 'Guide not found | Credabilia', description: 'This autograph guide does not exist.', path: '/autograph', robots: 'noindex', body: '<h1>Guide not found</h1><p><a href="/autograph">See every autograph guide</a>.</p>' });

const UNAVAILABLE = NOT_FOUND.replaceAll('Guide not found', 'The guides are briefly unavailable').replace('This autograph guide does not exist.', 'Please try again in a few minutes.');

// A PostgREST filter matching any of the signer's names in a title, e.g. or=(title.ilike.*Babe Ruth*,title.ilike.*George Herman Ruth*).
// Only names that survive the cleaning whole: a stripped one ("CR7", or a name in another script) would match far more than the person, even every listing.
export const searchable = name => /^[A-Za-z .'-]{4,}$/.test(name);
const titleFilter = names => 'or=' + encodeURIComponent(`(${names.filter(searchable).map(n => `title.ilike.*${n}*`).join(',')})`);

export function createHandler({ env, fetcher = fetch }) {
  const supabaseUrl = env('VITE_SUPABASE_URL'), key = env('VITE_SUPABASE_PUBLISHABLE_KEY');
  const guides = createGuideStore({ url: supabaseUrl, key, fetcher });
  const read = async query => {
    if (!supabaseUrl || !key) return [];
    try { const r = await fetcher(`${supabaseUrl}/rest/v1/${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } }); return r.ok ? await r.json() : []; }
    catch { return []; }
  };
  const serve = async (req, res) => {
    const raw = Array.isArray(req.query?.signer) ? req.query.signer[0] : req.query?.signer;
    if (!raw) return sendHtml(res, 200, signersIndexPage(await guides.listWithSales()), 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
    const extra = EXTRA_PAGES.find(x => x.slug === raw);
    if (extra) return sendHtml(res, 200, extra.render(extra.sales ? await guides.listWithSales() : []), 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
    // The other guides are only linked to: without their names the guide still shows.
    const [s, signers] = await Promise.all([GUIDE_SLUG.test(raw) ? guides.guide(raw) : null, guides.list().catch(() => [])]);
    if (!s) return sendHtml(res, 404, NOT_FOUND, 'public, max-age=300');
    const f = titleFilter(s.match);
    // The SEO autopilot's stored change for this guide, if any. It is applied through the rules in src/seoOverrides.js, or not at all.
    const [listings, stories, videos, changes] = await Promise.all([
      read(`listings?select=id,title,price_cents&status=eq.active&${f}&order=created_at.desc&limit=8`),
      read(`kingdom_articles?select=slug,title&${f}&order=published_on.desc&limit=5`),
      read(`youtube_videos?select=video_id,title&${f}&order=published_at.desc&limit=4`),
      read(`seo_page_overrides?select=title,description,focus&page=eq.${encodeURIComponent(signerPath(s.slug))}&limit=1`),
    ]);
    return sendHtml(res, 200, signerPage(withOverride(s, changes[0]), { signers, listings, stories, videos }), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  };
  // A guide that cannot be read is "try again later" (503), never "does not exist" (404), so search engines keep the page.
  return async (req, res) => {
    try { return await serve(req, res); }
    catch (error) { console.error('autograph failed', error?.message); res.setHeader('Retry-After', '300'); return sendHtml(res, 503, UNAVAILABLE, 'no-store'); }
  };
}

export default createHandler({ env: name => process.env[name] });
