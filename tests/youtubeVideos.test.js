import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, matchStory, keywords, CHANNEL_ID } from '../supabase/functions/youtube-sync/feed.js';
import { createHandler as createSync } from '../supabase/functions/youtube-sync/handler.js';
import { createHandler, storyPage, archivePage, videosPage } from '../api/kingdom.js';
import { sitemapUrls } from '../middleware.js';

const entry = ({ id = 'NC3cPnjUB6c', title = 'Real Babe Ruth Ball or FBI Evidence?', published = '2026-12-06T17:02:11+00:00', short = true, views = 702, description = 'The Smithsonian holds one.\n\nIf you have something you&#39;d like to sell, go ahead and upload it to Credabilia.com.' } = {}) =>
  `<entry><id>yt:video:${id}</id><yt:videoId>${id}</yt:videoId><yt:channelId>${CHANNEL_ID}</yt:channelId><title>${title}</title><link rel="alternate" href="https://www.youtube.com/${short ? 'shorts/' : 'watch?v='}${id}"/><published>${published}</published><media:group><media:title>${title}</media:title><media:description>${description}</media:description><media:community><media:statistics views="${views}"/></media:community></media:group></entry>`;
// As YouTube really sends it: the feed's own channel id lacks the leading "UC" that each video's channel id has.
const feed = entries => `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015"><yt:channelId>${CHANNEL_ID.slice(2)}</yt:channelId><title>King Credion</title>${entries.join('')}</feed>`;

const stories = [
  { slug: 'darth', published_on: '2026-11-14', title: 'Darth Vader\'s "I Am Your Father" Lightsaber Sells for $4.875 Million at Heritage Auctions' },
  { slug: 'painting', published_on: '2026-12-05', title: 'He Paid $4 for a Painting. Folded Behind It Was a First Printing of the Declaration' },
  { slug: 'ruth', published_on: '2026-12-06', title: 'One Babe Ruth Ball Is in the Smithsonian. The Other Is FBI Evidence' },
  { slug: 'maradona', published_on: '2026-12-08', title: "Maradona's Hand of God Shirt vs. Jordan's Last Dance Jersey: Which Sold for More?" },
];
const video = (title, published_at, description = '') => ({ title, published_at, description });

