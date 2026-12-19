import { next } from '@vercel/functions';
import { CATEGORIES } from './src/domain.js';
import { DETAIL_FIELDS } from './src/listingDetails.js';
import { categoryFromSlug, categoryPath } from './src/seoRoutes.js';
import { GUIDE_LIST, guidePath } from './src/certificateGuides.js';
import { signerPath, createGuideStore } from './src/signerGuides.js';
import { ITEM_PAGES, latest } from './src/itemValues.js';
import { ARTICLE_DATA } from './src/autographArticleData.js';
import { shorten, listingSeo, issuerName, SITE_NAME, HOME_DESCRIPTION, HOME_ABOUT, STATIC_PAGES, CATEGORY_INTRO, categoryDescription } from './src/seoText.js';
import { WHERE_TO_SELL_PATH } from './src/whereToSell.js';
import { retiredStatus, redirectTarget, GONE_PAGE } from './src/retiredUrls.js';
import { MEMORABILIA_FAQ, GENERAL_FAQ, faqJsonLd } from './src/faq.js';
import { PODCAST, PODCAST_LISTEN_LINKS, podcastJsonLd, episodePath, episodeJsonLd, VOICE_NOTES, KIND_LABELS, formatEpisodeDate, formatDuration, paragraphsOf } from './src/podcast.js';

// Search and link-preview layer. The app is a single page that draws itself with JavaScript, so a crawler that does not run it would see the same empty page for every
// address. For known crawler user agents (BOT_UA) this gives each public address its own title, description, canonical, social tags, structured data and a plain-HTML copy
// of the same content a visitor sees (plus links between items, sellers and categories). Real visitors are never routed through the extra lookups: they get the page
// straight away and the app sets the title itself. /sitemap.xml and /products.xml are served to everyone because they are machine-readable by definition.
const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SITE_ORIGIN = 'https://credabilia.com';
const DEFAULT_IMAGE = SITE_ORIGIN + '/brand/app-icons/crown-c/web/icon-512.png';
const RESERVED_SLUGS = new Set(['terms', 'privacy', 'help', 'auth', 'kingdom', 'kingcredion', 'item', 'sell', 'sell-for-me', 'certificate', 'giveaway-rules', 'category', 'podcast', 'marketplace', 'founding', 'account', 'profile', 'settings', 'autograph', 'autographs']);
// Includes Google's other fetchers (Search Console's live URL test is "Google-InspectionTool", which does not say "bot"), speed-test tools, and spiders that call themselves spider or crawler.
const BOT_UA = /bot|spider|crawl|google-|googleother|lighthouse|pagespeed|facebookexternalhit|facebookcatalog|twitterbot|slackbot|discordbot|linkedinbot|whatsapp|telegrambot|applebot|pinterest|redditbot|claude-user|perplexity-user|chatgpt-user|mistralai-user|vkshare|skypeuripreview|embedly|quora|outbrain|iframely|w3c_validator/i;
export const isCrawler = userAgent => BOT_UA.test(userAgent || '');
const SITEMAP_URL_LIMIT = 45000; // the protocol allows 50,000 per file; stay under it

export const config = {
  matcher: ['/', '/item/:id', '/category/:slug', '/podcast/:slug', '/autograph/:slug', '/certificate/:slug', '/kingdom/:slug', '/:section([A-Z][A-Za-z]*)/:slug([^/.]+)', '/:slug([^/.]+)', '/sitemap.xml', '/sitemaps/:file', '/products.xml'],
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function money(cents) {
  return typeof cents === 'number' ? '$' + (cents / 100).toFixed(2) : '';
}
// One address, one canonical: tracking and share parameters (utm_*, ref, fbclid, gclid, list, giveaway) and fragments never create a second page, and a trailing slash is dropped.
export function canonicalUrl(url) {
  const u = url instanceof URL ? url : new URL(url);
  const path = u.pathname.replace(/\/+$/, '') || '/';
  return SITE_ORIGIN + path;
}

// A short in-memory cache for the two list lookups, so a burst of crawler requests costs the database one query a minute instead of one per request.
const CACHE_TTL_MS = 60000;
const cache = new Map();
export function clearSeoCache() { cache.clear(); }
async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;
  const value = await fn();
  if (value !== null && value !== undefined) cache.set(key, { at: Date.now(), value });
  return value;
}

