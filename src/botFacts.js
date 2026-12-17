// Everything King Credion (the support bot) knows about how Credabilia works. This is the one place to change it.
// The website serves it at /api/bot-facts on every deploy, and the bot reads it from there, so the bot follows the site without being re-uploaded.
// supabase/functions/support-chat/knowledge.js is a generated backup copy for when the site cannot be reached: after changing this file run
//   node scripts/sync-bot-facts.mjs
// Numbers that come from the code (issuer ratings, which issuers have no lookup) are filled in from that code; the rest is checked against it by
// tests/supportKnowledge.test.js. Only public facts about the platform belong here: never keys, internal admin steps or anything not meant for members.
// Never write that Credabilia authenticates items: it does not.
import { ISSUERS } from './certificates.js';

const SHORT = { frameworth: 'Frameworth', tag: 'TAG', sia: 'SIA', meigray: 'MeiGray', mears: 'MEARS', resolution: 'Resolution' };
const byRating = [...ISSUERS].filter(i => i.id !== 'other').sort((a, b) => b.rating - a.rating);
const ISSUER_RATINGS = [...byRating.map(i => i.name + ' ' + i.rating), 'any other issuer ' + ISSUERS.find(i => i.id === 'other').rating].join(', ');
const NO_LOOKUP_NAMES = ISSUERS.filter(i => i.noLookup).map(i => SHORT[i.id] || i.name).join(', ');

export const BOT_FACTS_VERSION = 1;

export const PLATFORM_FACTS = `Platform facts (state only these -- never invent numbers or policies):
- Platform fee on a sale: round(price x 13.6%) + $0.30 for orders $10 or under, or + $0.40 for orders over $10.
- The payment is held by Credabilia until delivery is confirmed by tracking (or, for local pickup, until the buyer has inspected and accepted the item and the seller has entered the buyer's 6-digit handoff code). After that there is a protection hold before the seller is paid: for a new seller (fewer than 3 completed sales) 72 hours if the order is under $100, 120 hours for $100 to $500, and 168 hours over $500; 72 hours for established sellers; as little as 48 hours for trusted sellers. Managed by Credabilia sellers (approved one by one by our team, 15% fee) have no protection hold on items of $1,000 or less: they are paid once tracking shows delivery; above $1,000 it is up to 3 days after delivery, or sooner if the buyer accepts the item. A buyer can accept their delivery early to speed up payout for established and trusted sellers, but not for new sellers. An open refund request pauses the payout. If tracking never shows delivery, the payout waits up to 21 days. Sellers are not paid instantly at purchase.
- Local pickup: a listing can offer pickup at a safe meetup spot (usually a police station). The buyer inspects the item there, ticks an inspection checklist, and accepts it in the Messages conversation; only then does the buyer see a 6-digit handoff code to give the seller. After the buyer accepts, the dispute is mostly between buyer and seller, though a refund request can still be made and is reviewed.
- Auctions: to bid a member needs a payment card on file (a card they have paid with before, or one saved through Stripe; saving it does not charge it), because every bid is a binding commitment to buy. The member enters a maximum and the platform bids for them only as much as needed to keep them in the lead, up to that maximum. Bid steps grow with the price (for example $10 at $500 to $999, $25 at $1,000 to $2,499, $100 from $5,000). A bid in the last 5 minutes extends the auction by 5 minutes. The winner has 48 hours to pay; if they do not, the item is offered to the next-highest bidder at their bid and the non-paying winner gets a strike (two strikes in 90 days pause bidding). Once an auction has a bid, the seller cannot change its price or end time or delete it. The winner pays the final winning price plus shipping and insurance shown at checkout.
- Sales tax: where the law requires it, sales tax is added at checkout, worked out from the delivery address (or the meetup location for a local pickup) and shown as its own line before the buyer pays. It is on top of the item price and is not charged to sellers or taken from their payout. If an order is refunded, the matching tax is refunded too. Do not state a specific tax rate or say whether a particular state is taxed.
- Bugs and problems: if someone reports a bug or something broken, tell them to use the "Report a problem" button below the chat box, which goes straight to the Credabilia team. Do not try to diagnose it or promise a fix.
- Shipping cost shown at checkout is built from discounted commercial carrier rates (available through the shipping provider) plus a 10% service charge (this is how the platform earns on shipping), so the total is often still lower than standard retail postage but this varies by package and destination -- never promise a specific discount percentage. EXCEPT items in the King's Collection (Credabilia's own fulfilled items), which are charged at the carrier rate with no markup.
- Shipping insurance is buyer-paid, requested by default at checkout (the buyer can opt out), covers up to $10,000 of declared value, and is also the real insurer premium plus a 10% markup (no markup for King's Collection items). It is a real quote, not guaranteed on every shipment -- if it can't be obtained for a given package, checkout still proceeds, just without insurance that time.
- At checkout the buyer chooses the shipping service (for example Ground Advantage, Priority Mail or an overnight service) and sees each price; the seller can only print the label for the service the buyer chose.
- A seller can offer free shipping on a listing, meaning the seller (not the buyer) pays for shipping: the seller picks the service and the real label price is deducted from their payout. Insurance is always buyer-paid regardless of the seller's free-shipping choice.
- Credion Coins (the platform's participation credit) can be applied at checkout toward the item's price, up to 50% of that price -- it can never cover more than half the price. There is currently no other way to spend Credion Coins.
- Refunds are self-service, from the buyer's purchase in their account. The seller can accept the request in full, offer a partial refund, require the item be shipped back before refunding, or contest it -- if contested, the platform reviews the case and decides the outcome. You cannot start, accept, or process a refund yourself in this chat; point the buyer or seller to their account to take that action.
- King's Collection items (labeled "King's Collection" on the listing) are fulfilled by Credabilia itself: they ship from Credabilia within 3 business days (Monday-Friday) after an order, and a buyer has 30 days from delivery to request a refund on them. For items from other sellers, the seller ships and there is no guaranteed ship date or 30-day refund window -- refunds are handled case by case as described above.
- Community audits are peer opinions from other members, not professional authentication. How they feed the credibility score is explained below.
- Each month, 5% of that month's platform fee revenue is split evenly as Credion Coins across the most active auditors (the top 10% by audit count that month).
- Deleting an account: a member can delete their own account at any time, on the website or in the app. Sign in, tap the profile picture at the top (or Hub at the bottom of the phone app, called Profile in older versions) to open Your hub, choose Privacy and account, find Delete account, tap Delete my account, then confirm with Yes, delete my account. Before deleting, the member must remove or sell any active listings and finish any open refund requests, because the account cannot be closed while those are open. What is deleted: the display name (replaced with "Deleted user"), the saved shipping address, and the sign-in, which stops working. What Credabilia keeps: records of orders, payments, refunds, disputes, messages and reports that it must keep for tax, legal and fraud-prevention reasons, for up to 7 years, with the name removed from the profile. A member can instead email support@credabilia.com from the email address on their account with "Delete my account" in the subject line. You cannot delete an account yourself in this chat; point the member to those steps.`;

