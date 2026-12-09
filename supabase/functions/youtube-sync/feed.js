// Reads the channel's public YouTube feed (https://www.youtube.com/feeds/videos.xml?channel_id=..., the newest 15 uploads, no API key) and decides which
// Memorabilia Kingdom story each video belongs to. Shared by the youtube-sync edge function and the tests; plain JavaScript with no Deno or Node APIs.
export const CHANNEL_ID = 'UC8yIiMaeuYsIJD1_WcyhX6w';
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const decodeXml = text => String(text ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e.toLowerCase()]);
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m ? decodeXml(m[1]).trim() : ''; };

// Every entry the feed holds, newest first as YouTube sends them. An entry without a valid id, title or date is skipped (and named in `skipped`), never guessed.
export function parseFeed(xml) {
  const text = String(xml ?? '');
  // The feed names its channel without the "UC" every channel id starts with (each video carries the full id), so it is put back for comparison.
  const named = tag(text.split('<entry>')[0], 'yt:channelId');
  const channelId = named && !named.startsWith('UC') ? 'UC' + named : named;
  const items = [], skipped = [];
  for (const entry of text.split('<entry>').slice(1)) {
    const video_id = tag(entry, 'yt:videoId'), title = tag(entry, 'title') || tag(entry, 'media:title'), published = tag(entry, 'published');
    const time = Date.parse(published);
    if (!VIDEO_ID.test(video_id) || !title || Number.isNaN(time)) { skipped.push(video_id || '(no id)'); continue; }
    const href = (entry.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || [])[1] || '';
    const views = Number((entry.match(/<media:statistics[^>]*views="(\d+)"/) || [])[1]);
    items.push({ video_id, title: title.slice(0, 200), description: tag(entry, 'media:description').slice(0, 5000), published_at: new Date(time).toISOString(),
      is_short: href.includes('/shorts/'), views: Number.isFinite(views) ? views : null });
  }
  return { channelId, items, skipped };
}

// Words that say nothing about which story a video is: the show's own names and the words every title uses ("sells for", "signature", "record").
const COMMON = new Set(('the and for with what his her its their plus sells sold sell selling signature signatures signed autograph autographs record records value worth price prices ' +
  'david ortiz daily reacts reaction true crime credabilia king credion kings verdict shorts short million billion this that was were who how are from one two into ' +
  'behind real fake why does did has have had after before about over your you our new not but just than then them they she him all any here there which when where ' +
  'edition illustrated clip take brief part story collector collectors memorabilia auction auctions').split(' '));
// Lower-case words of three or more letters, plus every number (so "$4.875 Million" gives "4.875", "$302,400" gives "302400"); possessives are dropped.
export function keywords(text) {
  const words = String(text ?? '').toLowerCase().replace(/[’‘]/g, "'").replace(/'s\b/g, '').replace(/(\d),(?=\d{3}\b)/g, '$1').match(/[a-z]+|\d+(?:\.\d+)?/g) || [];
  return new Set(words.filter(w => (/^\d/.test(w) || w.length >= 3) && !COMMON.has(w)));
}

const DAY = 86400000;
// The story a video belongs to, or null. A video whose description links a story's Credabilia address belongs to that story. Otherwise its title must share at least
// two meaningful words with a story's title, covering at least half of the shorter title's words, and it must go up between a day before and four days after the
// story's date (the daily video and its story come out together). The best overlap wins; a tie goes to the story closest in time.
export function matchStory(video, stories) {
  const linked = String(video.description || '').match(/credabilia\.com\/kingdom\/([a-z0-9]+(?:-[a-z0-9]+)*)/i)?.[1]?.toLowerCase();
  if (linked && stories.some(s => s.slug === linked)) return { slug: linked, source: 'link' };
  const words = keywords(video.title), at = Date.parse(video.published_at);
  let best = null;
  for (const story of stories) {
    const day = Date.parse(story.published_on + 'T00:00:00Z');
    if (!(at >= day - DAY && at < day + 5 * DAY)) continue;
    const theirs = keywords(story.title);
    const shared = [...words].filter(w => theirs.has(w)).length;
    const score = shared / Math.min(words.size, theirs.size || 1);
    if (shared < 2 || score < 0.5) continue;
    const gap = Math.abs(at - day);
    if (!best || score > best.score || (score === best.score && gap < best.gap)) best = { slug: story.slug, score, gap };
  }
  return best ? { slug: best.slug, source: 'auto' } : null;
}