// { ok, data }: ok is false when the call itself failed (so "no such page" can be told apart from "Supabase is having a moment").
async function callRpcChecked(name, body) {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, data: null };
    return { ok: true, data: await res.json() };
  } catch { return { ok: false, data: null }; }
}
async function callRpc(name, body) {
  return (await callRpcChecked(name, body)).data;
}
const sitemapData = () => cached('sitemap_entries', () => callRpc('sitemap_entries', {}));
// Episodes open to search engines (podcast_sitemap_entries). A failure here must never take the rest of the sitemap down, so callers fall back to an empty list.
const podcastSitemapData = () => cached('podcast_sitemap_entries', () => callRpc('podcast_sitemap_entries', {}));
// Published Kingdom stories, read straight from kingdom_articles (the public read rule already hides withdrawn ones; drafts live elsewhere), so a story
// is in the sitemap within a minute of publishing with no rebuild. Like the podcast list, a failure here falls back to an empty list.
const kingdomSitemapData = () => cached('kingdom_sitemap_entries', async () => {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/kingdom_articles?select=slug,published_on,updated_at&order=published_on.desc,created_at.desc`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    });
    return res.ok ? await res.json() : null;
  } catch { return null; }
});
// The autograph guides (signer_guides), dated by their last review. Without them the rest of the sitemap still goes out, uncached, so they are back on the next read.
const signerGuides = async () => { try { return await createGuideStore({ url: SUPABASE_URL, key: SUPABASE_KEY }).list(); } catch { return null; } };
const signerSitemapData = () => cached('signer_sitemap_entries', signerGuides);
const podcastEpisodes = () => cached('podcast_episodes_list', () => callRpc('podcast_episodes_list', {}));
const listingIndex = (category = null, limit = 60, exclude = null) => cached(`index|${category}|${limit}|${exclude}`, () => callRpc('seo_listing_index', { p_category: category, p_limit: limit, p_exclude: exclude }));

// Returned by buildMeta when the lookup worked and there is simply no such item, storefront or category.
export const NOT_FOUND = Symbol('not found');

// RLS lets anon sign a path only when it belongs to an active listing's media (see read_listing_media's storage.objects policy), which is exactly the set of photos this
// middleware ever has reason to ask for -- see get_listing_preview()/get_storefront().
async function signedImageUrl(path, expiresIn = 604800) {
  if (!path) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/listing-media/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
      body: JSON.stringify({ expiresIn }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.signedURL ? `${SUPABASE_URL}/storage/v1${data.signedURL}` : null;
  } catch { return null; }
}

export { shorten, listingSeo };


// Category pages use the marketplace's real categories (src/domain.js). Each has its own wording; nothing here claims anything about the items themselves.
export { categoryFromSlug };

const GUIDE_PAGE = /^\/(autograph|certificate|kingdom)\/[^/]+$/;
const NAV_LINKS = '<nav><a href="/">Credabilia</a> · <a href="/help">Help</a> · <a href="/help#faq">FAQ</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="/certificate">Certificate lookup</a> · <a href="/certificate/guides">Certificate guides</a> · <a href="/autograph">Autograph guides</a> · <a href="/sell">Sell</a> · <a href="/sell-for-me">Managed by Credabilia</a> · <a href="' + WHERE_TO_SELL_PATH + '">Where to sell memorabilia</a> · <a href="/giveaway-rules">Giveaway rules</a> · <a href="/podcast">Podcast</a> · <a href="/kingdom">The Memorabilia Kingdom</a></nav>';
const CATEGORY_LINKS = '<nav aria-label="Categories">' + CATEGORIES.map(c => '<a href="' + categoryPath(c) + '">' + escapeHtml(c) + '</a>').join(' · ') + '</nav>';

// What a listing's own fields say, in the order a buyer reads them: only fields the seller filled in, with the labels the listing form uses.
function detailPairs(item) {
  const attrs = item.attributes && typeof item.attributes === 'object' ? item.attributes : {};
  return Object.entries(DETAIL_FIELDS).filter(([key]) => typeof attrs[key] === 'string' && attrs[key].trim()).map(([key, label]) => [label, attrs[key].trim()]);
}

// schema.org Product for one listing, so Google can show price and availability. Only facts the listing already states publicly; a giveaway prize has no offer because it is not for sale.
export function productJsonLd(item, pageUrl, image) {
  // A giveaway prize is not for sale, so it has no price to show. Google rejects a Product with no offer, review or rating (Search Console, December 2026), so the prize page is described as a plain page instead.
  if (item.giveaway_prize) return { '@context': 'https://schema.org', '@type': 'WebPage', name: item.title, description: shorten(`Giveaway prize, not for sale. ${item.description || ''}`, 500), url: pageUrl, ...(image ? { primaryImageOfPage: { '@type': 'ImageObject', url: image } } : {}) };
  const props = detailPairs(item).map(([name, value]) => ({ '@type': 'PropertyValue', name, value }));
  const offer = {
    '@type': 'Offer',
    url: pageUrl,
    priceCurrency: 'USD',
    price: (item.price_cents / 100).toFixed(2),
    availability: 'https://schema.org/InStock',
    itemCondition: 'https://schema.org/UsedCondition',
    seller: { '@type': 'Organization', name: SITE_NAME },
    ...(item.listing_type === 'auction' && item.auction_ends_at ? { priceValidUntil: String(item.auction_ends_at).slice(0, 10) } : {}),
  };
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: item.title,
    description: item.giveaway_prize ? shorten(`Giveaway prize, not for sale. ${item.description || ''}`, 500) : shorten(item.description, 500) || item.title,
    sku: item.id,
    url: pageUrl,
    ...(image ? { image: [image] } : {}),
    ...(item.category ? { category: item.category } : {}),
    ...(props.length ? { additionalProperty: props } : {}),
    itemCondition: 'https://schema.org/UsedCondition',
    ...(item.giveaway_prize ? {} : { offers: offer }),
  };
}

export function breadcrumbJsonLd(trail) {
  return { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, ...(url ? { item: url } : {}) })) };
}
function itemListJsonLd(entries) {
  return { '@context': 'https://schema.org', '@type': 'ItemList', itemListElement: entries.map((e, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE_ORIGIN + '/item/' + e.id, name: e.title })) };
}
function breadcrumbHtml(trail) {
  return '<nav aria-label="Breadcrumb">' + trail.map(([name, url]) => url ? '<a href="' + escapeHtml(url) + '">' + escapeHtml(name) + '</a>' : '<span>' + escapeHtml(name) + '</span>').join(' › ') + '</nav>';
}
const listItems = (entries, withPrice = true) => entries.filter(l => l.id && l.title).map(l => '<li><a href="/item/' + escapeHtml(l.id) + '">' + escapeHtml(l.title) + '</a>' + (withPrice && money(l.price_cents) ? ' · ' + escapeHtml(money(l.price_cents)) : '') + '</li>').join('');

// The AI-written tags, shown as plain text. A tag already in the title is left out (no repeating), and at most eight are shown.
export function relatedTerms(item) {
  const title = String(item.title || '').toLowerCase();
  const seen = new Set();
  return (Array.isArray(item.tags) ? item.tags : []).map(tag => String(tag || '').trim()).filter(tag => {
    const key = tag.toLowerCase();
    if (!key || key.length > 40 || title.includes(key) || seen.has(key)) return false;
    seen.add(key); return true;
  }).slice(0, 8);
}

function itemBody(item, image, related) {
  const crumbs = [['Home', '/'], ...(CATEGORIES.includes(item.category) && !item.giveaway_prize ? [[item.category, categoryPath(item.category)]] : []), [item.title, null]];
  const details = detailPairs(item);
  const cert = issuerName(item);
  const seo = listingSeo(item);
  return '<main>' + breadcrumbHtml(crumbs) + '<h1>' + escapeHtml(item.title) + '</h1>' +
    (image ? '<img src="' + escapeHtml(image) + '" alt="' + escapeHtml(seo.alt) + '" width="640" />' : '') +
    (item.giveaway_prize ? '<p>Giveaway prize. Not for sale.</p><p><a href="/giveaway-rules">Official giveaway rules</a></p>' : '<p>' + escapeHtml(money(item.price_cents)) + (item.category ? ' · ' + escapeHtml(item.category) : '') + '</p>') +
    '<p>' + escapeHtml(item.description || '').replace(/\n/g, '<br />') + '</p>' +
    (details.length ? '<h2>Details</h2><ul>' + details.map(([k, v]) => '<li>' + escapeHtml(k) + ': ' + escapeHtml(v) + '</li>').join('') + '</ul>' : '') +
    (cert ? '<p>Certificate issuer listed: ' + escapeHtml(cert) + '</p>' : '') +
    (relatedTerms(item).length ? '<p>Related terms: ' + relatedTerms(item).map(escapeHtml).join(', ') + '</p>' : '') +
    (item.seller_slug ? '<p>Listed by <a href="/' + escapeHtml(item.seller_slug) + '">' + escapeHtml(item.seller_name || item.seller_slug) + '</a></p>' : '') +
    (related?.length ? '<h2>More ' + escapeHtml(item.category || '') + ' memorabilia</h2><ul>' + listItems(related) + '</ul>' : '') +
    CATEGORY_LINKS + NAV_LINKS + '</main>';
}

async function homeBody() {
  const [recent, entries] = await Promise.all([listingIndex(null, 24), sitemapData()]);
  const items = listItems(recent || []);
  const cats = (entries?.categories || []).map(c => '<li><a href="' + categoryPath(c.category) + '">' + escapeHtml(c.category) + ' memorabilia</a> (' + Number(c.count) + ')</li>').join('');
  const stores = (entries?.storefronts || []).map(slug => '<li><a href="/' + escapeHtml(slug) + '">' + escapeHtml(slug) + '</a></li>').join('');
  return '<main><h1>Credabilia | The Memorabilia Kingdom</h1><p>' + escapeHtml(HOME_DESCRIPTION) + '</p>' +
    '<section><h2>What Credabilia is</h2>' + HOME_ABOUT.map(p => '<p>' + escapeHtml(p) + '</p>').join('') + '<p><a href="/sell">How selling works</a> · <a href="' + WHERE_TO_SELL_PATH + '">Where to sell sports memorabilia: eBay, auction houses, Facebook and Credabilia compared</a> · <a href="/help#faq">Fees and payment protection</a></p></section>' +
    (cats ? '<h2>Browse by category</h2><ul>' + cats + '</ul>' : '') + (items ? '<h2>Latest collectibles</h2><ul>' + items + '</ul>' : '') + (stores ? '<h2>Storefronts</h2><ul>' + stores + '</ul>' : '') + NAV_LINKS + '</main>';
}

// One podcast episode. A page the operator or the rules keep out of search engines still exists (listeners and shared links need it) but says "noindex"; an episode that is
// hidden, or has no record, is a 404 for crawlers.
async function podcastEpisodeMeta(slug) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return NOT_FOUND;
  const { ok, data: episode } = await callRpcChecked('podcast_episode', { p_slug: slug });
  if (!ok) return null;
  if (!episode) return NOT_FOUND;
  const url = SITE_ORIGIN + episodePath(episode.slug);
  const trail = [['Home', SITE_ORIGIN + '/'], [PODCAST.name, SITE_ORIGIN + '/podcast'], [episode.title, url]];
  const facts = [KIND_LABELS[episode.kind], formatEpisodeDate(episode.published_at), formatDuration(episode.duration_seconds)].filter(Boolean).join(' · ');
  return {
    title: `${shorten(episode.title, 62)} | ${SITE_NAME}`, description: shorten(episode.summary, 155), image: episode.image_url || DEFAULT_IMAGE, ogType: 'article',
    robots: episode.index ? null : 'noindex, follow',
    body: '<main>' + breadcrumbHtml([['Home', '/'], [PODCAST.name, '/podcast'], [episode.title, null]]) + '<h1>' + escapeHtml(episode.title) + '</h1><p>' + escapeHtml(facts) + '</p><p>' + escapeHtml(VOICE_NOTES[episode.kind] || '') + '</p>' +
      paragraphsOf(episode.body).map(p => '<p>' + escapeHtml(p) + '</p>').join('') +
      (episode.sources?.length ? '<h2>Sources</h2><ul>' + episode.sources.map(s => '<li><a href="' + escapeHtml(s) + '" rel="noopener nofollow">' + escapeHtml(s) + '</a></li>').join('') + '</ul>' : '') +
      (episode.transcript ? '<h2>Transcript</h2>' + paragraphsOf(episode.transcript).map(p => '<p>' + escapeHtml(p) + '</p>').join('') : '') +
      '<p>' + (episode.spotify_url ? '<a href="' + escapeHtml(episode.spotify_url) + '">Listen on Spotify</a> · ' : '') + PODCAST_LISTEN_LINKS.map(([label, href]) => '<a href="' + escapeHtml(href) + '">' + escapeHtml(label) + '</a>').join(' · ') + '</p>' +
      (episode.related?.length ? '<h2>More episodes</h2><ul>' + episode.related.map(r => '<li><a href="' + escapeHtml(episodePath(r.slug)) + '">' + escapeHtml(r.title) + '</a></li>').join('') + '</ul>' : '') + NAV_LINKS + '</main>',
    jsonLd: [breadcrumbJsonLd(trail), episodeJsonLd(episode, SITE_ORIGIN)],
  };
}

async function buildMeta(pathname) {
  const segments = pathname.split('/').filter(Boolean);
  if (segments.length === 2 && segments[0] === 'item') {
    const { ok, data: item } = await callRpcChecked('get_listing_preview', { p_id: segments[1] });
    if (!ok) return null;
    if (!item) return NOT_FOUND;
    // The resized ~640px JPEG at a stable address (api/email-image.js), not the multi-megabyte original on a temporary link: chat apps drop big images.
    const image = item.photo_path ? `${SITE_ORIGIN}/img/item/${segments[1]}` : DEFAULT_IMAGE;
    const photo = item.photo_path ? image : null;
    const pageUrl = `${SITE_ORIGIN}/item/${segments[1]}`;
    const related = item.giveaway_prize ? [] : ((await listingIndex(item.category, 6, segments[1])) || []).slice(0, 5);
    const seo = listingSeo(item);
    const trail = [['Home', SITE_ORIGIN + '/'], ...(CATEGORIES.includes(item.category) && !item.giveaway_prize ? [[item.category, SITE_ORIGIN + categoryPath(item.category)]] : []), [item.title, null]];
    return { title: seo.title, description: seo.description, image, ogType: 'product', body: itemBody({ ...item, id: segments[1] }, photo, related), jsonLd: [productJsonLd({ ...item, id: segments[1] }, pageUrl, photo), breadcrumbJsonLd(trail)] };
  }
  if (segments.length === 2 && segments[0] === 'category') {
    const name = categoryFromSlug(segments[1]);
    if (!name) return NOT_FOUND;
    const [entries, listings] = await Promise.all([sitemapData(), listingIndex(name, 60)]);
    if (!entries && !listings) return null;
    const count = (entries?.categories || []).find(c => c.category === name)?.count || (listings || []).length;
    const trail = [['Home', '/'], [name, null]];
    const url = SITE_ORIGIN + categoryPath(name);
    const intro = CATEGORY_INTRO[name];
    const others = CATEGORIES.filter(c => c !== name).map(c => '<a href="' + categoryPath(c) + '">' + escapeHtml(c) + '</a>').join(' · ');
    return {
      title: `${name} Memorabilia and Collectibles | ${SITE_NAME}`,
      description: categoryDescription(name, count),
      image: DEFAULT_IMAGE,
      robots: count ? null : 'noindex, follow',
      body: '<main>' + breadcrumbHtml(trail) + '<h1>' + escapeHtml(name) + ' memorabilia and collectibles</h1><p>' + escapeHtml(intro) + '</p>' +
        (count ? '<p>' + count + ' listing' + (count === 1 ? '' : 's') + ' right now.</p><ul>' + listItems(listings || []) + '</ul>' : '<p>There are no ' + escapeHtml(name.toLowerCase()) + ' listings right now.</p>') +
        '<p>More categories: ' + others + '</p>' + NAV_LINKS + '</main>',
      jsonLd: [breadcrumbJsonLd([['Home', SITE_ORIGIN + '/'], [name, url]]), { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${name} memorabilia and collectibles`, url, description: intro, ...(count ? { mainEntity: itemListJsonLd(listings || []) } : {}) }],
    };
  }
  if (segments.length === 0) return { title: 'Credabilia | The Memorabilia Kingdom', description: HOME_DESCRIPTION, image: DEFAULT_IMAGE, body: await homeBody() };
  if (segments.length === 2 && segments[0] === 'podcast') return podcastEpisodeMeta(segments[1]);
  if (segments.length === 1 && segments[0] === 'podcast') {
    const episodes = (await podcastEpisodes()) || [];
    return {
      title: `${PODCAST.name} | ${SITE_NAME}`, description: PODCAST.seoDescription, image: DEFAULT_IMAGE,
      body: '<main><h1>' + escapeHtml(PODCAST.name) + '</h1><p>' + escapeHtml(PODCAST.description) + '</p><p>' + escapeHtml(PODCAST.aiNote) + '</p><ul>' +
        PODCAST_LISTEN_LINKS.map(([label, href]) => '<li><a href="' + escapeHtml(href) + '">Listen on ' + escapeHtml(label) + '</a></li>').join('') + '</ul>' +
        (episodes.length ? '<h2>Episodes</h2><ul>' + episodes.map(e => '<li><a href="' + escapeHtml(episodePath(e.slug)) + '">' + escapeHtml(e.title) + '</a> · ' + escapeHtml(formatEpisodeDate(e.published_at)) + '</li>').join('') + '</ul>' : '') + NAV_LINKS + '</main>',
      jsonLd: [breadcrumbJsonLd([['Home', SITE_ORIGIN + '/'], [PODCAST.name, SITE_ORIGIN + '/podcast']]), podcastJsonLd(SITE_ORIGIN)],
    };
  }
  if (segments.length === 1 && STATIC_PAGES[segments[0]]) {
    const page = STATIC_PAGES[segments[0]];
    // The Help page's buyer and seller questions are written out in full for crawlers and AI assistants (same list the page shows people), with FAQPage data.
    const faq = segments[0] === 'help';
    const faqItems = list => list.map(item => '<h3>' + escapeHtml(item.q) + '</h3><p>' + escapeHtml(item.a) + '</p>').join('');
    const faqHtml = faq ? '<section id="faq"><h2>Frequently asked questions</h2>' + faqItems(GENERAL_FAQ) + '</section><section id="memorabilia-faq"><h2>Buying and selling signed memorabilia</h2>' + faqItems(MEMORABILIA_FAQ) + '</section>' : '';
    const extra = (page.paragraphs || []).map(p => '<p>' + escapeHtml(p).replace(/(^|\s)(\/sell\/[a-z0-9-]+)/g, '$1<a href="$2">credabilia.com$2</a>') + '</p>').join('');
    const sections = (page.sections || []).map(s => '<section><h2>' + escapeHtml(s.heading) + '</h2>' +
      (s.paragraphs || []).map(p => '<p>' + escapeHtml(p) + '</p>').join('') +
      (s.steps ? '<ol>' + s.steps.map(([name, text]) => '<li><h3>' + escapeHtml(name) + '</h3><p>' + escapeHtml(text) + '</p></li>').join('') + '</ol>' : '') +
      (s.links ? '<ul>' + s.links.map(([name, href]) => '<li><a href="' + escapeHtml(href) + '">' + escapeHtml(name) + '</a></li>').join('') + '</ul>' : '') + '</section>').join('');
    return { title: page.title, description: page.description, image: DEFAULT_IMAGE, robots: page.robots, body: '<main><h1>' + escapeHtml(page.heading) + '</h1><p>' + escapeHtml(page.text) + '</p>' + extra + sections + faqHtml + NAV_LINKS + '</main>', ...(faq ? { jsonLd: [faqJsonLd()] } : {}) };
  }
  if (segments.length === 1 && !RESERVED_SLUGS.has(segments[0])) {
    const { ok, data: store } = await callRpcChecked('get_storefront', { p_slug: segments[0] });
    if (!ok) return null;
    if (!store) return NOT_FOUND;
    const firstListing = store.listings?.[0];
    const seller = !!(store.listings?.length || store.sales_count);
    const image = firstListing?.media?.[0]?.path ? `${SITE_ORIGIN}/img/item/${firstListing.id}` : store.avatar_path ? `${SUPABASE_URL}/storage/v1/object/public/avatars/${store.avatar_path}` : DEFAULT_IMAGE;
    const about = store.bio ? ' ' + String(store.bio).slice(0, 140) : '';
    const description = (seller ? `Browse ${store.display_name}'s collection on Credabilia${store.sales_count ? ` — ${store.sales_count} sale${store.sales_count === 1 ? '' : 's'}` : ''}.` : `${store.display_name} on Credabilia.`) + about;
    const entries = (store.listings || []).filter(l => l.id && l.title);
    const url = SITE_ORIGIN + '/' + segments[0];
    return {
      title: `${store.display_name} | Credabilia${seller ? ' Storefront' : ''}`, description, image,
      robots: seller || store.bio ? null : 'noindex, follow', // a profile with nothing on it stays out of search results
      body: '<main>' + breadcrumbHtml([['Home', '/'], [store.display_name, null]]) + '<h1>' + escapeHtml(store.display_name) + '</h1><p>' + escapeHtml(description) + '</p>' + (entries.length ? '<ul>' + listItems(entries, false) + '</ul>' : '') + CATEGORY_LINKS + NAV_LINKS + '</main>',
      jsonLd: [breadcrumbJsonLd([['Home', SITE_ORIGIN + '/'], [store.display_name, url]]), ...(entries.length ? [itemListJsonLd(entries)] : [])],
    };
  }
  return null;
}