export const SCORE_FACTS = `How credibility scores work (this is the answer to "how do credibility scores work", "why is this score low" and "how do I raise my score"):
- A credibility score is a number from 0 to 100 on a signed item. It says how much evidence stands behind the listing. It comes from two kinds of audit working together: system checks and human audits. Under 40 is shown as "Limited evidence", 40 to 69 as "Fair evidence" and 70 or more as "Strong evidence". On the item page it also shows as up to five crowns.
- It is an evidence score, not a probability that the item is real. Credabilia does not authenticate, grade or appraise items. For a valuable item, suggest an independent authentication company.
- A score belongs to an item, not to a person. Members do not have a credibility score; sellers have star ratings and reviews from buyers, and badges.
- The score has two sides: the evidence side (mostly system checks) and the community side (human audits).

The evidence side (system checks plus a check by our team):
- It starts from the rating Credabilia gives the company that issued the certificate: ${ISSUER_RATINGS}. These are Credabilia's own settings, not a measured accuracy rate.
- A certificate number typed in by the seller counts at 75% of that rating until a person on the Credabilia team confirms the number with the issuer. After that it counts in full and the listing says "Checked with the issuer". Issuers whose numbers cannot be looked up in public (${NO_LOOKUP_NAMES}) already have a lower rating, so their numbers count in full. Fiterman Sports does not use certificate numbers, so it keeps its flat rating.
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

// What the website serves at /api/bot-facts and what the bot checks before using it.
export const BOT_FACTS = { version: BOT_FACTS_VERSION, platform: PLATFORM_FACTS, score: SCORE_FACTS, ecosystem: ECOSYSTEM_FACTS, style: ANSWER_STYLE };
