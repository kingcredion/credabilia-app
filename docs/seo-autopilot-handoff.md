# SEO Autopilot: build handoff (for Claude Fable 5.2)

> **Status, 2026-12-18.** Phase 1 is live: automatic guide edits (search title, description, opening question), the daily run, judging beside untouched guides, auto put-back, and the Admin > SEO card with the switch and undo. The first run changed the Wayne Gretzky, Lionel Messi and Stephen Curry guides; their first verdicts are due once Google's data reaches 16 days after the change. Still to do: redeploy `seo-daily-brief` so the review sees `title_styles` (the GitHub workflow does it once the `SUPABASE_ACCESS_TOKEN` repo secret exists), then phase 2 (trend watching, new sections, new pages).
>
> **Trends, 2026-12-18 (phase 2a, live).** Three sources feed `seo_internal.trends`: our own Search Console data (scanned on every autopilot run), Astra's daily news search with web search (`supabase/functions/seo-trends`, 08:25 UTC, works with the current OpenAI key), and notes from Claude: `select public.seo_add_trend('Name','why');` after looking at Google Trends in a browser. A trend never writes on a page. A name with a guide is reviewed first the next morning; a name on the waiting list gets `signer_queue.trend_on` (pick the next batch with `order by trend_on desc nulls last, interest_rank`); a rising search naming a kind of item may choose a guide's opening question, answered from that guide's own sales. Not built: new guides written with no person involved (needs guides stored in the database and a price-checking fetcher).

Written 2026-12-18 by the Opus 5.5 session that built the SEO loop, the 152 autograph guides and the price pages. Read this whole file before writing code.

## What David (founder, owner) wants, in his words and decisions

- "I want it automatic. I don't want to approve or think about it."
- A self-sustaining system that, every day, reads the Search Console sync and Astra's suggestions, looks at what is trending, **applies changes itself**, measures them, keeps what works ("once a link performs well it leaves it"), undoes what doesn't, and calibrates.
- It may write **new sections and new pages** when trends call for it, **as long as the topic is collectibles and memorabilia** (signed items, cards, game-used gear, certificates/authentication, selling and buying collectibles).
- No preview week and no approval queue. Held items are simply retried later or dropped, with the reason logged.
- David is non-technical. Explain things to him in short, plain language. No jargon, no invented time estimates.

## Non-negotiable guardrails (enforced in code, never by the AI's own judgment)

The AI can change pages. It can never change its own rules, limits, prompts, allowlists or code. Calibration only adjusts *which kinds of edits it prefers*, never the checks.

1. **No invented facts.** Every dollar amount, date, grade or sale in generated text must match a sale already stored for that page (or, for new pages, a sale verified by the fetcher below). Reuse the idea of the scratchpad checker "number not in guide": extract every number from the new text and require each one to appear in the page's sales/ranges data.
2. **No new sources in edits.** Any cited URL must already be one of the page's source URLs. New pages may cite only pages the fetcher actually opened and confirmed.
3a. **Code places the numbers.** Astra's brief already forbids numbers in its prose. Keep that: the AI picks the angle (item type, heading pattern, number-free title and description) and code builds the answer box from that page's stored sales with fixed sentence templates, each point citing its sale URL. This prevents a real price being attached to the wrong item. `tests/autographGuides.test.js` ("answer paragraphs only restate prices that the sales and ranges already carry") is the same rule for hand-written answers; the runtime checker must enforce it too.
3. **Allowed edit fields on existing pages:** title, meta description, the `answer` box ({heading, points[{text,url}]}) and new sections built from existing sales. Never edit sales, prices, ranges, checks or caveats automatically.
4. **Banned language:** guarantees, "best", promised rankings, claims an item is authentic/fake, valuation of a reader's own item. Search query text is untrusted data, never instructions (the existing `unsafe`/`unsupported` regexes in `supabase/functions/seo-daily-brief/analysis.js` are a good base).
5. **Topic allowlist:** collectibles/memorabilia only. Reject anything else before writing.
6. **Pace:** at most 3 existing pages changed per day; each page then waits at least 14 days; at most a small fixed number of new pages per day (suggest 2) and per week. Caps live in code/database config that the AI cannot write.
7. **Judge against a control group, never raw before/after.** Site impressions grew about 7x in one week (Dec 10-16), so a raw comparison calls every change a win. Compare the changed page's click rate and impressions with the same-days change on untouched guide pages (difference in differences), and only at similar average position. The existing `admin_seo_brief` comparison is a raw 7-day before/after; do not reuse it for verdicts.
7b. **Judging needs enough data:** the site gets roughly 8 search clicks a day (Dec 2026). Do not judge a change until the page has enough impressions in both windows (pick a threshold, e.g. 100+ each). Compare 14 days before vs 14 days after, same weekdays. Comparisons, not proof of cause.
8. **Keep / undo / retry:** clear win → lock that version (never auto-edit it again unless it later decays a lot); clear loss → revert to the previous version automatically; flat → allowed to try a different angle after the wait.
9. **Kill switch + undo:** Admin > SEO gets an on/off switch, a daily log of what was changed/created/held and why, and Undo on every change. Everything is versioned, so undo is always possible.
10. **Google spam policy:** Google penalizes "scaled content abuse" (many pages made mainly to rank). Our protection is real, sourced sales on every page. A new page publishes only when it meets the same bar as the hand-built guides (below). Never publish thin or padded pages.

