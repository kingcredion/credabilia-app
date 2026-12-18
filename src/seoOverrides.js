// The SEO autopilot's rules. The autopilot (supabase/functions/seo-autopilot) may give an autograph guide a new search title, a new search description and
// a question to open with ("How much is a signed Stephen Curry jersey worth?"). It never writes a price: its wording carries no numbers at all, and the
// answer under the question is built here, from the sales the guide already lists, each with its source. These same rules run twice: when the autopilot
// asks what it may change (api/seo-check.js) and again every time a guide is shown (api/autograph.js), so nothing stored in the database can put an
// unchecked claim on a page. The autopilot cannot change this file.
import { SIGNERS, signerPath } from './signerGuides.js';

const LIMITS = { title: [15, 65], description: [60, 165] };
// Letters, spaces and plain punctuation only: no digits, currency signs, markup, links or addresses.
const PLAIN = /^[\p{L}\p{M} '’&:,.?!()\/;-]+$/u;
// A guide's search wording says what the page covers. It never promises, ranks, sells or gives a verdict.
const BANNED = /guarante|\bbest\b|\bcheap|\bofficial\b|\bauthentic\b|\bgenuine\b|\bapprais|for sale|buy now|\bdeals?\b|discount|\binvest|\btop[- ]rated\b|number one|\bfree\b|\bcertified\b|\blegit|click here|credabilia/i;
const SUBJECT = /autograph|signed|signature|worth|value|price/i;
const plainText = v => typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const fold = v => v.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '').toLowerCase();
// The word a reader would look for: "Ripken" in "Cal Ripken Jr.", "Beatles" in "The Beatles", "Pele" in "Pelé".
const nameWord = name => fold(name).replace(/^the /, '').split(/[ .,-]+/).filter(w => w.length > 2 && !/^(jr|sr|ii|iii|iv)$/.test(w)).pop() || fold(name);

// Wording may only promise what the guide covers: a title about signed guitars needs a guide that talks about guitars. Words with an everyday
// meaning ("check", "baseball player", "auction record") count only where they clearly name an item.
const THINGS = [
  /\b(?:trading |rookie )?cards?\b|\brookies?\b/i, /\b(?:jerseys?|shirts?|kits?)\b/i, /\bgloves?\b/i, /\bhelmets?\b/i, /\bbaseballs\b|\bsigned baseball\b(?! cards?)/i,
  /\bbasketballs\b|\bsigned basketball\b(?! cards?)/i, /\bfootballs\b|\bsigned football\b(?! cards?)/i, /\bbats?\b/i, /\bpucks?\b/i, /\bsticks?\b/i,
  /\b(?:photos?|photographs?|pictures?)\b/i, /\bguitars?\b/i, /\b(?:albums?|vinyl|LPs?)\b/i, /\bposters?\b/i, /\b(?:shoes?|sneakers?|boots?|cleats?)\b/i, /\bletters?\b/i,
  /\bcontracts?\b/i, /\bbooks?\b/i, /\bcomics?\b/i, /\bscripts?\b/i, /\bbelts?\b/i, /\btrunks?\b/i, /\brobes?\b/i, /\b(?:caps?|hats?)\b/i, /\b(?:drawings?|sketch(?:es)?)\b/i,
  /\blyrics?\b/i, /\bdrumheads?\b/i, /\btickets?\b/i, /\bprograms?\b/i,
];
const covers = s => JSON.stringify([s.description, s.teaser, s.summary, s.sales?.map(x => x.item), s.ranges, s.rarity, s.factors, s.checks]);
// A guide's sales rows say "baseball" for one signed baseball; plurals and "signed baseball" in the wording are met by that.
const LOOSE = new Map([[THINGS[4], /\bbaseballs?\b/i], [THINGS[5], /\bbasketballs?\b/i], [THINGS[6], /\bfootballs?\b/i]]);
const strays = (text, signer) => { const named = THINGS.filter(thing => thing.test(text)); if (!named.length) return false; const own = covers(signer); return named.some(thing => !(LOOSE.get(thing) || thing).test(own)); };

