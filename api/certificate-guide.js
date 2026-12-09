// Certificate guides: /certificate/guides (how to check any memorabilia certificate, and every issuer we know) and /certificate/<issuer> (how to check one issuer's
// certificate). Written for people who search "JSA certificate lookup", "how to verify a PSA/DNA COA" and the like, so each page is complete, plain HTML.
// Everything said about an issuer comes from its researched profile in src/certificates.js (the same text the item page shows); nothing is added here.
// The only live part is the short list of Credabilia listings carrying that issuer's certificate, which is optional: if it cannot be read, the guide still shows.
import { ISSUERS } from '../src/certificates.js';
import { GUIDE_LIST, guidePath } from '../src/certificateGuides.js';

const SITE = 'https://credabilia.com';
const UPDATED = '2026-12-08';
export const GUIDES = GUIDE_LIST.map(g => ({ ...g, issuer: ISSUERS.find(i => i.id === g.id) })).filter(g => g.issuer?.profile);
export { guidePath };

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHttps = url => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
const json = data => JSON.stringify(data).replace(/</g, '\\u003c');
const list = items => `<ul>${items.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
const outLink = (url, text) => { const href = safeHttps(url); return href ? `<a href="${escapeHtml(href)}" rel="noopener">${escapeHtml(text)}</a>` : ''; };
const breadcrumb = trail => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });

const STYLE = `*{box-sizing:border-box}body{margin:0;background:#faf8f1;color:#192f2b;font:18px/1.65 system-ui,sans-serif}header{background:#0b2923;padding:1rem max(6vw,calc((100vw - 46rem)/2));border-bottom:3px solid #cda85d;display:flex;gap:1.2rem;align-items:center;flex-wrap:wrap}header a{color:#f5dd9d;text-decoration:none;font-weight:700}main{max-width:46rem;margin:auto;padding:2.5rem 1.3rem 4rem}h1,h2{font-family:Georgia,serif;line-height:1.12;text-wrap:balance}h1{font-size:clamp(2.1rem,6vw,3.2rem);margin:.5rem 0 1rem}h2{font-size:clamp(1.35rem,3.6vw,1.75rem);margin:2.2rem 0 .5rem}a{color:#1d5a4c}small,.note{color:#53665c}.note{font-size:.9rem}ol li,ul li{margin:.35rem 0}.steps li{margin:.7rem 0}.box{background:#fff;border:1px solid #d6ccb0;border-radius:14px;padding:1rem 1.2rem;margin:1.4rem 0}.cta{display:inline-block;background:#0b2923;color:#faf5de;border:2px solid #cda85d;border-radius:999px;padding:.55rem 1.2rem;font-weight:700;text-decoration:none;margin:.3rem .5rem .3rem 0}.rating{font-weight:700}table{border-collapse:collapse;width:100%;font-size:.95rem}th,td{text-align:left;padding:.5rem .4rem;border-bottom:1px solid #e2d9c2;vertical-align:top}footer{max-width:46rem;margin:auto;padding:0 1.3rem 3rem;font-size:.9rem;color:#53665c}footer a{margin-right:1rem}`;
const FOOTER = `<footer><a href="/certificate">Certificate lookup</a><a href="/certificate/guides">All certificate guides</a><a href="/">Browse the marketplace</a><a href="/sell">Sell your memorabilia</a><a href="/help">Help</a></footer>`;
const page = ({ title, description, path, jsonLd, body }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${SITE}${path}">
${jsonLd.map(d => `<script type="application/ld+json">${json(d)}</script>`).join('\n')}
<style>${STYLE}</style></head><body><header><a href="/">Credabilia</a><a href="/certificate">Certificate lookup</a><a href="/certificate/guides">Certificate guides</a></header>
<main>${body}</main>${FOOTER}</body></html>\n`;

// What a buyer can do, step by step, for this kind of issuer.
function steps(g) {
  const { issuer, short } = g;
  const site = outLink(issuer.website, `${short}'s website`);
  if (issuer.noNumber) return [
    `Find the certificate or hologram that came with the item. ${short} certificates do not carry a number that can be looked up.`,
    `Contact ${short} directly${site ? ` through ${site}` : ''} with photos of the item and the certificate, and ask whether they issued it.`,
    'Weigh the certificate as one piece of evidence among others: the seller\'s history, clear photos of the signature, and any other authentication.',
  ];
  if (issuer.noLookup) return [
    `Find the letter, certificate or label that came with the item and note any number, ID or date on it.`,
    issuer.howToCheck ? escapeHtml(issuer.howToCheck) : `Contact ${short} directly${site ? ` through ${site}` : ''} and ask them to confirm it.`,
    `${short} has no public online lookup${site ? `, so use ${site} to reach them` : ''}. Send the number, a description and photos of the item.`,
    'Read exactly what the letter claims. A letter about game use, a photo-match or a grade says something different from an autograph certificate.',
  ];
  const lookup = outLink(issuer.lookup, `${short}'s official lookup`);
  return [
    `Find the certificate number. It is printed on the ${short} sticker, label or letter that came with the item. Copy it exactly, including any letters.`,
    `Enter it on ${lookup}. Only ${short}'s own lookup can tell you whether ${short} issued that number.`,
    `Compare the record with the item in front of you: the signer, the type of item and, where the record has one, the photo. A real number on the wrong item is a common trick, because counterfeit labels can reuse genuine numbers.`,
    `Check the number on <a href="/certificate?issuer=${escapeHtml(issuer.id)}">Credabilia's certificate lookup</a> to see whether it appears on more than one listing. A genuine certificate belongs to one item, so the same number on two items is a warning sign.`,
    `If the lookup finds nothing, do not assume the item is fake: some older certificates have no online record. Ask ${short} directly with the number and photos.`,
  ];
}

export function guidePage(g, listings = []) {
  const { issuer, short, slug } = g, p = issuer.profile, hasLookup = !!issuer.lookup;
  const path = guidePath(slug);
  const title = hasLookup ? `${short} Certificate Lookup: How to Verify a ${short} COA | Credabilia` : `How to Verify a ${short} Certificate or Letter | Credabilia`;
  const description = hasLookup
    ? `How to look up a ${short} certificate number, what the record should match, and the warning signs to check before you buy signed memorabilia.`
    : `${short} has no public online lookup. Here is how to check a ${short} certificate or letter, what it does and does not prove, and what to ask before you buy.`;
  const heading = hasLookup ? `How to verify a ${short} certificate` : `How to check a ${short} certificate or letter`;
  const items = (Array.isArray(listings) ? listings : []).filter(l => /^[0-9a-f-]{36}$/i.test(l?.id || '') && l.title).slice(0, 6);
  const links = [outLink(issuer.lookup, `${short} certificate lookup`), outLink(issuer.authenticityPage, `${short} on how it authenticates`), outLink(issuer.website, `${short} website`)].filter(Boolean);
  const reviewed = p.reviewed || issuer.reviewed;
  const body = `<small><a href="/certificate/guides">Certificate guides</a></small>
<h1>${escapeHtml(heading)}</h1>
<p>${escapeHtml(p.summary)}</p>
${hasLookup ? `<p><a class="cta" href="${escapeHtml(safeHttps(issuer.lookup) || '')}" rel="noopener">Open ${escapeHtml(short)}'s lookup &#8599;</a><a class="cta" href="/certificate?issuer=${escapeHtml(issuer.id)}">Check it on Credabilia</a></p>` : ''}
<h2>Step by step</h2>
<ol class="steps">${steps(g).map(s => `<li>${s}</li>`).join('')}</ol>
<div class="box"><strong>What a match does and does not prove.</strong> A number that checks out shows the certificate was issued. It does not prove that the item in your hands is the one that was certified, and no certificate is a guarantee. Treat it as strong evidence, then look at the item, the photos and the seller too.</div>
<h2>What we found about ${escapeHtml(short)}</h2>
${list(p.looked || [])}
<h2>What we could not confirm</h2>
${list(p.couldnt || [])}
<h2>How Credabilia weighs ${escapeHtml(short)} certificates</h2>
<p><span class="rating">${escapeHtml(issuer.rating)} out of 100.</span> ${escapeHtml(p.why)}</p>
<p class="note">This is Credabilia's own rating of how much weight a certificate carries on our listings. It is not a measured accuracy rate, and Credabilia does not authenticate items.</p>
${items.length ? `<h2>Items with a ${escapeHtml(short)} certificate on Credabilia</h2><ul>${items.map(l => `<li><a href="/item/${escapeHtml(l.id)}">${escapeHtml(l.title)}</a></li>`).join('')}</ul>` : ''}
<h2>Selling something with a ${escapeHtml(short)} certificate?</h2>
<p>List it on Credabilia. Add the certificate number and buyers can see it, check it, and see how it counts toward the item's credibility score. You pay a fee only when it sells.</p>
<p><a class="cta" href="/sell">Sell your memorabilia</a></p>
${links.length ? `<h2>Official ${escapeHtml(short)} links</h2><ul>${links.map(l => `<li>${l}</li>`).join('')}</ul>` : ''}
<p class="note">Last reviewed ${escapeHtml(reviewed || UPDATED)}. Statements about ${escapeHtml(short)}'s methods are the company's own unless we say otherwise. Found something out of date? Email support@credabilia.com.</p>`;
  return page({ title, description, path, body, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: heading, description, dateModified: reviewed || UPDATED, url: SITE + path, about: { '@type': 'Organization', name: issuer.name, url: safeHttps(issuer.website) || undefined }, publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    breadcrumb([['Home', SITE + '/'], ['Certificate guides', SITE + '/certificate/guides'], [short, SITE + path]]),
  ] });
}

export function guidesIndexPage() {
  const rows = GUIDES.map(g => `<tr><td><a href="${guidePath(g.slug)}">${escapeHtml(g.short)}</a></td><td>${g.issuer.lookup ? 'Yes' : g.issuer.noNumber ? 'No number to check' : 'No, ask the company'}</td><td>${escapeHtml(g.issuer.rating)}/100</td></tr>`).join('');
  const title = 'How to Verify a Memorabilia Certificate (COA) | Credabilia';
  const description = 'How to check a certificate of authenticity for signed memorabilia: where to look up PSA/DNA, JSA, Beckett and other numbers, what a match proves, and the warning signs.';
  const body = `<h1>How to verify a memorabilia certificate</h1>
<p>A certificate of authenticity (COA) is only as good as the company behind it and the record you can check. Here is how to check one before you buy, and a guide for each company we know.</p>
<h2>Five checks for any certificate</h2>
<ol class="steps">
<li><strong>Who issued it?</strong> Find the company's name on the sticker, hologram or letter. A certificate from the seller itself is a claim, not an independent check.</li>
<li><strong>Look the number up with the issuer.</strong> Most major authenticators have an official online lookup. Use the link in the company's guide below, never a link sent by the seller.</li>
<li><strong>Match the record to the item.</strong> The signer, the item type and, where there is one, the photo in the record should match what you are buying. Counterfeit labels can carry real numbers copied from other items.</li>
<li><strong>Look for the same number twice.</strong> One certificate belongs to one item. <a href="/certificate">Credabilia's certificate lookup</a> shows whether a number appears on more than one listing here.</li>
<li><strong>No record is not proof of a fake.</strong> Some older certificates have no online record, and some companies have no lookup at all. Ask the company directly with the number and photos.</li>
</ol>
<h2>Guides by company</h2>
<table><thead><tr><th>Company</th><th>Public lookup</th><th>Credabilia rating</th></tr></thead><tbody>${rows}</tbody></table>
<p class="note">The rating is Credabilia's own measure of how much weight a certificate carries on our listings, not a measured accuracy rate. Credabilia does not authenticate items.</p>
<h2>Buying or selling on Credabilia</h2>
<p>Every Credabilia listing shows its certificate details, an Item Credibility score, and what members who audit it think. <a href="/">Browse the marketplace</a> or <a href="/sell">list your own item</a>: you pay a fee only when it sells.</p>`;
  return page({ title, description, path: '/certificate/guides', body, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: 'How to verify a memorabilia certificate', description, dateModified: UPDATED, url: SITE + '/certificate/guides', publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    breadcrumb([['Home', SITE + '/'], ['Certificate guides', SITE + '/certificate/guides']]),
  ] });
}

const NOT_FOUND = page({ title: 'Guide not found | Credabilia', description: 'This certificate guide does not exist.', path: '/certificate/guides', jsonLd: [], body: '<h1>Guide not found</h1><p><a href="/certificate/guides">See every certificate guide</a>.</p>' })
  .replace('<head>', '<head><meta name="robots" content="noindex">');

export function createHandler({ env, fetcher = fetch }) {
  const supabaseUrl = env('VITE_SUPABASE_URL'), key = env('VITE_SUPABASE_PUBLISHABLE_KEY');
  const send = (res, status, html, cache) => { res.statusCode = status; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', cache); res.end(html); };
  return async (req, res) => {
    const raw = Array.isArray(req.query?.issuer) ? req.query.issuer[0] : req.query?.issuer;
    if (raw === 'guides' || raw === undefined || raw === '') return send(res, 200, guidesIndexPage(), 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
    const guide = GUIDES.find(g => g.slug === raw);
    if (!guide) return send(res, 404, NOT_FOUND, 'public, max-age=300');
    let listings = [];
    try {
      if (supabaseUrl && key) {
        const r = await fetcher(`${supabaseUrl}/rest/v1/listings?select=id,title&status=eq.active&certificate_issuer=eq.${guide.id}&order=created_at.desc&limit=6`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
        if (r.ok) listings = await r.json();
      }
    } catch { listings = []; }
    return send(res, 200, guidePage(guide, listings), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
  };
}

export default createHandler({ env: name => process.env[name] });
