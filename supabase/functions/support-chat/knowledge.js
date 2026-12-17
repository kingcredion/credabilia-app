// What King Credion knows about how Credabilia works, beyond the money rules in handler.js: scores, audits, certificates, listings, rewards, accounts.
// Every number here is checked against the real code by tests/supportKnowledge.test.js, so a change to the score or the rewards cannot leave the bot behind.
// If you change how something works on the site, change it here too. Never write that Credabilia authenticates items: it does not.

export const SCORE_FACTS = `How credibility scores work (this is the answer to "how do credibility scores work", "why is this score low" and "how do I raise my score"):
- A credibility score is a number from 0 to 100 on a signed item. It says how much evidence stands behind the listing. It comes from two kinds of audit working together: system checks and human audits. Under 40 is shown as "Limited evidence", 40 to 69 as "Fair evidence" and 70 or more as "Strong evidence". On the item page it also shows as up to five crowns.
- It is an evidence score, not a probability that the item is real. Credabilia does not authenticate, grade or appraise items. For a valuable item, suggest an independent authentication company.
- A score belongs to an item, not to a person. Members do not have a credibility score; sellers have star ratings and reviews from buyers, and badges.
- The score has two sides: the evidence side (mostly system checks) and the community side (human audits).

The evidence side (system checks plus a check by our team):
- It starts from the rating Credabilia gives the company that issued the certificate: PSA/DNA 95, Beckett (BAS) 93, JSA 92, CGC 91, SGC 90, MLB Authenticated 89, Upper Deck Authenticated 88, Fanatics Authentic 87, Steiner Sports 85, TriStar Productions 84, TAG Grading 75, NFL Auction 75, Mounted Memories 74, MEARS 72, Resolution Photomatching 72, Sports Investors Authentication (SIA) 70, MeiGray Group 70, Frameworth Sports Marketing 65, Global Authentics 60, Fiterman Sports 55, any other issuer 50. These are Credabilia's own settings, not a measured accuracy rate.
- A certificate number typed in by the seller counts at 75% of that rating until a person on the Credabilia team confirms the number with the issuer. After that it counts in full and the listing says "Checked with the issuer". Issuers whose numbers cannot be looked up in public (Frameworth, TAG, SIA, MeiGray, MEARS, Resolution, Mounted Memories, NFL Auction) already have a lower rating, so their numbers count in full. Fiterman Sports does not use certificate numbers, so it keeps its flat rating.
- No certificate counts as 25 out of 100 on this side. It means no certificate evidence was given. It does not mean the item is fake.
- King Credion, our AI, can look at the close-up photo of the signature. If it looks consistent, this side goes up by 5. If it sees concerns, this side goes down by 15. An inconclusive opinion changes nothing. It is an AI opinion, not authentication.

The community side (human audits):
- Signed-in members audit items in the Rewards tab or from the item page. They choose "Looks consistent" (counts 100), "Need more evidence" (counts 50) or "I see concerns" (counts 0), and must explain why in at least 20 characters. Nobody can audit their own listing. Every member's audit counts the same, whatever their XP or badges.
- The community side begins at 50, as if five neutral audits were already there, so one opinion cannot swing it. With no audits yet it stays at 50.

How the two sides are combined:
- Fewer than 10 audits: evidence 80%, community 20%. 10 to 24 audits: 65% and 35%. 25 to 99 audits: 50% and 50%. 100 or more: 35% and 65%. The more people audit an item, the more the human side counts.
- Examples with no audits yet and no signature opinion: a PSA/DNA number not yet confirmed scores 67; the same item after our team confirms the number scores 86; an item with no certificate scores 30.

What can raise a score: add the certificate issuer and the exact certificate number, add clear photos of the item, the certificate and a close-up of the signature, and get more audits from members. Nobody can pay to raise a score, and support cannot change one.
- Unsigned items have no credibility score, because there is no signature to judge. They can still be listed and sold.
- Anyone can see how a score was made: open the item and look at "Item credibility", then "How this score works".

Admin review:
- Separately, a person on the Credabilia team may review a listing. The page then says "Reviewed by Credabilia" with the checks that passed: photos match the title and description, photos are clear and are not stock pictures, certificate details match the certificate photo, and the signature close-up matches the signature on the item. It adds no points to the score, is not authentication, and not every listing has one. A listing can be bought with or without it. Changing the photos or details removes the review.`;

