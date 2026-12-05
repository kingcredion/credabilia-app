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
    q: 'What is Credabilia?',
    a: 'Credabilia, also known as The Memorabilia Kingdom, is a marketplace and community for collectors, run by Credabilia LLC in Las Vegas, Nevada. You can buy and sell signed memorabilia and collectibles with more context than a typical listing: certificate details, community assessments and a credibility score, with payment held until delivery is confirmed.',
  },
];

export function faqJsonLd(faq = MEMORABILIA_FAQ) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  };
}
