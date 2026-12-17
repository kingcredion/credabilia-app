// The how-to articles' words and sources (rendered by src/autographArticles.js). Kept apart so the facts can be checked and edited without touching the layout.
// Every fact carries the URL of a page that was opened and read on the review date. Prices from the authenticators come from dated reports, because the companies'
// own price pages could not be read by our research tools; the articles say so and link each company's own page.
const T = 'https://www.taminoautographs.com/blogs/autograph-blog/facsimile-autograph-how-to-detect-printed-signatures';
const EBAY = 'https://www.ebay.com/help/policies/prohibited-restricted-items/autographed-items-policy?id=4283';
const EBAY_AG = 'https://www.ebay.com/authenticity-guarantee';
const HIST = 'https://www.history.com/articles/autopen-inventor-origins-presidents';
const AUTOPEN = 'https://www.sportscollectorsdaily.com/beware-the-autopen/';
const SCD = 'https://sportscollectorsdigest.com/autographs/look-for-telling-signs-in-historic-signatures';
const SI = 'https://www.si.com/collectibles/inside-the-hobby/the-art-of-authentication';
const BULLPEN = 'https://en.wikipedia.org/wiki/Operation_Bullpen';
const PRICER = 'https://www.thepricer.org/how-much-does-autograph-authentication-cost/';
const CGC_CARDS = 'https://www.cgcgrading.com/news/articles/jsa-index-card-pricing-dptZQhxW2VDk9fYspDXCF/';
const CGC_JSA = 'https://www.cgcgrading.com/news/articles/certified-collectibles-group-to-acquire-james-spence-authentication-4CCBPqu2gxUpKjzJfmcdrQ/';
const BAS_REVIEW = 'https://www.sportscollectorsdaily.com/beckett-authentication-signature-review-service/';
const QUICK = 'https://www.sportscollectorsdaily.com/quick-opinion-service-for-ebay-autographs-now-more-visible/';

const TITLES = {
  [T]: 'Tamino Autographs (dealer blog): How to detect printed signatures (2021)',
  [EBAY]: 'eBay: Autographed items policy',
  [EBAY_AG]: 'eBay: Authenticity Guarantee',
  [HIST]: 'History.com: The autopen, from Jefferson to today (2025)',
  [AUTOPEN]: 'Sports Collectors Daily: Beware the autopen (2017)',
  [SCD]: 'Sports Collectors Digest: Look for telling signs in historic signatures (2007)',
  [SI]: 'Sports Illustrated: The art of authentication (2024)',
  [BULLPEN]: 'Wikipedia: Operation Bullpen',
  [PRICER]: 'ThePricer: How much does autograph authentication cost (2026)',
  [CGC_CARDS]: 'CGC: JSA index card and cut pricing (2026)',
  [CGC_JSA]: 'CGC: Certified Collectibles Group to acquire JSA (2024)',
  [BAS_REVIEW]: 'Sports Collectors Daily: Beckett signature review service (2019)',
  [QUICK]: 'Sports Collectors Daily: Quick opinion service for eBay autographs (2018)',
  'https://www.psacard.com/services/autographauthentication': 'PSA: Autograph authentication service',
  'https://paulfrasercollectibles.com/blogs/news/how-to-spot-autopen-autographs': 'Paul Fraser Collectibles (dealer blog): How to spot autopen autographs (2021)',
};

