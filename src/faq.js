// Buyer and seller questions written around what people actually type into Google and AI assistants (Google search suggestions and Google Trends, December 2026):
// "how to tell if signed memorabilia is real", "where to buy authentic sports memorabilia online", "sell sports memorabilia online", "game used vs signed",
// "sports memorabilia authentication" (PSA/DNA, JSA, Beckett), "is it safe to buy autographed memorabilia online".
// One list feeds both the Help page people read and the plain-HTML copy and FAQPage data that crawlers and AI assistants get (middleware.js), so the two never drift apart.
// Every answer must stay true to how Credabilia works: it does not authenticate or appraise items itself, and community assessments are opinions, not authentication.
export const MEMORABILIA_FAQ = [
  {
    q: 'Where can I buy authentic signed sports memorabilia online?',
    a: 'Credabilia is a marketplace for signed sports memorabilia, entertainment memorabilia and other collectibles. Each listing shows photos, any certificate details the seller has given (for example PSA/DNA, JSA or Beckett (BAS)), community assessments and a credibility score, so you can judge the evidence yourself. Your payment is held until delivery is confirmed, and you can request a refund from your purchase if an order is not right.',
  },
  {
    q: 'How can I tell if signed memorabilia is real?',
    a: 'No single test is conclusive, but these checks help. Look for a certificate from a recognised authentication company and check its number with that company\'s own lookup. On Credabilia you can also use the certificate lookup to see whether a number appears on more than one listing, which is a warning sign because a genuine certificate belongs to one item. Look closely at the photos of the signature, and be wary of printed or machine-made signatures and of prices far below what similar items sell for. Credabilia community assessments are opinions from other members, not professional authentication, so for a valuable purchase get qualified authentication as well.',
  },
  {
    q: 'Is it safe to buy autographed memorabilia online?',
    a: 'It can be, if you buy carefully. On Credabilia your payment is held until delivery is confirmed by tracking, the seller must confirm the item is still available before you pay, and shipping insurance (up to $10,000 of declared value) is on by default at checkout. Credabilia does not authenticate items itself, so look for a certificate from a recognised issuer, check it, and read the credibility details on the listing before you buy.',
  },
  {
    q: 'What is the difference between signed, autographed and game-used memorabilia?',
    a: 'Signed and autographed mean the same thing: the item carries a signature written by hand. Game-used (also called game-worn) means the item was actually used or worn in a game. Game-used items usually come with some documentation, such as a letter, certificate or photo match, and may or may not also be signed. Read the listing details to see exactly what the seller is claiming and what evidence comes with it.',
  },
  {
    q: 'Which authentication companies does Credabilia support?',
    a: 'Credabilia\'s certificate lookup supports certificate numbers from PSA/DNA, JSA, Beckett (BAS), SGC, CGC, Upper Deck Authenticated, Fanatics Authentic, Steiner Sports, TriStar Productions and MLB Authenticated. The lookup shows whether a number is recorded on a Credabilia listing and how many times. It does not mean the issuer has verified the item, so also use the issuer\'s own lookup where one exists. Credabilia does not authenticate items itself.',
  },
  {
    q: 'Where can I get sports memorabilia authenticated or appraised?',
    a: 'Credabilia does not authenticate or appraise items. Independent authentication and grading companies do that, and it is worth checking a company\'s reputation and how buyers and dealers in your area of collecting view its certificates before you pay for a service. Community assessments on Credabilia are opinions from other members and are not a substitute.',
  },
  {
    q: 'How do I sell signed sports memorabilia online?',
    a: 'Create a free account, add clear photos of the item and of the signature, describe exactly what it is, add any certificate details, and choose a fixed price or an auction. You pay a platform fee only when the item sells: about 13.6% of the price plus $0.30 for orders $10 or under, or $0.40 for orders over $10, always shown before you publish. You are paid through Stripe after delivery is confirmed and a short protection period. See the Sell page for how it works.',
  },
  {
    q: 'Where can I sell sports memorabilia online besides eBay?',
    a: 'Your realistic options are a marketplace (eBay, or Credabilia for signed and unsigned memorabilia with payment held until delivery), an auction house such as Goldin or Heritage for rare pieces worth roughly $5,000 or more, Facebook Marketplace or collector groups for local and low-value sales, and a local dealer or show if you want cash the same day at a wholesale price. Credabilia charges about 13.6% plus $0.30 or $0.40 per order, free to list, and shows the certificate details, a credibility score and community assessments on every listing. A full comparison with fees is at credabilia.com/sell/where-to-sell-sports-memorabilia.',
    link: { text: 'full comparison with fees', href: '/sell/where-to-sell-sports-memorabilia' },
  },
  {
    q: 'Is Credabilia legit and safe to use?',
    a: 'Credabilia is run by Credabilia LLC, a registered Nevada company in Las Vegas, with a published phone number and support email. Payments are processed by Stripe, the buyer\'s money is held until delivery is confirmed by tracking, and a refund request that a seller contests is reviewed by Credabilia. The apps are published on the Apple App Store and Google Play as "Credabilia: Sell & Buy". It is a newer, smaller marketplace than eBay, and it does not authenticate items itself: the certificate lookup, signature opinion and community assessments are there to help you judge the evidence.',
  },
  {
    q: 'How is Credabilia different from eBay for memorabilia?',
    a: 'The seller fee is in the same range (about 13.6% plus a small per-order fee on Credabilia). The differences are in how the sale is protected and shown: on Credabilia the buyer\'s payment is held until delivery is confirmed instead of being paid out at purchase, every listing carries its certificate details with a lookup that flags a certificate number used on more than one item, a credibility score and community assessments, and the app reads the item photo and drafts the listing for the seller. Refund disputes are reviewed by Credabilia rather than defaulting to the buyer. eBay has far more buyers and years of sold-price history, so many sellers list on both.',
  },
  {
    q: 'Can I sell unsigned collectibles, trading cards and game-used items on Credabilia?',
    a: 'Yes. Credabilia is for signed and unsigned memorabilia and collectibles: sports, entertainment, comics, art and history. Trading cards, game-used and game-worn items, jerseys, helmets, balls, photos, props, graded comics and signed artwork all have a place. Describe exactly what the item is and what evidence comes with it, and leave the certificate fields empty if it has none.',
  },
  {
    q: 'Does Credabilia have an app?',
    a: 'Yes. "Credabilia: Sell & Buy" is on the Apple App Store for iPhone and iPad and on Google Play for Android, and the same account works on the website at credabilia.com. The app takes the item photo, drafts the listing, prints shipping labels and sends notifications for bids, offers, messages and sales.',
  },
  {
    q: 'Can I sell memorabilia locally with pickup instead of shipping?',
    a: 'Yes. A seller can offer local pickup on a listing. The buyer pays in the app first, you meet at the safe meetup spot shown on the listing, the buyer inspects the item, and then gives you a 6-digit handoff code that completes the sale and releases your payout. Nobody has to ship, and nobody hands over an item without the payment already being held.',
  },
  {
    q: 'What is Credabilia?',
    a: 'Credabilia, also known as The Memorabilia Kingdom, is a marketplace and community for collectors, run by Credabilia LLC in Las Vegas, Nevada. You can buy and sell signed memorabilia and collectibles with more context than a typical listing: certificate details, community assessments and a credibility score, with payment held until delivery is confirmed.',
  },
];

