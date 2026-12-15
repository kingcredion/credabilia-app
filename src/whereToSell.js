// "Where to sell sports memorabilia": one plain page comparing the real options a seller has, Credabilia among them. Written for the question people type into Google and
// ask AI assistants ("where should I sell my signed jersey", "best place to sell sports memorabilia online"), which AI answers build from comparison pages like this one.
// Everything said about another company is a description of how that kind of service works plus a link to its own fee page; their exact fees change, so the page gives
// ranges, says when they were last checked, and tells the reader to confirm on the company's own page. Everything said about Credabilia must match src/faq.js.
import { SITE, escapeHtml, outLink, breadcrumb, page } from './guideShell.js';

export const WHERE_TO_SELL_PATH = '/sell/where-to-sell-sports-memorabilia';
export const WHERE_TO_SELL_TITLE = 'Where to Sell Sports Memorabilia: eBay, Auction Houses, Facebook and Credabilia Compared';
export const WHERE_TO_SELL_DESCRIPTION = 'Where to sell signed and unsigned sports memorabilia in 2026: eBay, Goldin and Heritage, Facebook Marketplace, local shops and Credabilia, with fees, payment protection and which fits what you own.';
const CHECKED = '2026-12-14';

// One row per option. fee: what the seller gives up, in words; buyers: who sees the listing; protection: what happens if the sale goes wrong; best: the kind of item it suits.
export const OPTIONS = [
  {
    name: 'Credabilia', url: 'https://credabilia.com/sell', self: true,
    fee: 'About 13.6% of the sale price plus $0.30 (orders $10 or under) or $0.40 (orders over $10). Free to list. The exact fee is shown before you publish.',
    payout: 'Paid through Stripe after delivery is confirmed and a short protection period (48 hours to 7 days). Managed by Credabilia sellers (15% fee) are paid when tracking shows delivery, or up to 3 days later over $1,000.',
    buyers: 'A smaller, newer marketplace for collectors, with iPhone and Android apps. Fewer buyers than eBay today.',
    protection: 'Payment is held until the buyer receives the item. Listings show certificate details, a certificate lookup and community assessments, which cuts down on "it\'s fake" disputes. Refund requests are reviewed by Credabilia when a seller contests them.',
    best: 'Signed and unsigned memorabilia from about $20 to a few thousand dollars, sellers who want a clear fee and payment protection, and local pickup with a handoff code.',
  },
  {
    name: 'eBay', url: 'https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822',
    fee: 'A final value fee of roughly 13% to 15% of the total (item plus shipping) in the sports memorabilia categories, plus a per-order fee. Some listings carry extra fees. Check eBay\'s selling fees page for the category you use.',
    payout: 'Paid out by eBay after the sale, usually within a few days of the buyer paying.',
    buyers: 'The largest pool of buyers anywhere, and years of sold-listing data you can use to price your item.',
    protection: 'eBay Money Back Guarantee covers the buyer. Sellers can be asked to accept returns, and disputes often go the buyer\'s way. eBay\'s Authenticity Guarantee applies only to some trading cards and other named categories.',
    best: 'Common items with lots of comparable sales, and anyone who wants the biggest audience and can live with buyer-sided disputes.',
  },
  {
    name: 'Goldin, Heritage and other auction houses', url: 'https://goldin.co/',
    fee: 'A seller\'s commission that is negotiated, often 0% to 10% of the hammer price for strong consignments, plus a buyer\'s premium of roughly 15% to 22% charged to the winning bidder, which lowers what bidders are willing to pay. Minimum values apply.',
    payout: 'Weeks after the auction closes, once the buyer has paid.',
    buyers: 'Serious collectors and investors who follow the big auctions. The house photographs, describes and markets the lot for you.',
    protection: 'The house authenticates or vets the lot before it is accepted and handles the buyer. Items are shipped to the house first.',
    best: 'Rare or high-value pieces, usually $5,000 and up: game-used items, vintage signed pieces, major cards. Smaller items are often declined or bundled.',
  },
  {
    name: 'Facebook Marketplace and collector groups', url: 'https://www.facebook.com/help/',
    fee: 'No fee for a local, in-person sale. Shipped orders through Facebook checkout carry a selling fee (reported at 5% to 10% of the order in 2026). Private group sales are fee-free but unprotected.',
    payout: 'Cash in hand for local sales; Facebook pays out shipped orders after delivery.',
    buyers: 'Local buyers and whoever is in the group. Reach depends on the group.',
    protection: 'Little to none for group sales and payment-app transfers. Scams targeting memorabilia sellers (fake payment screenshots, "ship first" requests) are common.',
    best: 'Low-value items, bulky items you would rather hand over in person, and sellers who know the buyer.',
  },
  {
    name: 'Local card and memorabilia shops, dealers and shows', url: null,
    fee: 'No listed fee, but a dealer buys to resell, so expect an offer of roughly 40% to 70% of the retail value depending on the item and how fast it moves.',
    payout: 'Immediately, in cash or by check.',
    buyers: 'One buyer: the dealer. At a show you can get several offers in a day.',
    protection: 'None needed on your side; you are paid on the spot. Get the offer in writing before handing over an item for consignment.',
    best: 'Selling fast, selling a whole collection at once, or items you would rather not photograph and ship.',
  },
];