test('the feed is read into videos: id, title with entities decoded, date, Short or not, views', () => {
  const { channelId, items, skipped } = parseFeed(feed([entry(), entry({ id: 'FlZoPK4A6yA', title: 'Tupac &amp; the Haiku', short: false, views: 38 }), entry({ id: 'bad' })]));
  assert.equal(channelId, CHANNEL_ID);
  assert.deepEqual(skipped, ['bad']);
  assert.equal(items.length, 2);
  assert.deepEqual({ ...items[0], description: undefined }, { video_id: 'NC3cPnjUB6c', title: 'Real Babe Ruth Ball or FBI Evidence?', description: undefined, published_at: '2026-12-06T17:02:11.000Z', is_short: true, views: 702 });
  assert.match(items[0].description, /you'd like to sell/);
  assert.equal(items[1].title, 'Tupac & the Haiku');
  assert.equal(items[1].is_short, false);
});

test('a video matches its story by shared title words within days of it, and nothing else', () => {
  assert.equal(matchStory(video('Real Babe Ruth Ball or FBI Evidence?', '2026-12-06T17:00:00Z'), stories)?.slug, 'ruth');
  assert.equal(matchStory(video('A $4 Painting. Something Was Hiding Behind It.', '2026-12-05T20:00:00Z'), stories)?.slug, 'painting');
  assert.equal(matchStory(video("David Ortiz Daily: Darth Vader's Lightsaber Sells for $4.875 Million", '2026-11-14T18:00:00Z'), stories)?.slug, 'darth');
  // Same day, different subject; or the right subject but weeks away from the story.
  assert.equal(matchStory(video("Is Tupac's $302,400 Haiku His Most Important Signature? King Credion's Verdict", '2026-12-06T17:00:00Z'), stories), null);
  assert.equal(matchStory(video('One Sold for $12.6M. Which Baseball Card?', '2026-12-08T17:00:00Z'), stories), null);
  assert.equal(matchStory(video('Real Babe Ruth Ball or FBI Evidence?', '2026-11-20T17:00:00Z'), stories), null);
  // The show's own words ("David Ortiz Daily", "sells for", "signature") never count as a match.
  assert.equal(matchStory(video('David Ortiz Daily - Signature Sells for a Record Million', '2026-12-08T17:00:00Z'), stories), null);
  assert.ok(keywords("Kobe's $1,830,000 jersey").has('1830000'));
});

test('a Credabilia link in the description names the story, whatever the title says', () => {
  const m = matchStory(video('Watch this', '2026-12-30T00:00:00Z', 'Full story: https://credabilia.com/kingdom/maradona'), stories);
  assert.deepEqual(m, { slug: 'maradona', source: 'link' });
  assert.equal(matchStory(video('Watch this', '2026-12-30T00:00:00Z', 'https://credabilia.com/kingdom/not-a-story'), stories), null);
});

test('story page shows its videos as tap-to-play thumbnails with VideoObject data; no player loads up front', () => {
  const story = { slug: 'ruth', title: 'One Babe Ruth Ball', description: 'Two balls', published_on: '2026-12-06', sections: [{ text: 'Para.', source: 'https://si.edu/x' }] };
  const html = storyPage(story, [
    { video_id: 'NC3cPnjUB6c', title: 'Real <Ruth> Ball?', description: 'The Smithsonian holds one.\nMore', published_at: '2026-12-06T17:02:11.000Z', is_short: true },
    { video_id: 'FlZoPK4A6yA', title: 'Ruth, the full episode', description: '', published_at: '2026-12-06T19:00:00.000Z', is_short: false },
    { video_id: 'bad id', title: 'Ignored', published_at: '2026-12-06T19:00:00.000Z' },
  ]);
  assert.ok(html.indexOf('FlZoPK4A6yA') < html.indexOf('NC3cPnjUB6c'), 'full episode first');
  assert.match(html, /href="https:\/\/www.youtube.com\/shorts\/NC3cPnjUB6c" data-video="NC3cPnjUB6c"/);
  assert.match(html, /Real &lt;Ruth&gt; Ball\?/);
  assert.doesNotMatch(html, /<iframe/);
  assert.doesNotMatch(html, /bad id/);
  assert.match(html, /youtube-nocookie\.com\/embed\//);
  const ld = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(ld.video.length, 2);
  assert.equal(ld.video[1].description, 'The Smithsonian holds one.');
  assert.equal(ld.video[0].uploadDate, '2026-12-06T19:00:00.000Z');
  // A story without videos is unchanged: no player script, no video data.
  const plain = storyPage(story);
  assert.doesNotMatch(plain, /data-video|youtube/);
  assert.equal(JSON.parse(plain.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]).video, undefined);
});

test('videos page lists episodes then Shorts, links stories, and the archive marks stories with video', async () => {
  const html = videosPage([
    { video_id: 'NC3cPnjUB6c', title: 'Real Babe Ruth Ball?', published_at: '2026-12-06T17:02:11Z', is_short: true, story_slug: 'ruth' },
    { video_id: 'FlZoPK4A6yA', title: 'Tupac episode', published_at: '2026-12-05T10:00:00Z', is_short: false, story_slug: null },
  ], new Map([['ruth', 'One Babe Ruth Ball']]));
  assert.ok(html.indexOf('<h2>Episodes</h2>') < html.indexOf('<h2>Shorts</h2>'));
  assert.match(html, /<a href="\/kingdom\/ruth">Read the story<\/a>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/credabilia.com\/kingdom\/videos">/);
  assert.match(videosPage([]), /Videos are on their way/);
  const archive = archivePage([{ slug: 'ruth', title: 'Ruth', description: 'd', published_on: '2026-12-06' }, { slug: 'x', title: 'X', description: 'd', published_on: '2026-12-05' }], new Set(['ruth']));
  assert.equal(archive.match(/class="has-video"/g).length, 1);
  assert.match(archive, /href="\/kingdom\/videos"/);

  const env = name => ({ VITE_SUPABASE_URL: 'https://db.example', VITE_SUPABASE_PUBLISHABLE_KEY: 'pk' })[name];
  const run = (handler, query) => new Promise(resolve => handler({ query }, { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(body) { resolve({ status: this.statusCode, body }); } }));
  const asked = [];
  const handler = createHandler({ env, fetcher: async url => { asked.push(url); return new Response(url.includes('youtube_videos') ? JSON.stringify([{ video_id: 'NC3cPnjUB6c', title: 'Real Babe Ruth Ball?', published_at: '2026-12-06T17:02:11Z', is_short: true, story_slug: 'ruth' }]) : '[]'); } });
  const r = await run(handler, { slug: 'videos' });
  assert.equal(r.status, 200);
  assert.match(r.body, /NC3cPnjUB6c/);
  // A story whose video lookup fails still shows (without the video).
  const failing = createHandler({ env, fetcher: async url => url.includes('youtube_videos') ? new Response('x', { status: 500 }) : new Response(JSON.stringify([{ slug: 'ruth', title: 'Ruth', description: 'd', published_on: '2026-12-06', sections: [] }])) });
  const s = await run(failing, { slug: 'ruth' });
  assert.equal(s.status, 200);
  assert.doesNotMatch(s.body, /data-video/);
  assert.ok(sitemapUrls({ kingdom_articles: [] }).some(u => u.loc === 'https://credabilia.com/kingdom/videos'));
});

// A tiny stand-in for the Supabase client: records writes and answers reads from an in-memory table.
function fakeDb({ saved = [], articles = stories } = {}) {
  const rows = new Map(saved.map(r => [r.video_id, { ...r }]));
  const writes = [];
  const query = table => {
    const filters = [];
    const q = {
      select() { return q; }, in(col, vals) { filters.push(r => vals.includes(r[col])); return q; }, is(col, v) { filters.push(r => (r[col] ?? null) === v); return q; },
      gte(col, v) { filters.push(r => String(r[col]) >= v); return q; }, eq(col, v) { filters.push(r => r[col] === v); return q; },
      upsert(list) { writes.push({ table, list }); if (table === 'youtube_videos') for (const v of list) rows.set(v.video_id, { ...(rows.get(v.video_id) || {}), ...v }); return Promise.resolve({ error: null }); },
      update(fields) { const f = []; const u = { eq(c, v) { f.push(r => r[c] === v); return u; }, is(c, v) { f.push(r => (r[c] ?? null) === v); return u; }, then(ok) { for (const r of rows.values()) if (f.every(fn => fn(r))) Object.assign(r, fields); writes.push({ table, fields }); return Promise.resolve({ error: null }).then(ok); } }; return u; },
      then(ok) { const source = table === 'kingdom_articles' ? articles.map(a => ({ static_page: false, withdrawn_at: null, ...a })) : [...rows.values()]; return Promise.resolve({ data: source.filter(r => filters.every(fn => fn(r))), error: null }).then(ok); },
    };
    return q;
  };
  return { client: { from: query }, rows, writes };
}
const serviceToken = 'x.' + btoa(JSON.stringify({ role: 'service_role' })) + '.y';
const post = (token = serviceToken) => new Request('https://fn.example', { method: 'POST', headers: { authorization: 'Bearer ' + token } });

test('sync saves the feed, matches new videos to stories, keeps hand-made matches, and refuses other channels and outsiders', async () => {
  const db = fakeDb({ saved: [{ video_id: 'B5np8Iexou0', title: 'old', published_at: '2026-12-05T20:00:00.000Z', story_slug: 'maradona', match_source: 'manual' }] });
  const now = () => Date.parse('2026-12-08T12:00:00Z');
  const xml = feed([entry(), entry({ id: 'B5np8Iexou0', title: 'A $4 Painting. Something Was Hiding Behind It.', published: '2026-12-05T20:00:00+00:00' })]);
  const sync = createSync({ createClient: () => db.client, env: () => 'x', fetchFn: async () => new Response(xml), now });
  const res = await (await sync(post())).json();
  assert.deepEqual({ ok: res.ok, found: res.found, added: res.added, matched: res.matched }, { ok: true, found: 2, added: 1, matched: 1 });
  assert.equal(db.rows.get('NC3cPnjUB6c').story_slug, 'ruth');
  assert.equal(db.rows.get('B5np8Iexou0').story_slug, 'maradona', 'a hand-set match is never replaced');
  assert.equal(db.rows.get('B5np8Iexou0').title, 'A $4 Painting. Something Was Hiding Behind It.');

  assert.equal((await sync(post('x.' + btoa(JSON.stringify({ role: 'anon' })) + '.y'))).status, 403);
  const other = createSync({ createClient: () => fakeDb().client, env: () => 'x', fetchFn: async () => new Response(feed([entry()]).replace(CHANNEL_ID.slice(2), 'someoneelse000000000000')), now });
  const refused = await other(post());
  assert.equal(refused.status, 502);
  assert.match((await refused.json()).error, /not the Credabilia channel/);
});