// ---- Sitemaps ----------------------------------------------------------------------------------------------------------------------------------------------------------
// Public means an active listing from a member in good standing (see sitemap_entries): a new public listing is in the next sitemap, and one that is sold, archived, removed or
// made private is gone from it. lastmod is only written when the database has a real date for the page; home and the information pages have none, so they carry none.
const STATIC_URLS = ['/', '/help', '/terms', '/privacy', '/certificate', '/sell', WHERE_TO_SELL_PATH, '/sell-for-me', '/giveaway-rules', '/podcast'];
const day = value => (value ? String(value).slice(0, 10) : '');

export function sitemapUrls(data, origin = SITE_ORIGIN) {
  const urls = STATIC_URLS.map(path => ({ loc: `${origin}${path}` }));
  // The certificate guides (api/certificate-guide.js): the overview, then one page per issuer.
  urls.push({ loc: `${origin}/certificate/guides` });
  for (const g of GUIDE_LIST) urls.push({ loc: `${origin}${guidePath(g.slug)}` });
  // The autograph guides (api/autograph.js), dated by their last review.
  const signers = Array.isArray(data?.signer_guides) ? data.signer_guides : [];
  urls.push({ loc: `${origin}/autograph` });
  for (const s of signers) urls.push({ loc: `${origin}${signerPath(s.slug)}`, lastmod: s.reviewed });
  // The item price pages (built from every guide, so dated by the newest one) and the how-to articles, also under /autograph/.
  for (const p of ITEM_PAGES) urls.push({ loc: `${origin}${signerPath(p.slug)}`, lastmod: latest(signers) });
  for (const a of ARTICLE_DATA) urls.push({ loc: `${origin}${signerPath(a.slug)}`, lastmod: a.reviewed });
  for (const c of data?.categories || []) if (c.count > 0 && CATEGORIES.includes(c.category)) urls.push({ loc: `${origin}${categoryPath(c.category)}`, lastmod: day(c.lastmod) });
  for (const item of data?.listings || []) urls.push({ loc: `${origin}/item/${item.id}`, lastmod: day(item.updated_at || item.created_at) });
  const stores = data?.storefront_entries?.length ? data.storefront_entries : (data?.storefronts || []).map(slug => ({ slug }));
  for (const s of stores) urls.push({ loc: `${origin}/${s.slug}`, lastmod: day(s.lastmod) });
  for (const e of data?.podcast_episodes || []) urls.push({ loc: `${origin}${episodePath(e.slug)}`, lastmod: day(e.lastmod) });
  // The Kingdom archive (dated by its newest change) and each published story, dated by its real last change.
  if (Array.isArray(data?.kingdom_articles)) {
    const stories = data.kingdom_articles.filter(k => typeof k?.slug === 'string' && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(k.slug));
    const dates = stories.map(k => day(k.updated_at || k.published_on)).filter(Boolean).sort();
    urls.push({ loc: `${origin}/kingdom`, lastmod: dates[dates.length - 1] || '' });
    // The channel's videos page (api/kingdom.js). It changes with every upload, so it carries no date of its own.
    urls.push({ loc: `${origin}/kingdom/videos` });
    for (const k of stories) urls.push({ loc: `${origin}/kingdom/${k.slug}`, lastmod: day(k.updated_at || k.published_on) });
  }
  // Every address exactly once, even if two sources ever name the same page.
  const seen = new Set();
  return urls.filter(u => !seen.has(u.loc) && seen.add(u.loc));
}
const urlsetXml = urls => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map(u => `  <url>\n    <loc>${escapeHtml(u.loc)}</loc>${u.lastmod ? `\n    <lastmod>${escapeHtml(u.lastmod)}</lastmod>` : ''}\n  </url>`).join('\n') + '\n</urlset>\n';

