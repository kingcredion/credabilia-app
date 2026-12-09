// Called hourly by pg_cron (202612080194_youtube_sync_schedule.sql) via pg_net, authenticated with the real service role key as a Supabase-issued JWT.
//
// Reads the King Credion YouTube channel's public feed and saves each video (see feed.js), so the Memorabilia Kingdom can show it: on its story's page and on
// /kingdom/videos. It only adds and updates, never deletes, so a feed outage cannot remove anything. A video's story is chosen once (by a Credabilia link in its
// description, or by its title and date) and never changed afterwards, so a match fixed by hand in the database stays fixed; hidden videos stay hidden.
import { parseFeed, matchStory, CHANNEL_ID } from './feed.js';

export const FEED_URL = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;
const FEED_TIMEOUT_MS = 15000, MAX_FEED_BYTES = 2 * 1024 * 1024, MATCH_DAYS = 10;

function isServiceRole(request) {
  try {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.role === 'service_role';
  } catch { return false; }
}

export async function readFeed(url, fetchFn) {
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), FEED_TIMEOUT_MS);
  try {
    const response = await fetchFn(url, { signal: controller.signal, headers: { accept: 'application/atom+xml, application/xml, text/xml' } });
    if (!response.ok) throw new Error('The YouTube feed answered with status ' + response.status + '.');
    const text = await response.text();
    if (text.length > MAX_FEED_BYTES) throw new Error('The YouTube feed is larger than expected.');
    return text;
  } catch (error) {
    throw new Error(error?.name === 'AbortError' ? 'The YouTube feed did not answer in time.' : error.message);
  } finally { clearTimeout(timer); }
}

export function createHandler({ createClient, env, fetchFn = fetch, now = () => Date.now() }) {
  const reply = (body, status = 200) => Response.json(body, { status });
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    if (!isServiceRole(request)) return reply({ error: 'Not allowed.' }, 403);
    const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
    const status = fields => db.from('youtube_sync_status').upsert({ id: true, last_run_at: new Date(now()).toISOString(), ...fields }).then(() => {}, () => {});
    try {
      const feed = parseFeed(await readFeed(FEED_URL, fetchFn));
      // Only Credabilia's own channel: a redirect to some other channel's feed is refused rather than saved.
      if (feed.channelId !== CHANNEL_ID) throw new Error('The feed is not the Credabilia channel.');
      if (feed.items.length === 0) throw new Error('The YouTube feed has no readable videos, so nothing was changed.');

      const known = await db.from('youtube_videos').select('video_id').in('video_id', feed.items.map(v => v.video_id));
      if (known.error) throw new Error('Could not read saved videos: ' + known.error.message);
      const added = feed.items.length - (known.data || []).length;
      // Only the feed's own fields are written, so an existing story match or "hidden" mark is left as it was.
      const saved = await db.from('youtube_videos').upsert(feed.items.map(v => ({ ...v, updated_at: new Date(now()).toISOString() })), { onConflict: 'video_id' });
      if (saved.error) throw new Error('Could not save videos: ' + saved.error.message);

      // Recent videos without a story yet get one if it has appeared since (a story can be published after its video).
      const since = new Date(now() - MATCH_DAYS * 86400000).toISOString();
      const [open, stories] = await Promise.all([
        db.from('youtube_videos').select('video_id,title,description,published_at').is('story_slug', null).gte('published_at', since),
        db.from('kingdom_articles').select('slug,title,published_on').eq('static_page', false).is('withdrawn_at', null).gte('published_on', new Date(now() - (MATCH_DAYS + 5) * 86400000).toISOString().slice(0, 10)),
      ]);
      if (open.error || stories.error) throw new Error('Could not read videos or stories to match: ' + (open.error || stories.error).message);
      let matched = 0;
      for (const video of open.data || []) {
        const match = matchStory(video, stories.data || []);
        if (!match) continue;
        const done = await db.from('youtube_videos').update({ story_slug: match.slug, match_source: match.source }).eq('video_id', video.video_id).is('story_slug', null);
        if (!done.error) matched += 1;
      }
      await status({ last_ok_at: new Date(now()).toISOString(), last_error: null, found: feed.items.length, added, matched });
      return reply({ ok: true, found: feed.items.length, added, matched, skipped: feed.skipped.length });
    } catch (error) {
      await status({ last_error: String(error.message).slice(0, 500) });
      return reply({ ok: false, error: error.message }, 502);
    }
  };
}