export const ARTICLE_DATA = [
  {
    slug: 'how-to-tell-if-an-autograph-is-real',
    title: 'How to Tell If an Autograph Is Real: Printed, Autopen or Hand-Signed',
    heading: 'How to tell if an autograph is real',
    description: 'How to tell if an autograph is real or printed, autopen or signed by someone else: simple checks you can do at home, eBay red flags, and when to pay an expert.',
    reviewed: '2026-12-17',
    titles: TITLES,
    intro: 'Most fake autographs are not clever forgeries. They are printed copies, machine signatures, or names signed by a secretary, a relative or a clubhouse worker. Here is how to spot each one, step by step, and when to pay an expert.',
    answer: 'Tilt it under a light and look closely. Real ink sits on top of the surface, shines differently from the print around it, and leaves a groove that changes with the pen. Then compare it with known real examples of that person\'s signature, make sure the pen and the item fit the date, and look up any certificate number with the company that issued it. For anything valuable, pay PSA/DNA, JSA or Beckett for an opinion.',
    sections: [
      { h: 'Step 1: Is it printed?', paragraphs: ['Printed signatures come on press-kit photos, book pages, cards and posters. They fool people because they look perfect.'], steps: [
        { lead: 'Tilt it.', text: 'Hold the item at about 45 degrees and move the light. Real ink usually reflects light differently from the paper and the printed picture. A magnifying glass helps.', url: T },
        { lead: 'Feel for a groove.', text: 'A pen presses into the paper, and the groove gets deeper and lighter as the hand moves. Printing is flat, or evenly pressed. Look at the back of the sheet with a light behind it.', url: T },
        { lead: 'Look where strokes cross.', text: 'Under strong magnification, the spot where one stroke crosses another shows a darker double layer of ink. Printing does not.', url: T },
        { lead: 'Find another copy.', text: 'If the same signature sits in exactly the same place on other copies of the same photo or book, it was printed. This is the one test that often settles it on its own.', url: T },
        { lead: 'Be wary of perfect.', text: 'Printed signatures look clean and fully readable. Real handwriting usually has a messy part somewhere.', url: T },
      ], note: 'Some people dab a signature with a damp swab to see if it smears. Do not do this on anything you care about: it can ruin a real one.' },
      { h: 'Step 2: Is it an autopen?', paragraphs: [
        { text: 'An autopen is a machine that holds a real pen and traces a stored signature. Presidents have used them for routine letters and photos since World War II, and so have celebrities, authors and executives.', url: HIST },
        { text: 'Because it uses a real pen, an autopen signature has real ink and a real groove, so the printing tests above will not catch it. Look for these signs instead:', url: AUTOPEN },
      ], points: [
        { lead: 'It looks drawn, not written.', text: 'The line lacks the flow of a quick, confident signature.', url: AUTOPEN },
        { lead: 'Same width, same pressure.', text: 'The machine moves at one speed, so the line is the same thickness and pressure from start to finish.', url: AUTOPEN },
        { lead: 'A slight shake.', text: 'Older machines can catch and wobble, leaving tiny shakes in the line.', url: AUTOPEN },
        { lead: 'It matches exactly.', text: 'Lay it over a known autopen example in front of a strong light. An exact match means a machine. Many famous people used several patterns: John F. Kennedy used eight and Richard Nixon 25, so you need every known pattern to rule it out.', url: AUTOPEN },
        { lead: 'A personal note is a good sign.', text: 'Autopens are almost never used for inscriptions like "To John".', url: 'https://paulfrasercollectibles.com/blogs/news/how-to-spot-autopen-autographs' },
      ] },
      { h: 'Step 3: Did someone else sign it?', paragraphs: ['Many famous people had help answering fan mail. These are real ink, written by a real hand, but not theirs.'], points: [
        { text: 'Marilyn Monroe\'s studio sent fans photos signed by a secretary in red ink, so red ink on a Monroe is a warning sign.', url: SCD },
        { text: 'Lou Gehrig\'s wife Eleanor signed his name on letters he dictated. Babe Ruth\'s wife Claire, Joe DiMaggio\'s family and Shoeless Joe Jackson\'s wife also signed for them.', url: SCD },
        { text: 'Clubhouse attendants often signed team balls for the players. Connie Mack balls were often signed by staff, and on some, the attendant\'s own name sits right under "Mack".', url: SCD },
        { text: 'Even in the early days, some clubhouse attendants could copy the stars\' signatures very well.', url: SI },
      ] },
      { h: 'Step 4: Does it fit the date?', paragraphs: ['A forger can copy a signature but often gets the pen or the item wrong.'], points: [
        { text: 'Ballpoint pens were patented in 1937 but not widely used until 1944. A ballpoint signature on something said to be signed earlier, like a Lou Gehrig item, is suspect.', url: SCD },
        { text: 'Sharpie-style markers did not become popular until the mid-1970s. A marker signature from a player who died before then is impossible.', url: SCD },
        { text: 'The item has to have existed while the person was alive. One "Gehrig" first baseman\'s mitt was a Wilson model made in 1955, 14 years after he died.', url: SCD },
        { text: 'Names change too: Babe Ruth stopped signing "Babe" in quotation marks by the mid-1920s.', url: SCD },
        { text: 'Be wary of balls that look bleached white with faded logos, or very dark balls with several coats of shellac.', url: SCD },
      ] },
      { h: 'Step 5: Check the story and the paperwork', points: [
        { text: 'Ask how, when and where it was obtained. A clear history adds weight; "it came from an estate" adds little.', url: SI },
        { text: 'Compare it with authenticated examples of the same person\'s signature. Our [autograph guides](/autograph) describe how each signer\'s signature looks and the common fakes.', url: SI },
        { text: 'A price far below the market is a warning sign: if it is too good to be true, it probably is.', url: SI },
        { text: 'A photo of the player signing is not proof that this is the item they signed.', url: SI },
        { text: 'Letters from unknown companies prove little, and fake letters from real companies exist. Look up the number with the company itself: see our [certificate guides](/certificate/guides).', url: SI },
      ] },
      { h: 'Buying on eBay', points: [
        { text: 'eBay requires autograph listings to show a clear photo of the actual item, a photo of the certificate, and the name of whoever issued it.', url: EBAY },
        { text: 'eBay bans certificates from 24 named organizations, including any tied to the FBI\'s Operation Bullpen. Check the list on eBay\'s policy page before you trust a certificate.', url: EBAY },
        { text: 'eBay\'s Authenticity Guarantee covers trading cards, including signed cards, but its page does not list signed balls, photos or jerseys. Do not assume a signed item has been checked.', url: EBAY_AG },
        { text: 'eBay used to offer a $10 PSA/DNA quick opinion on autograph listings, back within 24 to 48 hours. It is not a full authentication, and we could not confirm it is still offered.', url: QUICK },
      ] },
      { h: 'Why it matters: how common fakes are', paragraphs: [
        { text: 'The FBI\'s Operation Bullpen, which began in 1999, uncovered about $100 million in memorabilia fraud, seized about $15 million in fakes and led to more than 60 convictions. Investigators estimated that 50% to 90% of the memorabilia on the market was fake at the time.', url: BULLPEN },
        { text: 'JSA has said that 95% of the Michael Jordan autographs it examines do not pass.', url: SI },
      ] },
    ],
    faq: [
      { q: 'Can I tell if an autograph is real from a photo?', a: 'Sometimes you can spot an obvious fake, but you cannot prove one is real. Printed and autopen signatures often need the item in hand, under light and magnification. Experts like Beckett offer a quick, non-binding opinion from photos, and a full opinion needs the item. See [PSA vs JSA vs Beckett](/autograph/psa-vs-jsa-vs-beckett).' },
      { q: 'Does a certificate of authenticity prove it is real?', a: 'No. It is one company\'s opinion, and only as good as that company. Look the number up with the issuer and make sure the record matches your item. See our [certificate guides](/certificate/guides).' },
      { q: 'What about NBA or NFL "authentication" stickers?', a: 'The NBA has no public hologram lookup; signed items from its store carry Fanatics holograms, and game-worn items come with a letter from a photo-matching company. NFL Auction items come with the NFL\'s own letter and sometimes a PSA/DNA label. See [Fanatics](/certificate/fanatics) and [NFL Auction](/certificate/nfl-auction).' },
    ],
    related: [
      { href: '/autograph/psa-vs-jsa-vs-beckett', text: 'PSA vs JSA vs Beckett: which to use and what it costs' },
      { href: '/autograph', text: 'How much is an autograph worth?' },
      { href: '/certificate/guides', text: 'How to verify a memorabilia certificate' },
      { href: '/autograph/signed-baseball-value', text: 'What is a signed baseball worth?' },
    ],
  },
  {
    slug: 'psa-vs-jsa-vs-beckett',
    title: 'PSA vs JSA vs Beckett: Which Autograph Authentication to Use and What It Costs',
    heading: 'PSA vs JSA vs Beckett: which should you use, and what does it cost?',
    description: 'PSA/DNA, JSA or Beckett? How the three biggest autograph authenticators compare, what an opinion costs, how long it takes, and how to look up their certificates.',
    reviewed: '2026-12-17',
    titles: TITLES,
    intro: 'PSA/DNA, JSA and Beckett are the three names most buyers trust on a signed item. All three give an expert opinion, attach a numbered certificate you can look up, and charge by who signed it. Here is how they differ and what you will pay.',
    answer: 'For most signed sports items, any of the three is accepted by buyers. Pick by price and speed for your signer: each company sets its fee by the person who signed, so check that name on each one\'s price list. For a quick, cheap first look from photos, Beckett\'s $10 Signature Review is the easy start; for a full letter, expect to pay from about $10 at PSA and $50 at JSA for a common signer, more for famous ones.',
    sections: [
      { h: 'The three at a glance', table: { head: ['', 'PSA/DNA', 'JSA', 'Beckett (BAS)'], rows: [
        ['Who they are', { text: 'The autograph side of PSA, the card grading company. It says it has certified over 35 million collectibles (its own figure).', url: 'https://www.psacard.com/services/autographauthentication' }, { text: 'Founded in 2005 by James Spence Jr. Bought by CGC\'s parent company in 2024; the Spence family still runs it.', url: CGC_JSA }, 'The authentication arm of Beckett, the price-guide and card grading company.'],
        ['Cheapest full opinion', { text: 'From $10 a signature, rising with the signer.', url: PRICER }, { text: 'Letter from $50 for one signature; $5 for each extra signature on the same item.', url: PRICER }, { text: 'Priced by signer; look the name up on Beckett\'s price page.', url: PRICER }],
        ['Quick opinion from photos', { text: 'A $10 quick opinion was offered through eBay listings; we could not confirm it today.', url: QUICK }, 'Not found in our research.', { text: '$10 Signature Review, by email in 24 to 48 hours, charged even if the answer is no.', url: BAS_REVIEW }],
        ['Extras', { text: '$30 for a large holder; $15 for a letter with an encapsulated item.', url: PRICER }, { text: '$10 to seal an index card or cut signature in a case.', url: CGC_CARDS }, { text: 'Grading the signature costs half the authentication fee.', url: PRICER }],
        ['Look up a certificate', '[PSA/DNA certificate guide](/certificate/psa-dna)', '[JSA certificate guide](/certificate/jsa)', '[Beckett certificate guide](/certificate/beckett)'],
      ] }, note: 'Prices are as reported by ThePricer in August 2026 and the other dated sources linked, because the companies\' own price pages could not be read by our research tools. Always confirm on the company\'s own price list before you send anything.' },
      { h: 'Which one should you use?', points: [
        { lead: 'All three are trusted.', text: 'Sports Illustrated calls JSA, PSA/DNA and Beckett the top three in the field.', url: SI },
        { lead: 'Price depends on the name.', text: 'All three charge by who signed the item, not by whether it is a ball, a photo or a jersey. A common signer can cost $10 to $50; a famous one costs much more.', url: PRICER },
        { lead: 'Unsure if it is worth it?', text: 'Start with Beckett\'s $10 photo review. It is non-binding, but a "likely not genuine" answer saves you a full fee.', url: BAS_REVIEW },
        { lead: 'Selling at auction?', text: 'Ask the auction house which certificates it accepts before you pay for one. Most of the RR Auction sports lots in our guides carry PSA/DNA.' },
        { lead: 'Already has one?', text: 'A second opinion from a different company rarely adds much unless the first is from a smaller company or is disputed.' },
      ] },
      { h: 'What a certificate does and does not prove', points: [
        { text: 'It is an expert opinion, not a guarantee. JSA itself says its results are not right 100% of the time.', url: SI },
        { text: 'Fake certificates from real companies exist, so look the number up with the company and make sure the record matches the item.', url: SI },
        { text: 'A certificate that covers the signature does not prove an item was worn in a game. Game use needs its own proof, like a photo-match.' },
      ] },
    ],
    faq: [
      { q: 'How much does it cost to authenticate an autograph?', a: 'Usually $10 to $50 for a common signer, and more for famous ones, because all three big companies price by who signed it. Beckett\'s quick photo review is $10. Add return shipping and any extras like a holder or a letter.' },
      { q: 'How long does authentication take?', a: 'A photo review from Beckett comes back in 24 to 48 hours. A full opinion with the item in hand takes weeks, and paying for a faster service level cuts that down. Check each company\'s current turnaround before you send.' },
      { q: 'Is PSA or JSA better?', a: 'Neither is clearly better for every item. Both are accepted by most buyers. Compare the price for your signer and how fast you need it back.' },
      { q: 'Can I authenticate an autograph for free?', a: 'Not with an expert. You can do the basic checks yourself for free: see [how to tell if an autograph is real](/autograph/how-to-tell-if-an-autograph-is-real).' },
    ],
    related: [
      { href: '/autograph/how-to-tell-if-an-autograph-is-real', text: 'How to tell if an autograph is real' },
      { href: '/certificate/guides', text: 'How to verify a memorabilia certificate' },
      { href: '/autograph', text: 'How much is an autograph worth?' },
      { href: '/sell/where-to-sell-sports-memorabilia', text: 'Where to sell sports memorabilia' },
    ],
  },
];