// One file while it fits; above the limit, /sitemap.xml becomes an index of /sitemaps/pages-N.xml files.
export function buildSitemapFiles(data, origin = SITE_ORIGIN, limit = SITEMAP_URL_LIMIT) {
  const urls = sitemapUrls(data, origin);
  if (urls.length <= limit) return { index: null, files: { main: urlsetXml(urls) } };
  const files = {};
  const names = [];
  for (let i = 0; i * limit < urls.length; i++) { const name = `pages-${i + 1}.xml`; names.push(name); files[name] = urlsetXml(urls.slice(i * limit, (i + 1) * limit)); }
  const index = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` + names.map(n => `  <sitemap>\n    <loc>${escapeHtml(`${origin}/sitemaps/${n}`)}</loc>\n  </sitemap>`).join('\n') + '\n</sitemapindex>\n';
  return { index, files };
}
const xmlResponse = (xml, status = 200, cache = 'public, max-age=3600') => new Response(xml, { status, headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': cache } });

// Google Merchant Center product feed (RSS 2.0 + the g: namespace Google requires). Every item here is one-of-a-kind seller-owned memorabilia, so identifier_exists is always false and
// brand/mpn/gtin are deliberately omitted -- submitting those (or leaving identifier_exists at its true default) gets items disapproved for claiming a barcode/brand they don't have.
// condition is always "used": these are resold collectibles, never factory-new retail goods, and Google defaults an omitted condition to "new", which would be wrong for every listing.
// Image links get a 30-day signed expiry (vs. the 7-day one used for link-preview og:image) since Merchant Center can re-check an already-ingested item's image independently of how
// often it re-fetches this feed, and a feed that goes stale between visits means Google quietly stops serving the item rather than erroring loudly.
const IMAGE_SIGN_TTL_FEED = 2592000; // 30 days

async function buildMerchantFeed(origin) {
  const listings = await callRpc('merchant_feed_listings', {});
  const items = await Promise.all((listings || []).map(async l => {
    const image = await signedImageUrl(l.photo_path, IMAGE_SIGN_TTL_FEED);
    if (!image) return null; // Merchant Center requires image_link -- skip rather than submit an item that will just be rejected
    return `  <item>
    <g:id>${escapeHtml(l.id)}</g:id>
    <g:title>${escapeHtml(l.title)}</g:title>
    <g:description>${escapeHtml(l.description)}</g:description>
    <link>${escapeHtml(`${origin}/item/${l.id}`)}</link>
    <g:image_link>${escapeHtml(image)}</g:image_link>
    <g:availability>in_stock</g:availability>
    <g:price>${(l.price_cents / 100).toFixed(2)} USD</g:price>
    <g:condition>used</g:condition>
    <g:identifier_exists>false</g:identifier_exists>
    <g:product_type>${escapeHtml(l.category)}</g:product_type>
    <g:shipping_weight>${l.weight_oz} oz</g:shipping_weight>
  </item>`;
  }));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">\n<channel>\n  <title>Credabilia</title>\n  <link>${origin}</link>\n  <description>Collectibles and memorabilia for sale on Credabilia.</description>\n${items.filter(Boolean).join('\n')}\n</channel>\n</rss>\n`;
}