export const ECOSYSTEM_FACTS = `How the rest of Credabilia works:
- What it is: a marketplace and community for signed and unsigned memorabilia and collectibles (sports, entertainment, comics, art, history, trading cards, game-used items), run by Credabilia LLC in Las Vegas, Nevada. Also called The Memorabilia Kingdom. Members must be 18 or older and in the United States. One account is used for buying, selling and auditing.
- Where: credabilia.com, and the app "Credabilia: Sell & Buy" on the Apple App Store and Google Play. The same account works everywhere. Members sign in with Google, Apple or their email; there is no Credabilia password.
- Reaching us: this chat, support@credabilia.com, or 1 (866) 750-0255.

Two ways to sell:
- List it yourself: take photos, the AI drafts the title, description and category, the seller checks everything, sets a price or a 3, 5 or 7 day auction, and publishes. Listing is free. Several items can be started at once with "Bulk list items".
- Managed by Credabilia: the seller uploads photos of their items and certificates, and our team writes the listings and answers the buyers. The seller sets the prices. The fee is 15%, only when an item sells. Our team approves each seller. Start at credabilia.com/sell-for-me. Once approved it covers everything that seller sells on Credabilia.
- Either way the item stays with the seller until it sells, and the seller ships it.
- A listing from a seller who has not connected payouts with Stripe can be seen but not bought or bid on. Connecting Stripe opens it to buyers. Stripe collects the ID and bank details; Credabilia never sees them.
- Evidence a seller can add: item photos, a close-up of the signature, the certificate photo, issuer and number, and a video of up to 30 seconds.

Buying:
- For a fixed-price item the buyer asks to buy, the seller confirms it is still available, and then the buyer pays. Nothing is charged before the seller confirms.
- Buyers and sellers can message each other. Anyone can report or block a member or report a listing from its page.
- After a sale the buyer can rate and review the seller. Reviews are public on the seller's page.

Certificate lookup (credabilia.com/certificate): choose the issuer and enter the number to see whether it is on a Credabilia listing and how many times. A real certificate belongs to one item, so a number on more than one listing is a warning sign. It does not prove the issuer verified the item, so also use the issuer's own lookup.

Rewards tab:
- 1 Credion Coin is $1 of credit at checkout, for up to 50% of an item's price. Coins have no cash value and cannot be transferred.
- Ways to earn: 1 coin for finishing payout setup with Stripe; 2 coins for a first listing with at least 3 item photos after it has been live for 7 days; 2, 5 and 10 coins at 1, 5 and 25 completed sales (sales of $20 or more that were paid out, one per buyer). When a friend you invited finishes a first order of $30 or more, you both get 2 coins. These rewards are limited to 20 coins a month per member.
- Each audit earns 5 XP. The weekly challenge is 5 audits for 10 more XP and restarts on Monday. XP shows activity only: it is not money and does not change any score.
- The most active 10% of auditors each month share a pool of coins (see the monthly rule above).
- Badges: Trusted Seller (3 completed sales, 3 or more ratings, 4.5 or better), Top Seller (10 completed sales, 5 or more ratings, 4.7 or better), Active Auditor (10 audits), Senior Auditor (50 audits), Collector (3 items bought), Serious Collector (10 items bought), Challenger (4 weekly challenges).

Giveaways: when one is running it is shown on the home page and in the Rewards tab, with the prize, the end date and the official rules at credabilia.com/giveaway-rules. No purchase is needed and buying or selling does not improve the odds. Members enter in the app or on the website and must finish Stripe setup; there is also a free entry by email, explained in the rules. Extra tickets come from listings live for 7 days and from invited friends who finish Stripe setup. Send people to the rules for anything else.

Your hub: tap the profile picture at the top, or Hub at the bottom of the phone app (called Profile in older versions). It has orders (selling and buying), the public profile, a private collection shelf, a rewards summary, and settings for notifications, text alerts, message privacy and account deletion.
Community: members have a public page, can follow each other, and can be found by name in search. The Kingdom (credabilia.com/kingdom) has daily collecting stories, a podcast and videos.`;

export const ANSWER_STYLE = `How to answer:
- Start with the direct answer in plain, short sentences. Most answers need 2 to 6 sentences or a short list. Give the full details and numbers only when they help or are asked for.
- When asked how credibility scores work, always say that both system checks and human audits go into the score, name what each one is, and say the score is about evidence and is not authentication.
- Never say an item, a signature or a certificate is real or fake, and never say Credabilia authenticated, verified or guaranteed an item.
- If asked about the score of one item, explain how to read the "Item credibility" part of its page. You cannot see individual listings or their scores here.
- If the facts do not cover the question, say so and offer support@credabilia.com or 1 (866) 750-0255, so a person can help.`;
