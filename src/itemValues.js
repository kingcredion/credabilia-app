// "What is a signed baseball worth?" and the like: one page per kind of item, built only from the real, sourced sales already in the autograph guides
// (src/signerGuides.js). Nothing here is a new price: each sale is sorted by the first object its description names, then summed up per signer, with a link to the
// guide that holds the sale and its source. Written for searches like "signed baseball value", "signed jersey worth" and "are autographed photos worth anything".
import { SIGNERS, signerPath } from './signerGuides.js';
import { SPORT_RINGS } from './guideNeighbors.js';
import { SITE, escapeHtml, safeHttps, breadcrumb, page } from './guideShell.js';

const BASEBALL = new Set(SPORT_RINGS[0]), FOOTBALL = new Set(SPORT_RINGS[2]), GOLF = new Set(SPORT_RINGS[4]);

// Object words, each with the kind it stands for. The earliest one in a description decides what the item is ("Ball ... with photos of Rose at the signing" is a ball,
// "Photo of Ruth holding a ball" is a photo). Words that only ever mean something else ("T-shirt", "polo shirt", "first-day cover") sit under 'other'.
const NOUNS = [
  ['baseball', /\b(?:baseball|ball)s?\b(?!['’])/i],
  ['basketball', /\bbasketballs?\b/i],
  ['football', /\b(?:football|helmet|mini-helmet)s?\b/i],
  ['jersey', /\b(?:jersey|shirt|uniform)s?\b/i],
  ['photo', /\b(?:photo|photograph|picture)s?\b(?!-?match)/i],
  ['card', /\bcards?\b/i],
  ['glove', /\bgloves?\b/i],
  ['other', /\b(?:bats?|cover|program|ticket|check|letter|document|contract|book|album|record|lp|poster|print|lithograph|painting|cut|slip|index|page|postcard|menu|magazine|envelope|swatch|costume|polo|t-shirt|cap|hat|bobblehead|display|shadowbox|plaque|guitar|vinyl|sneakers?|shoes?|cleats?|trunks|robe|belt|sketch|drawing|note|boots?|mask|bandana|tights|trophy|medal|ring|hat|headband|towel|bandanna|figure|statue|sticks?|booklet|passport|bats?)\b/i],
];
// Sales of several things at once say nothing about one item's price.
const BUNDLE = /\b(?:lots?|pair of|two-item|two items|three|four|five|six|seven|eight|nine|ten|eleven|twelve|several|both)\b/i;

export function kindOf(item, slug) {
  const text = String(item || '');
  if (BUNDLE.test(text)) return null;
  // Only items the description says were signed: a guide can list an unsigned record piece (the "Last Dance" jersey) for context.
  if (!/sign|autograph|inscri/i.test(text) || /unsigned|not signed|not describe\w* (?:it |them )?as signed/i.test(text)) return null;
  if (/\bcover\b/i.test(text)) return 'other';
  if (/\bcards?\b/i.test(text)) return 'card';
  let best = null, at = Infinity;
  for (const [kind, re] of NOUNS) { const m = re.exec(text); if (m && m.index < at) { at = m.index; best = kind; } }
  if (best === 'baseball' && /^baseball bats?\b/i.test(text.slice(at))) return 'other';
  // "Ball" alone is a baseball only in a baseball guide; anywhere else (an NBA ball, a golf ball) the word "baseball" has to be there.
  if (best === 'baseball' && !BASEBALL.has(slug) && !/\bbaseballs?\b/i.test(text)) return 'other';
  if (best === 'football' && !FOOTBALL.has(slug)) return 'other';
  if (best === 'jersey' && GOLF.has(slug)) return 'other';
  return best;
}

export const dollars = price => { const m = /^\$(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d+)?$/.exec(String(price || '').trim()); return m ? Number(m[1].replace(/,/g, '')) : null; };
const fmt = n => '$' + Math.round(n).toLocaleString('en-US');
const quantile = (sorted, q) => { const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); };

// Every priced sale of one kind, with its signer.
export function salesOf(kind, signers = SIGNERS) {
  const out = [];
  for (const s of signers) for (const sale of s.sales || []) {
    const value = dollars(sale.price);
    if (value && kindOf(sale.item, s.slug) === kind) out.push({ ...sale, value, signer: s });
  }
  return out;
}

export const ITEM_PAGES = [
  {
    slug: 'signed-baseball-value', kind: 'baseball', noun: 'signed baseball', plural: 'signed baseballs',
    title: 'What Is a Signed Baseball Worth? Real Sale Prices by Player',
    heading: 'What is a signed baseball worth?',
    factors: [
      'Who signed it comes first. A ball signed by Babe Ruth, Lou Gehrig or Christy Mathewson is a different market from one signed by a modern star or a celebrity.',
      'One name or many. A ball signed by one star alone (single-signed) is the classic collectible. Team balls are priced by the names on them and how clear each one is.',
      'Where it is signed. The sweet spot, the narrow panel between the seams, is the spot collectors prefer for a single signature; sale descriptions point out when a signature is on a side panel instead.',
      'How it has aged. Toning, soiling and a faded signature all show up in the descriptions of the cheaper balls. PSA/DNA and JSA grade the signature and the ball from 1 to 10.',
      'What is written. Inscriptions like "HOF 74" or a famous date often add to the price; jokes and slogans sell as novelties.',
      'Proof. A letter or label from PSA/DNA, JSA or Beckett is what nearly every sale on this page carried. A ball from the 1920s and 30s also has to be the right kind of ball for its date.',
    ],
  },
  {
    slug: 'signed-jersey-value', kind: 'jersey', noun: 'signed jersey', plural: 'signed jerseys',
    title: 'What Is a Signed Jersey Worth? Replica vs Game-Worn Prices by Player',
    heading: 'What is a signed jersey worth?',
    factors: [
      'Replica or game-worn. This is the biggest split on the page. A store-bought replica signed by the player sells like a signed photo with a bigger frame; a jersey worn in a game, and proven to be, can sell for hundreds of times more.',
      'Proof of wear. Game-worn prices depend on a photo-match (pictures showing that exact jersey in a game) or a team or league letter. "Sold as match worn" without that proof is a claim, not a fact.',
      'Where it is signed. Signatures on the back number, in silver or black marker, are the usual style; a signature that has bled or faded lowers the price.',
      'The moment. A jersey tied to a debut, a record or a championship sells for far more than one from an ordinary game.',
      'Certificates. PSA/DNA, JSA, Beckett, Fanatics, Upper Deck, Steiner and MLB holograms appear most often in these sales.',
    ],
  },
  {
    slug: 'signed-football-value', kind: 'football', noun: 'signed football or helmet', plural: 'signed footballs and helmets',
    title: 'What Is a Signed Football or Helmet Worth? Real Sale Prices by Player',
    heading: 'What is a signed football or helmet worth?',
    factors: [
      'Full-size helmet, mini helmet or ball. They are separate markets, so compare a full-size helmet with other full-size helmets, not with a mini helmet or a ball.',
      'Game-used or not. A helmet or ball used in a real game, with proof, sits in its own price range far above store-bought pieces.',
      'Single or team-signed. A ball signed by a whole championship team is priced by the names on it.',
      'Inscriptions and numbers. "HOF", Super Bowl and stat inscriptions are common and help, as do low limited-edition numbers.',
      'Proof. PSA/DNA, JSA, Beckett, Steiner, Upper Deck and Fanatics certificates appear most often in these sales.',
    ],
  },
  {
    slug: 'signed-photo-value', kind: 'photo', noun: 'signed photo', plural: 'signed photos',
    title: 'Are Autographed Photos Worth Anything? Real Signed Photo Prices',
    heading: 'Are autographed photos worth anything?',
    factors: [
      'Yes, but it depends almost entirely on who signed it. A signed photo is the most common autograph there is, so the person matters more than the photo.',
      'The image. A famous moment (a knockout, a home run, a movie scene) sells for more than a plain portrait of the same person.',
      'Size and condition. 8x10 is the usual size. Creases, fading, stains and a signature that has smeared lower the price.',
      'A personal note. Many collectors prefer a plain signature to one written "To Bob", unless the person it is written to is famous too: Marilyn Monroe\'s photo inscribed to Joe DiMaggio is one of the top sales on this page.',
      'Signed or printed. Many photos sold as signed carry a printed copy of a signature. See how to tell below.',
    ],
  },
];

const table = rows => `<table><thead><tr><th>Signer</th><th>Sales</th><th>Middle price</th><th>Range</th></tr></thead><tbody>${rows}</tbody></table>`;

export function itemValuePage(p, signers = SIGNERS) {
  const sales = salesOf(p.kind, signers);
  const values = sales.map(s => s.value).sort((a, b) => a - b);
  const bySigner = new Map();
  for (const s of sales) { const list = bySigner.get(s.signer) || []; list.push(s.value); bySigner.set(s.signer, list); }
  const signerRows = [...bySigner.entries()].map(([signer, list]) => { const v = list.sort((a, b) => a - b); return { signer, n: v.length, mid: quantile(v, 0.5), lo: v[0], hi: v[v.length - 1] }; })
    .sort((a, b) => b.mid - a.mid);
  const top = [...sales].sort((a, b) => b.value - a.value).slice(0, 8);
  const path = signerPath(p.slug);
  const n = values.length, mid = n ? quantile(values, 0.5) : 0, q1 = n ? quantile(values, 0.25) : 0, q3 = n ? quantile(values, 0.75) : 0;
  const under500 = values.filter(v => v < 500).length;
  const description = `${n} real sales of ${p.plural} by ${bySigner.size} famous signers: the middle half sold for ${fmt(q1)} to ${fmt(q3)}. Prices by player, the records, and what moves the price.`;
  const answer = `Across ${n} sales of ${p.plural} in our guides, the middle price was ${fmt(mid)}, and half of them sold for between ${fmt(q1)} and ${fmt(q3)}. ${under500} of the ${n} sold for under $500. The highest, ${fmt(values[n - 1] || 0)}, is listed with the other records below: those are rare pieces from the biggest names, with the strongest proof.`;
  const body = `<small><a href="/autograph">Autograph guides</a></small>
<h1>${escapeHtml(p.heading)}</h1>
<div class="box"><p><strong>Short answer:</strong> ${escapeHtml(answer)}</p><p class="note">Every price here is a real sale already listed in one of our ${signers.length} autograph guides, with its source on the guide's page. Some include the auction's buyer's premium and some do not, so treat them as a guide to the range, not an appraisal.</p></div>
<h2>What moves the price</h2>
<ul>${p.factors.map(f => `<li>${escapeHtml(f)}</li>`).join('')}</ul>
<h2>${escapeHtml(p.plural[0].toUpperCase() + p.plural.slice(1))}: prices by signer</h2>
<p>Middle price is the price in the middle of that signer's sales. Click a name for every sale, its source, and how to check that person's signature.</p>
${table(signerRows.map(r => `<tr><td><a href="${signerPath(r.signer.slug)}">${escapeHtml(r.signer.name)}</a></td><td>${r.n}</td><td class="price">${fmt(r.mid)}</td><td>${r.n > 1 ? `${fmt(r.lo)} to ${fmt(r.hi)}` : fmt(r.lo)}</td></tr>`).join(''))}
<h2>The highest prices</h2>
<ol>${top.map(s => `<li><strong>${escapeHtml(s.price)}</strong>, ${escapeHtml(s.signer.name)}: ${escapeHtml(s.item)} (${escapeHtml(s.when)}, ${escapeHtml(s.where)})${safeHttps(s.url) ? ` <a class="note" href="${escapeHtml(safeHttps(s.url))}" rel="noopener nofollow">source</a>` : ''}</li>`).join('')}</ol>
<h2>Before you buy or sell one</h2>
<ul>
<li>Check the certificate number with the company that issued it: <a href="/certificate/guides">how to verify PSA/DNA, JSA, Beckett and other certificates</a>.</li>
<li>Make sure it is really hand-signed and not printed, stamped or machine-signed: <a href="${signerPath('how-to-tell-if-an-autograph-is-real')}">how to tell if an autograph is real</a>.</li>
<li>Price it from sold results for the same signer and the same kind of item, not from asking prices.</li>
</ul>
<h2>Other item guides</h2>
<ul>${ITEM_PAGES.filter(x => x.slug !== p.slug).map(x => `<li><a href="${signerPath(x.slug)}">${escapeHtml(x.heading)}</a></li>`).join('')}<li><a href="/autograph">How much is an autograph worth?</a></li></ul>
<p><a class="cta" href="/">Browse the marketplace</a><a class="cta" href="/sell">Sell your ${escapeHtml(p.noun.replace(/ or .*/, ''))}</a></p>`;
  return page({ title: `${p.title} | Credabilia`, description, path, body, have: `Have a ${p.noun} to sell?`, jsonLd: [
    { '@context': 'https://schema.org', '@type': 'Article', headline: p.heading, description, url: SITE + path, dateModified: latest(signers), publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE } },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', name: p.heading, acceptedAnswer: { '@type': 'Answer', text: answer } }] },
    breadcrumb([['Home', SITE + '/'], ['Autograph guides', SITE + '/autograph'], [p.heading, SITE + path]]),
  ] });
}

// The newest review date of any guide: these pages change whenever a guide does.
export const latest = (signers = SIGNERS) => signers.map(s => s.reviewed).filter(Boolean).sort().pop() || '';

// The numbers behind "How much is an autograph worth?" on /autograph: every priced sale in every guide.
export function allSalesSummary(signers = SIGNERS) {
  const values = [];
  for (const s of signers) for (const sale of s.sales || []) { const v = dollars(sale.price); if (v && !BUNDLE.test(sale.item || '')) values.push(v); }
  values.sort((a, b) => a - b);
  const n = values.length;
  return { n, signers: signers.length, mid: quantile(values, 0.5), q1: quantile(values, 0.25), q3: quantile(values, 0.75), under500: values.filter(v => v < 500).length, under1000: values.filter(v => v < 1000).length, fmt };
}
