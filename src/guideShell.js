// The plain HTML page shared by Credabilia's guide pages (api/certificate-guide.js, api/autograph.js): server-rendered, no app code, readable by any search engine.
export const SITE = 'https://credabilia.com';
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const safeHttps = url => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };
const json = data => JSON.stringify(data).replace(/</g, '\u003c');
export const list = items => `<ul>${items.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
export const outLink = (url, text) => { const href = safeHttps(url); return href ? `<a href="${escapeHtml(href)}" rel="noopener">${escapeHtml(text)}</a>` : ''; };
export const breadcrumb = trail => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url })) });

const STYLE = `*{box-sizing:border-box}body{margin:0;background:#faf8f1;color:#192f2b;font:18px/1.65 system-ui,sans-serif}header{background:#fffdf7;padding:.4rem max(6vw,calc((100vw - 46rem)/2));border-bottom:3px solid #cda85d;display:flex;gap:.3rem 1.2rem;align-items:center;flex-wrap:wrap}header a{color:#0b2923;text-decoration:none;font-weight:700}header .logo{margin-right:auto}header img{display:block;width:140px;height:auto}@media(max-width:520px){header .logo{flex-basis:100%}header{padding-bottom:.7rem}}main{max-width:46rem;margin:auto;padding:2.5rem 1.3rem 4rem}h1,h2{font-family:Georgia,serif;line-height:1.12;text-wrap:balance}h1{font-size:clamp(2.1rem,6vw,3.2rem);margin:.5rem 0 1rem}h2{font-size:clamp(1.35rem,3.6vw,1.75rem);margin:2.2rem 0 .5rem}a{color:#1d5a4c}small,.note{color:#53665c}.note{font-size:.9rem}ol li,ul li{margin:.35rem 0}.steps li{margin:.7rem 0}.box{background:#fff;border:1px solid #d6ccb0;border-radius:14px;padding:1rem 1.2rem;margin:1.4rem 0}.cta{display:inline-block;background:#0b2923;color:#faf5de;border:2px solid #cda85d;border-radius:999px;padding:.55rem 1.2rem;font-weight:700;text-decoration:none;margin:.3rem .5rem .3rem 0}.rating{font-weight:700}table{border-collapse:collapse;width:100%;font-size:.95rem}th,td{text-align:left;padding:.5rem .4rem;border-bottom:1px solid #e2d9c2;vertical-align:top}td.price{white-space:nowrap;font-weight:700}.sources{font-size:.85rem;color:#53665c}.sources li{margin:.2rem 0;overflow-wrap:anywhere}footer{max-width:46rem;margin:auto;padding:0 1.3rem 3rem;font-size:.9rem;color:#53665c}footer a{margin-right:1rem}`;
const FOOTER = `<footer><a href="/autograph">Autograph guides</a><a href="/certificate/guides">Certificate guides</a><a href="/certificate">Certificate lookup</a><a href="/">Browse the marketplace</a><a href="/sell">Sell your memorabilia</a><a href="/help">Help</a></footer>`;
const HEADER = `<header><a class="logo" href="/"><img src="/brand/credabilia-logo-crown-preview-v1-optimized.webp" alt="Credabilia home" width="600" height="300"></a><a href="/autograph">Autograph guides</a><a href="/certificate/guides">Certificate guides</a></header>`;

// The wide logo every guide shows when its link is shared in a text or on social media (most apps want about 2:1).
const SHARE_IMAGE = '/brand/credabilia-logo-crown-preview-v1.png';
export const page = ({ title, description, path, jsonLd = [], body, robots }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${robots ? `<meta name="robots" content="${escapeHtml(robots)}">` : ''}
<title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
<link rel="canonical" href="${SITE}${path}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(title)}"><meta property="og:description" content="${escapeHtml(description)}"><meta property="og:url" content="${SITE}${path}">
<meta property="og:site_name" content="Credabilia"><meta property="og:image" content="${SITE}${SHARE_IMAGE}"><meta property="og:image:width" content="1774"><meta property="og:image:height" content="887"><meta property="og:image:alt" content="Credabilia"><meta name="twitter:card" content="summary_large_image">
${jsonLd.map(d => `<script type="application/ld+json">${json(d)}</script>`).join('\n')}
<style>${STYLE}</style><script src="/page-analytics.js" defer></script></head><body>${HEADER}
<main>${body}</main>${FOOTER}</body></html>\n`;

export function sendHtml(res, status, html, cache) { res.statusCode = status; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', cache); res.end(html); }