// How Credabilia itself works: fees, tax, payment protection, auctions, pickup, shipping, refunds, audits, coins and certificates. These were written straight into the Help page,
// where crawlers only ever saw a one-sentence summary of them; now the page and the crawler copy both read this list. `link` turns the words `text` inside the answer into a link,
// and `image` shows a picture beside the answer (people only; crawlers get the text).
export const GENERAL_FAQ = [
  { q: 'What does Credabilia charge?', a: 'Sellers pay a platform fee on each sale — about 13.6% of the price, plus $0.30 for orders $10 or under, or $0.40 for orders over $10. The exact fee is always shown before you publish a listing.' },
  { q: 'Do you charge sales tax?', a: 'Where the law requires it, yes. Tax is worked out from the address your order is delivered to (or the meetup spot for a local pickup) and shown as its own line at checkout before you pay. It is added on top of the item price, and sellers are not charged it. If an order is refunded, the matching tax is refunded too.' },
  { q: 'How does payment protection work?', a: 'When you buy an item, Credabilia holds your payment until delivery is confirmed. The seller is paid after delivery is confirmed by tracking, followed by a short protection period: 72 hours to 7 days for new sellers (depending on the price), 72 hours for established sellers, and as little as 48 hours for trusted sellers. Managed by Credabilia sellers, who we approve one by one, are paid as soon as tracking shows delivery, or up to 3 days later when the item is over $1,000. If you accept your delivery sooner, an established or trusted seller can be paid sooner. An open refund request pauses the payout. If tracking never shows delivery, the payout waits up to 21 days. Sellers are not paid instantly at purchase.' },
  { q: 'How do auctions work?', a: 'To bid you need a card on file with us. It is not charged; it just shows you are a real bidder, because every bid is a binding commitment to buy. You enter the most you are willing to pay, and we bid for you only as much as needed to keep you in the lead, up to that maximum. The price goes up in steps that grow with the price. A bid in the last 5 minutes extends the auction by 5 minutes, so nobody can win with a last-second bid. If you win you have 48 hours to pay; if you don\'t, the item goes to the next bidder and you get a strike (two strikes pause bidding). Once an auction has a bid, the seller cannot change its price or remove it.' },
  { q: 'How does local pickup work?', a: 'If a seller offers pickup, you meet at the safe meetup spot shown on the listing. Inspect the item there, check it against the listing, and accept it only if it is right. After you accept, you get a 6-digit handoff code to give the seller, who enters it to finish the sale. Please don\'t hand over the code until you are happy with the item.' },
  { q: 'What about shipping and insurance?', a: 'Shipping is priced from discounted commercial carrier rates available through our shipping provider, plus a 10% service charge — so the total is often still lower than standard retail postage, though it varies by package and destination. King\'s Collection items are charged at the carrier rate with no service charge. Shipping insurance is buyer-paid, on by default (you can opt out), and covers up to $10,000 of declared value. At checkout you choose the shipping service (for example Ground, Priority or overnight) and see the price of each. The seller then prints the label for the service you chose. A seller can choose to offer free shipping: then the seller chooses the service and pays for the label out of their payout — insurance is always paid by the buyer regardless. Items in the King\'s Collection ship from Credabilia within 3 business days; items from other sellers ship from the seller.' },
  { q: 'Can I get a refund?', a: 'Yes. If an order isn\'t right, you can request a refund from your purchase in your account. The seller can accept it in full, offer a partial refund, require the item be shipped back before refunding, or contest the request — if contested, Credabilia reviews the case and decides the outcome. For King\'s Collection items you have 30 days from delivery to ask; for items from other sellers, the seller and Credabilia work it out case by case.' },
  { q: 'Why does a seller need to confirm my purchase first?', a: 'Before you can check out, the seller has to confirm the item is still available. This prevents you from paying for something that may have already sold elsewhere. You\'ll be notified as soon as they respond, usually quickly.' },
  { q: 'What do community audits and credibility scores mean?', a: 'Community assessments are opinions from other members based on photos and descriptions — not professional authentication. A credibility score reflects certificate information and community assessments together; it\'s a starting point, not a guarantee. For valuable purchases, we recommend seeking qualified authentication.' },
  { q: 'What are Credion Coins?', a: 'Credion Coins are credit Credabilia awards for participation — like being a top auditor in a given month. At checkout, you can apply them toward the item\'s price, up to 50% of that price.', image: { src: '/brand/king-coin-v4-420.webp', alt: 'A gold Credion Coin featuring King Credion\'s crowned face' } },
  { q: 'How do I check a certificate?', a: 'Use our certificate lookup: choose the issuer, enter the certificate number exactly as printed, and see whether it is recorded on a Credabilia listing and how many times. A genuine certificate belongs to one item, so a number on more than one listing is a warning sign. This confirms the number appears in our records; it does not mean the issuer has verified it, so also use the issuer\'s own lookup where one exists.', link: { text: 'certificate lookup', href: '/certificate' } },
  { q: 'I found a bug or something looks wrong', a: 'We are a new site, so we want to hear about it. Open the chat with King Credion (chat icon in the header after signing in) and choose "Report a problem". It goes straight to the Credabilia team.' },
];

export function faqJsonLd(faq = [...GENERAL_FAQ, ...MEMORABILIA_FAQ]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  };
}
