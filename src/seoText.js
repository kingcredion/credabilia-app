import { ISSUERS } from './certificates.js';
import { GUIDE_LIST, guidePath, LOOKUP_NOTE, LOOKUP_GUIDES_HEADING } from './certificateGuides.js';
import { HANDLED_STEPS, HANDLED_FEE, HANDLED_PAID } from './handledText.js';

// Search-result text for a listing, shared by the crawler layer (middleware.js) and the app itself, so the title and description a visitor's browser carries are the same
// ones a search engine is given.
export const SITE_NAME = 'Credabilia';
const money = cents => (typeof cents === 'number' ? '$' + (cents / 100).toFixed(2) : '');

// Cut at a word boundary so a description never ends mid-word.
export function shorten(text, max) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  return cut.slice(0, Math.max(cut.lastIndexOf(' '), 40)).replace(/[\s,.;:–—-]+$/, '') + '…';
}

export const issuerName = item => {
  if (!item.certificate_issuer) return null;
  if (item.certificate_issuer === 'other') return item.certificate_company || null;
  return ISSUERS.find(i => i.id === item.certificate_issuer)?.name || null;
};

// Title, description and image text derived from real listing data. Nothing is invented: a missing field is simply left out, authentication is never claimed (a certificate is
// described as "listed" with its issuer), and the giveaway prize says plainly that it is not for sale.
export function listingSeo(item) {
  const attrs = item.attributes || {};
  const subject = typeof attrs.subject === 'string' ? attrs.subject.trim() : '';
  const base = subject && !item.title.toLowerCase().includes(subject.toLowerCase()) ? `${item.title} – ${subject}` : item.title;
  const title = `${shorten(base, 62)} | ${SITE_NAME}`;
  const cert = issuerName(item);
  let description;
  if (item.giveaway_prize) {
    description = shorten(`${item.title} is the prize in the Credabilia giveaway. Not for sale. See the official rules and how to enter free.`, 155);
  } else {
    const facts = [attrs.sport, attrs.team, attrs.year].filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()).join(' · ');
    const parts = [`Explore ${item.title} on ${SITE_NAME}.`, money(item.price_cents) && `${item.listing_type === 'auction' ? 'Current price' : 'Price'} ${money(item.price_cents)}.`, facts && facts + '.', cert && item.certificate_has_number ? `${cert} certificate number listed.` : '', item.description];
    description = shorten(parts.filter(Boolean).join(' '), 155);
  }
  const alt = [item.title, subject && !item.title.toLowerCase().includes(subject.toLowerCase()) ? subject : '', item.category ? `${item.category} memorabilia` : ''].filter(Boolean).join(' – ');
  return { title, description, alt };
}