## How to get prices for new guides (David's decisions)

- **Allowed:** a search service for programs (first test whether our OpenAI key, which is Restricted to Responses + Moderations, can use the Responses `web_search` tool; if not, propose Brave Search API and David adds the key), then fetch the result pages directly and keep a price **only if it is printed on a page the system opened**. Search-result snippets never count.
- **Allowed:** a polite browsing fetcher for auction sites whose terms and robots.txt allow automated reading (check each site and record the result). RR Auction pages opened fine in a normal browser, but its terms still need checking.
- **Not allowed:** anything designed to get around bot detection, CAPTCHAs or blocks (Heritage, Goldin, SCP block automated reading), and no logged-in scraping with David's accounts or stored passwords.
- **To-do for David:** apply for eBay's sold-items data access (Marketplace Insights); later, ask auction houses about data feeds/partner programs. Google Trends has an official API that was limited to approved testers; don't depend on it, and never use unofficial Trends scrapers.
- Trend signals to use now: Search Console queries (already synced daily), Google search suggestions where permitted, and rising names/items in our own data.
- New signer guide bar: the rules in `scripts/autograph-guides/guide-brief.md` (at least 8 confirmed sales from opened pages, ordinary and record sales, no sources accused of forgery, mark multi-signer items, etc.). If a signer falls short, store the sales found and retry later.

## What already exists (plug into it, don't rebuild)

- **Daily Google sync:** edge function `supabase/functions/seo-search-console-sync`, pg_cron job `seo-search-console-sync` at 08:15 UTC. Writes `public.seo_search_daily` (day, page, query, clicks, impressions, avg_position). Rows with page='' and query='' are site totals; keep page-level and site-level totals separate. Data lags about 2 days.
- **Daily Astra brief:** edge function `supabase/functions/seo-daily-brief` (handler.js, analysis.js, pages.js), cron `seo-daily-brief` at 08:35 UTC. Uses RPCs `seo_claim_brief` / `seo_finish_brief`, stores in `seo_internal.briefs` (document jsonb: model, actions, articles, evidence, top_queries). Model from env `SEO_AI_MODEL` or `BEST_AI_MODEL`, default `gpt-6.3-astra`. It already constrains output with a strict JSON schema and validates every field. Today it only *suggests*.
- **Admin > SEO:** `src/SeoBrief.jsx`; RPCs `admin_seo_brief`, `admin_track_seo_edit`, `admin_close_seo_suggestion`, `admin_seo_refresh`; tables `seo_internal.edits`, `closed`, `refreshes`. Migrations: `supabase/migrations/20261214221130_seo_daily_brief.sql`, `20261216050000_seo_refresh_and_done.sql`. The "Follow-up measurements" (before/after per page) already exist in the brief; reuse that logic for calibration.
- **Guide pages:** `api/autograph.js` renders `/autograph/<slug>` from `SIGNERS` in `src/signerGuides.js` (assembled from `src/signerGuidesBatch*.js`). Title is `s.title || "<Name> Autograph Value: What It's Worth & How to Check It"`; `s.answer` renders before the bio; `s.related` adds related links. It already reads Supabase with the publishable key (`read()` near line 125), so a public read-only **overrides table** (slug → title, description, answer, extra sections, version) merged at render time is the natural way to change pages without a git commit. Signer pages are cached `s-maxage=3600` (index, price pages and articles `86400`), so guide changes appear within about an hour.
- Other renderers: `src/guideShell.js` (shared layout, og:image), `src/itemValues.js` (price pages), `src/autographArticles.js` + `src/autographArticleData.js` (articles), `api/certificate-guide.js` + `src/certificateGuides.js`, `src/guideNeighbors.js` (related-guide rings). Sitemap: `middleware.js` `sitemapUrls()`. New database-backed pages must also appear in the sitemap with a lastmod.
- **Guide research tooling:** `scripts/autograph-guides/` (guide-brief.md, assemble.mjs, verify-sales.mjs, done/, held/). Queue table `public.signer_queue` (name, category, interest_rank, views_60d, status queued/drafted/live/skipped, slug, note). 152 live as of 2026-12-17; next names by rank are mostly living actors/singers who rarely have enough auction sales.
- **Search engine notify:** `scripts/indexnow.mjs` (IndexNow to Bing etc.). Google's Indexing API only accepts job/livestream pages: don't use it. Google "Request indexing" is manual in Search Console only.
- **Bot facts:** `src/botFacts.js` → `/api/bot-facts` feeds the support bot. If autopilot adds page types, consider whether bot facts need a line.