// The short checklist that applies no matter where the item is sold.
const BEFORE_YOU_SELL = [
  'Know what it is worth. Search completed, sold prices (not asking prices) for the same player, item and certificate company. The Credabilia autograph guides list real sale prices with sources.',
  'Have the certificate ready. A certificate from PSA/DNA, JSA, Beckett or another recognized company, with a number buyers can look up, raises the price and cuts arguments. If the item has no certificate, say so plainly.',
  'Photograph the item, the signature up close, and the certificate. Blurry or cropped photos are the main reason signed items sell for less than they should.',
  'Describe only what you can show. "Signed in person at a 2019 show" with a ticket stub is worth more than "100% authentic" with nothing behind it.',
  'Decide how you will ship. Insure anything over a few hundred dollars and use tracking. On Credabilia the buyer chooses the service and insurance is on by default.',
];

const FAQ = [
  ['Where is the best place to sell sports memorabilia online?', 'It depends on the item\'s value. Most signed memorabilia under a few thousand dollars sells best on a marketplace: eBay for the biggest audience, Credabilia for a clear fee with payment held until delivery and certificate details shown on every listing. Rare pieces worth $5,000 or more usually do better at an auction house such as Goldin or Heritage, even after the fees.'],
  ['How much does it cost to sell sports memorabilia?', 'On eBay plan for roughly 13% to 15% of the total plus a per-order fee. On Credabilia it is about 13.6% plus $0.30 or $0.40, free to list. Auction houses charge a negotiated seller commission and add a buyer\'s premium of about 15% to 22% on top of the winning bid. Local dealers charge no fee but pay a wholesale price.'],
  ['Where can I sell signed memorabilia without getting scammed?', 'Use a platform that holds the buyer\'s payment until the item is delivered, ship only with tracking and insurance, and never ship first on the strength of a payment screenshot. On Credabilia the payment is held until delivery is confirmed, refund disputes are reviewed by Credabilia, and buyers see the certificate details before they buy.'],
  ['Should I get my memorabilia authenticated before selling it?', 'For anything worth more than a few hundred dollars, usually yes. A certificate from a recognized company with a number a buyer can look up typically adds more to the sale price than it costs, and it makes the item sellable at an auction house. Credabilia does not authenticate items itself; its certificate lookup and signature opinion help buyers judge the evidence.'],
  ['Can I sell sports memorabilia locally and still be protected?', 'On Credabilia a seller can offer local pickup: the buyer pays in the app, the two of you meet at a public spot, the buyer inspects the item and then gives you a handoff code that releases the payment. Cash sales at shops and shows are safe because you are paid on the spot; private meetups arranged through social media carry the most risk.'],
];

const row = o => `<tr><th scope="row">${o.self ? '<strong>Credabilia</strong>' : o.url ? outLink(o.url, o.name) : escapeHtml(o.name)}</th><td data-label="What it costs you">${escapeHtml(o.fee)}</td><td data-label="Who protects you">${escapeHtml(o.protection)}</td><td data-label="Best for">${escapeHtml(o.best)}</td></tr>`;
// On a phone the four columns are too narrow to read, so each row becomes a card with the column name above each cell.
const PHONE_STYLE = '<style>@media(max-width:640px){.compare thead{display:none}.compare,.compare tbody,.compare tr,.compare th,.compare td{display:block;width:100%}.compare tr{border:1px solid #d6ccb0;border-radius:14px;background:#fff;padding:.6rem 1rem;margin:1rem 0}.compare th,.compare td{border:0;padding:.35rem 0}.compare th{font-size:1.15rem}.compare td::before{content:attr(data-label);display:block;font-weight:700;font-size:.8rem;color:#53665c;text-transform:uppercase;letter-spacing:.04em;margin-top:.4rem}}</style>';