export const HOME_DESCRIPTION = 'Credabilia is a marketplace and app to buy and sell sports memorabilia, autographs and collectibles. Free to list, payment held until delivery, certificate details on every listing.';
// What Credabilia is, in plain sentences, for search engines and AI assistants reading the home page (middleware.js). Every fact here must match src/faq.js.
export const HOME_ABOUT = [
  'Credabilia, also called The Memorabilia Kingdom, is a US online marketplace and app for buying and selling sports and entertainment memorabilia, signed and unsigned: jerseys, balls, helmets, photos, trading cards, game-used items, comics, art and historical pieces. It is run by Credabilia LLC in Las Vegas, Nevada, and the "Credabilia: Sell & Buy" app is on the Apple App Store and Google Play.',
  'Selling is free to list. The seller pays a platform fee only when an item sells, about 13.6% of the price plus $0.30 for orders $10 or under or $0.40 for orders over $10, shown before publishing. The app reads the item photo and drafts the title and description. Listings can be fixed price or auction, shipped with a label from the app or handed over at a local pickup with a handoff code.',
  'Buying is protected by a payment hold: the buyer\'s money is held until delivery is confirmed by tracking, then the seller is paid through Stripe, for most sellers after a short protection period. Every listing shows the certificate details the seller provided (PSA/DNA, JSA, Beckett and other companies), a certificate lookup that flags a number used on more than one item, a credibility score and community assessments. Credabilia does not authenticate items itself.',
];
export const STATIC_PAGES = {
  help: { title: 'Help Center | Credabilia', description: 'Answers about buying, selling, shipping, payment protection, certificates and community audits on Credabilia.', heading: 'Credabilia Help Center', text: 'Answers about buying, selling, shipping, how your payment is held until delivery, certificates of authenticity and community audits.' },
  terms: { title: 'Terms of Service | Credabilia', description: 'The terms for buying and selling on Credabilia, including payment holds, refunds, shipping and certificates.', heading: 'Credabilia Terms of Service', text: 'The terms for buying and selling on Credabilia, including how payments are held until delivery, refunds, shipping and certificates.' },
  privacy: { title: 'Privacy Policy | Credabilia', description: 'How Credabilia collects, uses and protects your information.', heading: 'Credabilia Privacy Policy', text: 'How Credabilia collects, uses and protects your information.' },
  certificate: { title: 'Certificate lookup | Credabilia', description: 'Search a certificate number from PSA/DNA, JSA, Beckett (BAS) and other issuers to see whether it appears on a Credabilia listing.', heading: 'Certificate lookup', text: 'Search a certificate number from PSA/DNA, JSA, Beckett (BAS) and other issuers to see whether it appears on a Credabilia listing.', paragraphs: [LOOKUP_NOTE], sections: [{ heading: LOOKUP_GUIDES_HEADING, links: GUIDE_LIST.map(g => [g.short, guidePath(g.slug)]) }] },
  'giveaway-rules': { title: 'Giveaway Official Rules | Credabilia', description: 'Official rules for the Credabilia giveaway: no purchase necessary, how to enter, how tickets and odds work, eligibility and how the winner is chosen.', heading: 'Credabilia Giveaway Official Rules', text: 'Official rules for the Credabilia giveaway. No purchase necessary. Includes how to enter, free email entry, how tickets and odds work, eligibility, the prize and how the winner is chosen.' },
  sell: {
    title: 'Sell Sports Memorabilia Online | Credabilia', description: 'Sell signed and unsigned sports memorabilia and collectibles on Credabilia. Free to list, about 13.6% only when it sells, payment held until delivery, paid through Stripe.', heading: 'Sell your memorabilia on Credabilia', text: 'List signed and unsigned sports memorabilia and collectibles. Free to list; you pay a fee only when the item sells. You are paid through Stripe after delivery, and item credibility scores help buyers trust your listing.',
    paragraphs: [
      'How it works: add a photo and the app reads it and drafts the title and description. Add the certificate details if the item has a certificate, choose a fixed price or an auction, and publish. When it sells, the buyer pays Credabilia, you ship with a label from the app (or meet for a local pickup and enter the buyer\'s handoff code), and you are paid through Stripe after delivery is confirmed and a short protection period.',
      'What it costs: nothing to list. When an item sells, the platform fee is about 13.6% of the price plus $0.30 for orders $10 or under or $0.40 for orders over $10, always shown before you publish. Shipping is paid by the buyer unless you offer free shipping. Sales tax, where it applies, is charged to the buyer, not to you.',
      'Who buys: collectors on the Credabilia website and the "Credabilia: Sell & Buy" app for iPhone and Android. Every listing shows your certificate details, a credibility score and community assessments, so buyers can see the evidence before they ask.',
      'Not sure where to sell? Read our comparison of eBay, auction houses, Facebook Marketplace, local dealers and Credabilia, with fees and protection for each, at /sell/where-to-sell-sports-memorabilia. Have a whole collection? With Managed by Credabilia you send photos, we write the listings, answer buyers and take payment, and you keep the items at home and ship when something sells. 15% only on sales.',
    ],
  },
  'sell-for-me': { title: 'Managed by Credabilia: we list and sell it for you', description: 'Too much memorabilia to list yourself? Credabilia lists your items, answers buyers and takes payment. Free to list, 15% only when something sells.', heading: 'Managed by Credabilia', text: 'Credabilia lists your memorabilia, answers buyers and takes payment for you. Your items stay with you until they sell. Free to list, 15% only when something sells.', sections: [
    { heading: 'How it works', steps: HANDLED_STEPS }, { heading: HANDLED_FEE[0], paragraphs: [HANDLED_FEE[1]] }, { heading: HANDLED_PAID[0], paragraphs: HANDLED_PAID.slice(1) },
  ] },
};
export const CATEGORY_INTRO = {
  Sports: 'Signed jerseys, balls, helmets, gloves, trading cards and other sports memorabilia, listed by collectors and sellers.',
  Comics: 'Comic books, graded issues, signed covers and related collectibles, listed by collectors and sellers.',
  Art: 'Original and signed artwork, prints and framed pieces, listed by collectors and sellers.',
  Entertainment: 'Movie, television and music memorabilia, props and signed pieces, listed by collectors and sellers.',
  History: 'Historical documents, artifacts and signed pieces, listed by collectors and sellers.',
};

export const categoryDescription = (name, count) => count
  ? `Browse ${count} ${name.toLowerCase()} memorabilia and collectible listing${count === 1 ? '' : 's'} on ${SITE_NAME}, with photos, prices and seller storefronts.`
  : `${name} memorabilia and collectibles on ${SITE_NAME}. ${CATEGORY_INTRO[name]}`;