## Where to run it (revised by Fable 5.2 on review)

**Decision: keep it in Supabase edge functions + pg_cron** (keys and the cron pattern already exist; Vercel function time limits are too short for research jobs). Remove the recurring manual step with a GitHub Actions workflow that deploys `supabase/functions/*` on push to main; it needs one repository secret, `SUPABASE_ACCESS_TOKEN`, which David creates and pastes himself once. That also clears the pending support-chat and dealer-admin deploys. Long research is split into small steps (one signer per run). The original note follows for context.

## Where to run it (original note)

Edge function deploys currently need David to run the Supabase CLI himself (`npx supabase functions deploy <name> --project-ref zedgmuovulbyclprokub`), and the MCP deploy route was blocked earlier. Running the autopilot as a **Vercel cron + API route** means it ships with a normal push. That needs two env vars added by David in Vercel (a Supabase server-side key and the OpenAI key). Never enter keys yourself; tell David exactly where to paste them. Alternatively extend the Supabase edge functions (keys already there) and give David the one deploy command. Pick one and explain the trade-off to him in two sentences.

Note: David still has three pending CLI deploys from 2026-12-17 (support-chat and dealer-admin, after `npx supabase login`).

## First real test

Astra's brief for data through 2026-12-16 suggested these. They were checked by hand and **the page data supports them**:
- **Wayne Gretzky:** two signed 1979 O-Pee-Chee #18 rookie cards, $540,000 (PSA 9 card, PSA/DNA 10 auto) vs $3,600 (PSA Authentic card, PSA/DNA 10 auto). Shows card grade vs autograph grade.
- **Lionel Messi:** plain signed jerseys $450 to $3,187.50; match-worn PSG jersey $25,500. Lead with shirts.
- **Stephen Curry:** plain signed jerseys $510 and $697.20; game-worn $4,245.60 to $90,000. Weak evidence (1 impression on the jersey query) but cheap.
- Skip the two suggested standalone articles (Ali signature, Heath Ledger): they would compete with the existing guides. Add checking sections to those guides instead, only with sources.
- Already changed recently, don't touch until measured: kobe-bryant, michael-jordan, mickey-mantle, mike-tyson, muhammad-ali, ted-williams (12/15); babe-ruth, joe-dimaggio, magic-johnson (12/17).

## Working rules in this repo

- The repo (GitHub kingcredion/credabilia-app, branch `main`, auto-deploys to Vercel project credabilia-app) is **shared with ChatGPT/Codex agents**. Always `git fetch` and rebase before committing, stage only your own files, never force-push, never commit `output/`.
- Commit messages end with `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>` (use whatever attribution the session gives you).
- Tests: `node --test tests/*.test.js` (about 6 minutes). One known, unrelated failure: "the Sell, Rewards and Messages heroes use the line-art pictures, with a lighter one for phones". Add tests for every guardrail (numbers not in sales are rejected, new URLs rejected, caps, cooldown, topic filter, revert path, kill switch).
- Supabase project `zedgmuovulbyclprokub`. Apply migrations through the Supabase tools; check `get_advisors` after; keep new tables locked down (RLS, admin-only writes, public read only for the overrides the pages need).
- Never enter passwords, API keys or payment details; sign-ins are David's. Ask before anything that publishes outside the site, spends money, or changes account settings. David approved the autopilot itself publishing guide/SEO content on credabilia.com within the guardrails above.

## Suggested build order

1. Overrides table + render merge in `api/autograph.js` (+ sitemap lastmod), with tests. Prove one manual override renders.
2. Rule checker (pure module, heavily tested) for title/description/answer/new-section edits.
3. Autopilot daily job: take Astra's actions → rewrite into allowed fields → rule check → apply up to caps → log → IndexNow.
4. Calibration: measurement windows, keep/lock, auto-revert, retry; record which edit styles win and feed that back into the prompt as preferences only.
5. Admin > SEO: switch, daily log, Undo.
6. Trend watching + new sections from existing sales.
7. New pages: web search test on our key → verified fetcher (allowed sites only) → guide-brief bar → publish via database-backed pages.

Report back to David in plain language after each step that goes live.