export function checkWording(kind, value, signer) {
  const text = plainText(value), [min, max] = LIMITS[kind];
  if (!text) return { reason: 'empty' };
  if (text.length < min || text.length > max) return { reason: 'length' };
  if (!PLAIN.test(text)) return { reason: 'characters' };
  if (BANNED.test(text)) return { reason: 'claim' };
  if (!fold(text).includes(nameWord(signer.name))) return { reason: 'name' };
  if (kind === 'title' && !SUBJECT.test(text)) return { reason: 'subject' };
  if (strays(text, signer)) return { reason: 'item not in the guide' };
  if (/(.)\1{4}/.test(text) || text === text.toUpperCase()) return { reason: 'style' };
  return { text };
}

// The kinds of item a guide can open with. `ask` reads a search phrase, `item` reads a sale's description.
export const FOCUSES = {
  card: { label: 'card', ask: /\b(cards?|rookie)\b/i, item: /\b(rookie|topps|panini|upper deck|fleer|bowman|leaf|donruss|o-pee-chee|goudey|prizm|refractor|trading)\b[^.]*\bcards?\b/i },
  jersey: { label: 'jersey', ask: /\b(jerseys?|shirts?|kits?)\b/i, item: /(?<!new )\bjerseys?\b|(?<!t-)\bshirts?\b/i },
  glove: { label: 'glove', ask: /\bgloves?\b/i, item: /\bgloves?\b/i },
  helmet: { label: 'helmet', ask: /\bhelmets?\b/i, item: /\bhelmets?\b/i },
  baseball: { label: 'baseball', ask: /\b(baseballs?|ball)\b/i, item: /\bbaseballs?\b(?! (?:centennial|cards?|bats?|caps?|gloves?|hall|teams?|games?|club|league|magazine|program|photo|jersey))/i },
  basketball: { label: 'basketball', ask: /\bbasketballs?\b/i, item: /\bbasketballs?\b/i },
  football: { label: 'football', ask: /\bfootballs?\b/i, item: /\bfootballs?\b/i },
  bat: { label: 'bat', ask: /\bbats?\b/i, item: /\bbats?\b/i },
  puck: { label: 'puck', ask: /\bpucks?\b/i, item: /\bpucks?\b/i },
  photo: { label: 'photo', ask: /\b(photos?|photographs?|pictures?)\b/i, item: /\b(photos?|photographs?)\b(?![- ]match)/i },
  guitar: { label: 'guitar', ask: /\bguitars?\b/i, item: /\bguitars?\b/i },
  album: { label: 'album', ask: /\b(albums?|records?|vinyl)\b/i, item: /\balbums?\b(?! page)/i },
  poster: { label: 'poster', ask: /\bposters?\b/i, item: /\bposters?\b/i },
};
const SIGNED = /\b(signed|autograph|signature|inscribed)/i;
// Several pieces sold together, or a piece several people signed, is not a guide to what one signed piece brings.
const LOT = /\blots?\b|\b(collection|group|set|pairs?) of\b|\bsold (?:in one sale|together) with\b|\b(two|three|four|five|six|several|multiple) (?:[\w-]+ ){0,2}(?:baseballs|basketballs|footballs|jerseys|shirts|photos|cards|bats|gloves|helmets|albums|posters|pucks|guitars|items)\b/i;
const SHARED = /\b(?:both|all|each|team|cast|band|multi)[- ]signed\b|\bsigned by (?:all|both|the|\d+|[^;.()]*?(?:,| and ))|\bco-stars?\b|\bteammates?\b/i;
// "signed in silver by Stewart, Sirtis and Frakes": two or more names after "by".
const NAMES = /\bby [A-Z][\w.'’-]*(?: [A-Z][\w.'’-]*)*(?:,| and) [A-Z]/;
// "a robe, with a photo from the signing": the piece is only something that came with the item sold.
const ALONGSIDE = /\b(?:with|about|including|includes|plus)\s+(?:[\w'’-]+\s+){0,4}$|\band an?\s+(?:[\w'’-]+\s+){0,3}$/i;
const cents = price => { const m = /^\$([\d,]+)(?:\.(\d{2}))?$/.exec(price || ''); return m ? Number(m[1].replace(/,/g, '')) * 100 + Number(m[2] || 0) : null; };