// ---- HTML for crawlers ------------------------------------------------------------------------------------------------------------------------------------------------
export function injectMeta(html, meta, pageUrl) {
  const social = `<meta name="twitter:title" content="${escapeHtml(meta.title)}" /><meta name="twitter:description" content="${escapeHtml(meta.description)}" /><meta name="twitter:image" content="${escapeHtml(meta.image)}" />`;
  const ld = (Array.isArray(meta.jsonLd) ? meta.jsonLd : meta.jsonLd ? [meta.jsonLd] : []).map(j => '<script type="application/ld+json">' + JSON.stringify(j).replace(/</g, '\\u003c') + '</script>').join('');
  return html
    .replace('<title>Credabilia | The Memorabilia Kingdom</title>', `<title>${escapeHtml(meta.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${escapeHtml(meta.description)}" />`)
    .replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${escapeHtml(pageUrl)}" />`)
    .replace(/<meta property="og:type" content="[^"]*" \/>/, `<meta property="og:type" content="${escapeHtml(meta.ogType || 'website')}" />`)
    .replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${escapeHtml(meta.title)}" />`)
    .replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${escapeHtml(meta.description)}" />`)
    .replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${escapeHtml(pageUrl)}" />`)
    .replace(/<meta property="og:image" content="[^"]*" \/>/, `<meta property="og:image" content="${escapeHtml(meta.image)}" />`)
    .replace('<div id="root"></div>', () => '<div id="root">' + (meta.body || '') + '</div>')
    .replace('</head>', () => `<meta name="robots" content="${escapeHtml(meta.robots || 'index, follow, max-image-preview:large')}" /><meta name="twitter:card" content="summary_large_image" />${social}${ld}</head>`);
}