export function whereToSellPage() {
  const trail = [['Home', SITE + '/'], ['Sell', SITE + '/sell'], ['Where to sell sports memorabilia', SITE + WHERE_TO_SELL_PATH]];
  const article = { '@context': 'https://schema.org', '@type': 'Article', headline: 'Where to sell sports memorabilia', description: WHERE_TO_SELL_DESCRIPTION, url: SITE + WHERE_TO_SELL_PATH, dateModified: CHECKED, author: { '@type': 'Organization', name: 'Credabilia', url: SITE + '/' }, publisher: { '@id': SITE + '/#organization' } };
  const faq = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  const body = `<nav aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/sell">Sell</a> › <span>Where to sell</span></nav>
<h1>Where to sell sports memorabilia</h1>
<p>Signed jerseys, balls, helmets, photos, cards and game-used pieces all sell, but not all in the same place. This page compares the five ways collectors actually sell, what each one costs, who protects you if something goes wrong, and which fits the item you have. It is written by Credabilia, a marketplace that is one of the options below, so read the Credabilia row the way you would read any company's description of itself.</p>
<p class="note">Fees checked ${CHECKED}. Other companies change their fees; confirm the current rate on each company's own page before you list.</p>
<h2>The five options, side by side</h2>
${PHONE_STYLE}<table class="compare"><thead><tr><th scope="col">Where</th><th scope="col">What it costs you</th><th scope="col">Who protects you</th><th scope="col">Best for</th></tr></thead><tbody>${OPTIONS.map(row).join('')}</tbody></table>
<h2>Pick by what the item is worth</h2>
<ul>
<li><strong>Under $100:</strong> a marketplace or a local sale. Fees on an auction house would eat the whole price, and most houses will not take it.</li>
<li><strong>$100 to $5,000:</strong> a marketplace. eBay gives the most buyers; Credabilia gives a clear fee, payment held until delivery and certificate details shown up front. Listing on more than one is fine as long as you remove the item everywhere the moment it sells.</li>
<li><strong>$5,000 and up, or a rare piece:</strong> talk to Goldin, Heritage, Lelands or another auction house. The buyer's premium and the wait are the price of reaching the bidders who pay the most. A dealer offer is the fast alternative, at a lower price.</li>
<li><strong>A whole collection:</strong> a dealer, a show, or Credabilia's <a href="/sell-for-me">managed listing service</a>, where you send photos, Credabilia writes the listings and handles buyers, and you keep the items and ship when they sell.</li>
</ul>
<h2>Before you sell anywhere</h2>
<ol class="steps">${BEFORE_YOU_SELL.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ol>
<h2>How selling on Credabilia works</h2>
<p>Credabilia is a US marketplace and app for sports and entertainment memorabilia, signed and unsigned, run by Credabilia LLC in Las Vegas. You add a photo, the app reads it and drafts the title and description, you add the certificate details and a fixed price or auction, and the listing is free to publish. When it sells, the buyer's payment is held until delivery is confirmed, then you are paid through Stripe. The fee is about 13.6% plus $0.30 or $0.40, shown before you publish. Buyers see the certificate lookup, a credibility score and community assessments on every listing, so your item carries its evidence with it.</p>
<p><a class="cta" href="/sell">Sell on Credabilia</a> <a class="cta" href="/help#faq">Fees and payment protection</a></p>
<h2>Common questions</h2>
${FAQ.map(([q, a]) => `<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join('')}
<h2>Related guides</h2>
<ul><li><a href="/autograph">Autograph values and how to check them</a>: real sale prices for famous signers, with sources.</li><li><a href="/certificate/guides">How to verify a memorabilia certificate</a>: a guide for each authentication company.</li><li><a href="/help">Help Center</a>: fees, shipping, refunds and how payment protection works.</li></ul>`;
  return page({ title: WHERE_TO_SELL_TITLE + ' | Credabilia', description: WHERE_TO_SELL_DESCRIPTION, path: WHERE_TO_SELL_PATH, jsonLd: [breadcrumb(trail), article, faq], body });
}
