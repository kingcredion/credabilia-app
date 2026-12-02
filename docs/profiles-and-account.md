# Profiles for everyone and the Account section

Built 2026-12-02. **Nothing here is live until it is deployed** (see "To go live" below).

## What changed
- **Every account is a public profile** at `credabilia.com/<link>`: photo, display name, a short bio (300 characters), member-since, and for sellers their listings, rating and reviews. Every account gets an automatic link (`member-a1b2c3`); a seller can still choose a store name (Account > Edit profile). The old storefront banner picture is gone from the page (the file `public/brand/king-storefront-v4-1000.webp` is no longer used and can be deleted).
- **The profile pop-up is gone.** The avatar (top bar, and Profile in the phone's bottom bar) opens **Your account**, a section with its own pages and addresses: `/account` (Dashboard), `/account/profile`, `/account/payouts`, `/account/notifications`, `/account/privacy`, `/account/admin` (operator only). `robots.txt` keeps `/account` out of search.
- **Names are links.** The other person's name opens their profile from Messages (a "View profile" bar above the chat) and on the item page ("Shared by ..."). Profiles open inside the app with a **Back** button that returns to the exact chat or item.
- Public pages that are empty (no listings, no bio) say `noindex`.

## Dashboard (redesigned 2026-12-02)
`/account` shows: a **Needs your attention** list (the bell's alerts grouped with counts, each opens where the bell would), **Revenue earned** as the headline with a 30-day sales chart, numbers grouped as **Selling / Buying / Community**, the **latest 5 sales** with a status pill (To ship, Shipped, Paid out, Refunded...), and quick actions. Built from data the app already loads (`src/Dashboard.jsx`, arithmetic in `src/dashboardData.js`), so no new database calls. Real analytics (views, conversion) need tracking we do not collect yet.

## Direct messages (added 2026-12-02)
A **Message** button on every other member's profile. Separate from item conversations (those are untouched); the Messages inbox shows both.
- **Requests:** the first message is a request (one message, max 500 characters). The other person sees Accept / Decline / Decline and block, or just replies (replying accepts). Until then the sender cannot write more. A declined request can never be sent again; it leaves the decliner's inbox.
- **Limits:** 5 new conversations a day (2 while the account is under a week old), 15 requests waiting at once, 20 messages a minute.
- **Contact filter:** no links, emails, phone numbers, social handles or payment apps (same rule as the bio; database `message_contact_problem`, app `messageProblem`).
- **Who can message me** (Account > Privacy and account): everyone / people I have traded with / no one. Existing conversations carry on; buyers can always message about listings.
- Block works both ways, deleted and banned accounts cannot be messaged, report a person from the conversation or profile. When a person is reported, the operator sees that person's direct messages to the reporter (admin Reports tab); nothing else is readable.
- Alerts: the bell, the Messages badge and phone push work like item messages. Privacy policy updated.

## Safety
- Bio rules (database `profile_bio_problem`, mirrored in `src/profileRules.js`): no links, emails, phone numbers, social handles or payment/social apps. Deals and payments stay inside Credabilia.
- Photos: one square JPEG (512 px, max 1 MB) per member in the public `avatars` bucket; only the member's own folder can be written. Choosing a photo opens an adjust screen (drag and zoom up to 4x, arrow keys work too) before it saves (`src/AvatarCropper.jsx`, arithmetic in `src/avatarImage.js`).
- **Automatic check** (`check-profile-content` function, OpenAI's free moderation, text and photo judged separately): queued by the database a few seconds after a bio or photo is saved; anything flagged is removed, the member sees a note on Edit profile, the admin gets an "Admin Alert: Profile Content Removed" Klaviyo event. If the checking service is down nothing changes. Cannot be skipped by the app.
- Report and Block on every other member's profile; the admin sees "Admin: clear photo and bio" on any profile (`admin_clear_profile_content`). Deleted and banned accounts have no page, and deleting an account wipes the bio and photo.

## To go live (needs the owner's approval for each step)
1. Apply migrations `202612020184_profiles_for_everyone.sql`, `202612020185_profile_content_check.sql` and `202612020186_direct_messages.sql` (production database).
2. Deploy the edge function `check-profile-content` (verify_jwt **false**, like `check-listing-fit`). It uses the existing `OPENAI_API_KEY` secret.
3. Push the code to `main` (Vercel deploys the website, `middleware.js` included).
4. The phone apps carry the web code inside them: a new iOS and Android build is needed for the apps to get the profile pages and Account section.
5. Before the next store submission: turn the review login ON, and update reviewer notes (the path to delete an account is now Profile > Privacy and account > Delete account; docs already updated).
6. Optional: the four operator alert emails in Klaviyo still say "Profile and settings, then Admin"; change to "your Account, then Admin" (copies in `docs/email-templates/` are updated).

## Not built yet
- Group chats, following, and reporting a single message (a report is about the person; the operator sees the messages they sent the reporter).
- Analytics on the Dashboard page (the page is ready for it).