export default async function middleware(request) {
  if (!SUPABASE_URL || !SUPABASE_KEY) return next();

  const url = new URL(request.url);
  if (url.pathname === '/kingdom' || url.pathname === '/autograph') return next();
  if (url.pathname === '/sitemap.xml' || url.pathname.startsWith('/sitemaps/')) {
    const data = await sitemapData();
    if (!data) return new Response('Sitemap temporarily unavailable', { status: 503, headers: { 'retry-after': '300', 'cache-control': 'no-store' } });
    const [episodes, stories, signers] = await Promise.all([podcastSitemapData(), kingdomSitemapData(), signerSitemapData()]), cache = signers ? undefined : 'no-store';
    const built = buildSitemapFiles({ ...data, podcast_episodes: episodes || [], kingdom_articles: stories || [], signer_guides: signers || [] }, SITE_ORIGIN);
    if (url.pathname === '/sitemap.xml') return xmlResponse(built.index || built.files.main, 200, cache);
    const name = url.pathname.slice('/sitemaps/'.length);
    return built.files[name] ? xmlResponse(built.files[name], 200, cache) : new Response('Not found', { status: 404 });
  }
  if (url.pathname === '/products.xml') {
    const xml = await buildMerchantFeed(url.origin);
    return xmlResponse(xml);
  }
  // Pages the old Credabilia app had and this one does not: a real 410 for everyone (people and crawlers), instead of the app's "Store not found" screen with a 200.
  const moved = redirectTarget(url.pathname);
  if (moved) return new Response(null, { status: 308, headers: { location: new URL(moved + url.search, url).toString(), 'cache-control': 'public, max-age=0, s-maxage=3600' } });
  if (GUIDE_PAGE.test(url.pathname)) return next(); // served by the functions in api/; only their misspelled addresses are handled above
  if (retiredStatus(url.pathname)) return new Response(GONE_PAGE, { status: 410, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'public, max-age=0, s-maxage=3600' } });
  if (!isCrawler(request.headers.get('user-agent'))) return next();

  const meta = await buildMeta(url.pathname);
  if (!meta) return next();

  const origin = await fetch(new URL('/index.html', url));
  if (!origin.ok) return next();
  // The single-page app answers every address with 200, so search engines took made-up addresses (the old Credabilia app's pages) for real ones and kept them listed. For crawlers,
  // an item, storefront or category that does not exist now says 404 and "do not index"; people still get the app as before.
  if (meta === NOT_FOUND) {
    return new Response(await origin.text(), { status: 404, headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex', 'cache-control': 'public, max-age=0, s-maxage=60' } });
  }
  const html = injectMeta(await origin.text(), meta, canonicalUrl(url));
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
