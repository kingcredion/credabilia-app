// The how-to articles under /autograph/ ("How to tell if an autograph is real", "PSA vs JSA vs Beckett"). Plain data rendered by articlePage(); every fact that is
// not common sense carries the URL of the page it came from, shown as a small source link, and the sources are listed at the end.
import { SITE, escapeHtml, safeHttps, breadcrumb, page } from './guideShell.js';
import { ARTICLE_DATA } from './autographArticleData.js';

export const ARTICLES = ARTICLE_DATA;
const path = slug => `/autograph/${slug}`;
const host = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const cite = url => { const href = safeHttps(url); return href ? ` <a class="note" href="${escapeHtml(href)}" rel="noopener nofollow">(${escapeHtml(host(href))})</a>` : ''; };
// Text may hold internal links written as [words](/path); nothing else is turned into HTML.
const inline = text => escapeHtml(text).replace(/\[([^\]]+)\]\((\/[a-z0-9/#?=&-]*)\)/g, (_, words, href) => `<a href="${href}">${words}</a>`);
const point = p => typeof p === 'string' ? inline(p) : `${p.lead ? `<strong>${inline(p.lead)}</strong> ` : ''}${inline(p.text)}${cite(p.url)}`;

function section(s) {
  let html = `<h2>${escapeHtml(s.h)}</h2>`;
  for (const para of s.paragraphs || []) html += `<p>${point(para)}</p>`;
  if (s.steps) html += `<ol class="steps">${s.steps.map(p => `<li>${point(p)}</li>`).join('')}</ol>`;
  if (s.points) html += `<ul>${s.points.map(p => `<li>${point(p)}</li>`).join('')}</ul>`;
  if (s.table) html += `<table><thead><tr>${s.table.head.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map(r => `<tr>${r.map(c => `<td>${point(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  if (s.note) html += `<p class="note">${inline(s.note)}</p>`;
  return html;
}

export const sourcesOf = a => {
  const urls = [];
  const walk = p => { if (p && typeof p === 'object' && p.url) urls.push(p.url); };
  for (const s of a.sections) { for (const k of ['paragraphs', 'steps', 'points']) (s[k] || []).forEach(walk); (s.table?.rows || []).flat().forEach(walk); }
  return [...new Set(urls.filter(u => safeHttps(u)))];
};

export function articlePage(a) {
  const p = path(a.slug), sources = sourcesOf(a);
  const body = `<small><a href="/autograph">Autograph guides</a></small>
<h1>${escapeHtml(a.heading)}</h1>
<p>${inline(a.intro)}</p>
<div class="box"><p><strong>Short answer:</strong> ${inline(a.answer)}</p></div>
${a.sections.map(section).join('\n')}
${a.faq?.length ? `<h2>Common questions</h2>${a.faq.map(f => `<h3>${escapeHtml(f.q)}</h3><p>${inline(f.a)}</p>`).join('')}` : ''}
<h2>Keep reading</h2>
<ul>${a.related.map(r => `<li><a href="${escapeHtml(r.href)}">${escapeHtml(r.text)}</a></li>`).join('')}</ul>
<p><a class="cta" href="/">Browse the marketplace</a><a class="cta" href="/sell">Sell your memorabilia</a></p>
${sources.length ? `<h2>Sources</h2><ol class="sources">${sources.map(u => `<li><a href="${escapeHtml(u)}" rel="noopener nofollow">${escapeHtml(a.titles?.[u] || host(u))}</a></li>`).join('')}</ol>` : ''}
<p class="note">Last reviewed ${escapeHtml(a.reviewed)}. Prices and services change; check each company's own page before you send anything. Found something out of date? Email support@credabilia.com.</p>`;
  const plain = s => String(s).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  return page({ title: `${a.title} | Credabilia`, description: a.description, path: p, body, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: a.heading, description: a.description, dateModified: a.reviewed, url: SITE + p, publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    ...(a.faq?.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ q: a.heading, a: a.answer }, ...a.faq].map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plain(f.a) } })) }] : []),
    breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph'], [a.heading, SITE + p]]),
  ] });
}