// The signed pieces of one kind in a guide's own sales, cheapest first. Lots of several items and pieces the guide does not describe as signed stay out.
export function focusSales(signer, key) {
  const focus = Object.hasOwn(FOCUSES, key) ? FOCUSES[key] : null;
  if (!focus) return [];
  const group = /^The /.test(signer.name);
  const main = x => { const m = focus.item.exec(x.item); return !!m && !ALONGSIDE.test(x.item.slice(0, m.index)); };
  return signer.sales.filter(x => main(x) && SIGNED.test(x.item) && !LOT.test(x.item) && (group || !(SHARED.test(x.item) || NAMES.test(x.item))) && cents(x.price) != null)
    .sort((a, b) => cents(a.price) - cents(b.price));
}
// The kind of item a phrase is about: the one it names first ("lead with the signed shirts ... cards are not useful comparisons" is about shirts).
export const focusFor = query => {
  // A "baseball card" is a card.
  const text = plainText(query).replace(/\b(?:base|foot|basket)ball (?=cards?\b)/gi, '');
  return Object.keys(FOCUSES).map(key => [key, text.search(FOCUSES[key].ask)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1])[0]?.[0] || '';
};

// The opening question and its answer. Every figure is a row of the guide's sales table, restated whole with its source.
export function focusAnswer(signer, key) {
  const rows = focusSales(signer, key);
  if (rows.length < 2) return null;
  const { label } = FOCUSES[key], short = signer.name.replace(/^The /, '');
  const shown = rows.length <= 4 ? rows : [rows[0], rows[1], rows.at(-2), rows.at(-1)];
  const range = rows[0].price === rows.at(-1).price ? `sold for ${rows[0].price}` : `sold for ${rows[0].price} to ${rows.at(-1).price}`;
  return {
    heading: `How much is a signed ${short} ${label} worth?`,
    points: [
      { text: `The ${rows.length} signed ${label}s in the sales below ${range}. What the piece is and what it was used for move the price far more than the signature does, so compare yours with the closest match.` },
      ...shown.map(x => ({ text: `${x.price}: ${x.item} (${x.when}${x.where ? `, ${x.where}` : ''}).`, url: x.url })),
    ],
  };
}

export const signerForPage = page => { const m = /^\/autograph\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(page || ''); return m ? SIGNERS.find(s => s.slug === m[1]) || null : null; };
const defaultTitle = s => s.title || `${s.name} Autograph Value: What It's Worth & How to Check It`;

// What of a proposed change these rules accept, and why the rest was turned down. A hand-written opening (s.answer) is never replaced.
export function reviewOverride(signer, proposal) {
  const accepted = {}, rejected = {};
  for (const kind of ['title', 'description']) {
    if (proposal?.[kind] == null || proposal[kind] === '') continue;
    const { text, reason } = checkWording(kind, proposal[kind], signer);
    if (!text) rejected[kind] = reason;
    else if (text === (kind === 'title' ? defaultTitle(signer) : signer.description)) rejected[kind] = 'unchanged';
    else accepted[kind] = text;
  }
  if (proposal?.focus) {
    if (signer.answer) rejected.focus = 'hand-written';
    else if (focusSales(signer, proposal.focus).length < 2) rejected.focus = 'sales';
    else accepted.focus = proposal.focus;
  }
  return { accepted, rejected };
}

// The guide as it should be shown: the stored change applied where it passes the rules, the guide's own wording everywhere else.
export function withOverride(signer, stored) {
  if (!stored || typeof stored !== 'object') return signer;
  const { accepted } = reviewOverride(signer, stored);
  const answer = accepted.focus ? focusAnswer(signer, accepted.focus) : null;
  if (!accepted.title && !accepted.description && !answer) return signer;
  return { ...signer, ...(accepted.title && { title: accepted.title }), ...(accepted.description && { description: accepted.description }), ...(answer && { answer }) };
}

// The autopilot's question: what may I change on this page? `query` (the search phrase behind the suggestion) and `hint` (the suggested edit, in words)
// only ever pick a kind of item from the list above.
export function checkProposal({ page, title, description, query, hint } = {}) {
  const signer = signerForPage(page);
  if (!signer) return { page: plainText(page).slice(0, 200), known: false, accepted: {}, rejected: {} };
  const { accepted, rejected } = reviewOverride(signer, { title, description, focus: focusFor(query) || focusFor(title) || focusFor(hint) });
  return { page: signerPath(signer.slug), known: true, accepted, rejected, current: { title: defaultTitle(signer), description: signer.description || '', opening: !!signer.answer } };
}
