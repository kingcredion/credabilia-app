// The Memorabilia Kingdom: /kingdom (archive, newest first) and /kingdom/<slug> (one story), drawn from
// public.kingdom_articles so a story that passes the automatic source check is live without a rebuild.
// Hand-built stories (static_page rows, e.g. the Lennon article) keep their own HTML file and only
// appear in the archive list; vercel.json routes their addresses to those files.
import { signerPath, createGuideStore } from '../src/signerGuides.js';
import { neighbors } from '../src/guideNeighbors.js';
const SITE = 'https://credabilia.com';
// The autograph guides for people a story is about: any guide whose signer is named in the story's title.
export const guidesFor = (title, signers) => signers.filter(s => (s.match || []).some(name => String(title || '').toLowerCase().includes(name.toLowerCase())));
const STYLE = `*{box-sizing:border-box}body{margin:0;background:#f9f7ee;color:#19342e;font:18px/1.6 system-ui,sans-serif}header{background:#0b2923;color:#faf5de;border-bottom:3px solid #bd9754}header div,main{max-width:52rem;margin:auto;padding:2rem clamp(1.25rem,5vw,3rem)}header a{color:#f2d193;font-weight:650}h1,h2{font-family:Georgia,serif;line-height:1.1;text-wrap:balance}h1{font-size:clamp(2.6rem,7vw,4.6rem);margin:2rem 0 1rem}h2{font-size:clamp(1.6rem,4vw,2.35rem);margin:.55rem 0}article{padding:1.5rem 0;border-bottom:1px solid #d0c7ad}time{color:#53665c;font-size:.9rem}h2 a{color:inherit;text-decoration-thickness:1px;text-underline-offset:4px}p{margin:.7rem 0}`;
const STORY_STYLE = `*{box-sizing:border-box}body{margin:0;background:#faf8f1;color:#192f2b;font:18px/1.65 system-ui,sans-serif}header{background:#0b2923;padding:1rem max(6vw,calc((100vw - 46rem)/2));border-bottom:3px solid #cda85d}header a{color:#f5dd9d;text-decoration:none;font-weight:700}main{max-width:46rem;margin:auto;padding:3rem 1.3rem 5rem}h1,h2{font-family:Georgia,serif;line-height:1.1;text-wrap:balance}h1{font-size:clamp(2.4rem,7vw,3.8rem);margin:.6rem 0 1.4rem}h2{font-size:clamp(1.45rem,4vw,1.9rem);margin:2.2rem 0 .4rem}small,small a,.note{color:#53665c}a{color:#1d5a4c}p a{white-space:nowrap}.note{font-size:.9rem;border-top:1px solid #d6ccb0;margin-top:3rem;padding-top:1rem}`;

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const displayDate = date => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'));
// Every Kingdom page ends with a way into the marketplace, so readers and search engines can go from a story to the listings.
export const MARKET_FOOTER = '<footer class="kingdom-market"><p>Explore memorabilia on Credabilia</p><nav aria-label="Explore the marketplace"><a href="/">Browse the marketplace</a><a href="/category/sports">Sports</a><a href="/category/entertainment">Entertainment</a><a href="/category/history">History</a><a href="/sell">Sell your memorabilia</a></nav></footer>';
const sourceLabel = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Source'; } };
const safeHttps = url => { try { const u = new URL(url); return u.protocol === 'https:' ? u.href : null; } catch { return null; } };

// Videos from the King Credion YouTube channel (public.youtube_videos, filled hourly by the youtube-sync function). A video shows as its thumbnail and a Play
// button: nothing from YouTube plays, and no YouTube player or cookie loads, until the reader taps it (then a youtube-nocookie.com player replaces the thumbnail).
// Without JavaScript the same tap simply opens the video on YouTube.
export const CHANNEL_URL = 'https://www.youtube.com/@Credabilia';
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const usableVideos = videos => (Array.isArray(videos) ? videos : []).filter(v => VIDEO_ID.test(v?.video_id || '') && v.title);
const thumbUrl = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
const watchUrl = v => v.is_short ? `https://www.youtube.com/shorts/${v.video_id}` : `https://www.youtube.com/watch?v=${v.video_id}`;
const isoDay = value => { const t = Date.parse(value); return Number.isNaN(t) ? '' : new Date(t).toISOString().slice(0, 10); };
const VIDEO_STYLE = `.yt-row{display:flex;flex-wrap:wrap;gap:1.2rem;align-items:flex-start;margin:1.4rem 0 2rem}.yt-row figure{margin:0;flex:1 1 20rem;max-width:100%}.yt-row figure.short{flex:0 1 15rem}figcaption{font-size:.9rem;color:#53665c;margin-top:.45rem;line-height:1.4}.yt{position:relative;display:block;width:100%;aspect-ratio:16/9;background:#0b2923;border-radius:12px;overflow:hidden;color:#faf5de;text-decoration:none}.short .yt{aspect-ratio:9/16}.yt img{width:100%;height:100%;object-fit:cover;display:block}.yt span{position:absolute;left:.8rem;bottom:.8rem;background:rgba(11,41,35,.92);border:2px solid #cda85d;border-radius:999px;padding:.3rem .95rem;font-weight:700;font-size:.95rem}.yt iframe{position:absolute;inset:0;width:100%;height:100%;border:0}.yt:focus-visible{outline:3px solid #cda85d;outline-offset:3px}`;
const PLAY_SCRIPT = `<script>document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a.yt[data-video]');if(!a||e.metaKey||e.ctrlKey||e.shiftKey)return;e.preventDefault();var f=document.createElement('iframe');f.src='https://www.youtube-nocookie.com/embed/'+a.getAttribute('data-video')+'?autoplay=1&rel=0';f.title=a.getAttribute('aria-label')||'Video';f.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';f.referrerPolicy='strict-origin-when-cross-origin';var d=document.createElement('div');d.className='yt';d.appendChild(f);a.replaceWith(d);});</script>`;
function videoFigure(v, caption) {
  const label = escapeHtml(`Play video: ${v.title}`);
  return `<figure${v.is_short ? ' class="short"' : ''}><a class="yt" href="${watchUrl(v)}" data-video="${v.video_id}" aria-label="${label}" rel="noopener"><img src="${thumbUrl(v.video_id)}" alt="" loading="lazy" width="480" height="360"><span aria-hidden="true">&#9654; Play</span></a><figcaption>${caption}</figcaption></figure>`;
}
// Search engines read the video from the page's structured data (schema.org VideoObject).
const videoObject = (v, fallbackDescription) => ({ '@type': 'VideoObject', name: v.title, description: (String(v.description || '').split('\n').find(line => line.trim()) || fallbackDescription || v.title).slice(0, 300),
  thumbnailUrl: [thumbUrl(v.video_id)], uploadDate: v.published_at, embedUrl: `https://www.youtube.com/embed/${v.video_id}`, url: watchUrl(v) });

export function archivePage(stories, withVideo = new Set()) {
  const cards = stories.map(({ title, published_on, description, slug }) =>
    `<article><time datetime="${escapeHtml(published_on)}">${displayDate(published_on)}</time>${withVideo.has(slug) ? ' <a class="has-video" href="/kingdom/' + escapeHtml(slug) + '">&#9654; Video</a>' : ''}<h2><a href="/kingdom/${escapeHtml(slug)}">${escapeHtml(title)}</a></h2><p>${escapeHtml(description)}</p></article>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Memorabilia Kingdom | Credabilia</title><meta name="description" content="Explore Credabilia’s stories about memorabilia, provenance and the evidence behind notable sales.">
<link rel="canonical" href="${SITE}/kingdom">
<link rel="stylesheet" href="/kingdom-navigation.css"><style>${STYLE}${ARCHIVE_VIDEO_STYLE}</style><script src="/page-analytics.js" defer></script>
</head><body><header class="kingdom-masthead"><div><nav aria-label="Marketplace navigation"><a href="/"><img class="kingdom-logo" src="/brand/credabilia-logo-crown-preview-v1-optimized.webp" alt="Credabilia home" width="600" height="300"></a><a class="kingdom-back" href="/"><span aria-hidden="true">&larr;</span> Back to marketplace</a></nav><h1><img class="kingdom-tagline" src="/brand/the-memorabilia-kingdom-gold-quill-v1.png" alt="The Memorabilia Kingdom" width="2172" height="724"></h1><p class="kingdom-watch"><a href="/kingdom/videos">&#9654; Watch the videos</a></p></div></header><main aria-label="Published stories">${cards}</main>${MARKET_FOOTER}</body></html>\n`;
}
const ARCHIVE_VIDEO_STYLE = `.has-video{margin-left:.6rem;font-size:.8rem;font-weight:700;color:#1d5a4c;text-decoration:none;border:1px solid #bd9754;border-radius:999px;padding:.05rem .6rem}.kingdom-watch{margin:0 0 .5rem}.kingdom-watch a{display:inline-block;border:2px solid #bd9754;border-radius:999px;padding:.35rem 1.1rem;text-decoration:none}`;

// /kingdom/videos: every video from the channel, newest first, full videos before Shorts, each linked to its story when it has one.
export function videosPage(videos, storyTitles = new Map()) {
  const list = usableVideos(videos);
  const card = v => {
    const story = v.story_slug && storyTitles.get(v.story_slug);
    const day = isoDay(v.published_at);
    return videoFigure(v, `<strong>${escapeHtml(v.title)}</strong><br>${day ? `<time datetime="${day}">${displayDate(day)}</time>` : ''}${story ? ` · <a href="/kingdom/${escapeHtml(v.story_slug)}">Read the story</a>` : ''}`);
  };
  const full = list.filter(v => !v.is_short), shorts = list.filter(v => v.is_short);
  const section = (heading, items) => items.length ? `<h2>${heading}</h2><div class="yt-row">${items.map(card).join('')}</div>` : '';
  const body = list.length ? section('Episodes', full) + section('Shorts', shorts) : '<p>Videos are on their way. Until then, <a href="' + CHANNEL_URL + '">visit the channel on YouTube</a>.</p>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Watch The Memorabilia Kingdom | Credabilia</title><meta name="description" content="Short videos and episodes from The Memorabilia Kingdom: record sales, famous signatures and the stories behind them, from Credabilia.">
<link rel="canonical" href="${SITE}/kingdom/videos">
<meta property="og:title" content="Watch The Memorabilia Kingdom"><meta property="og:url" content="${SITE}/kingdom/videos">
<link rel="stylesheet" href="/kingdom-navigation.css"><style>${STORY_STYLE}${VIDEO_STYLE}main{max-width:64rem}</style><script src="/page-analytics.js" defer></script></head><body><header><a class="kingdom-back" href="/kingdom"><span aria-hidden="true">&larr;</span> Back to stories</a></header><main><small><a href="/kingdom">The Memorabilia Kingdom</a></small>
<h1>Watch The Memorabilia Kingdom</h1><p>Record sales, famous signatures and the stories behind them. New videos every day on <a href="${CHANNEL_URL}" rel="noopener">our YouTube channel</a>.</p>
${body}
</main>${MARKET_FOOTER}${list.length ? PLAY_SCRIPT : ''}</body></html>\n`;
}

// A story with videos shows them under its title: full videos first, then Shorts, at most three.
// It ends with the two stories on either side of it by date (the newest and oldest meet), so every story is linked from others and not only from the archive.
export function storyPage(story, videos = [], stories = [], signers = []) {
  const more = neighbors(story, (Array.isArray(stories) ? stories : []).filter(s => s?.slug && s.title), 2);
  const clips = usableVideos(videos).sort((a, b) => (a.is_short - b.is_short) || String(a.published_at).localeCompare(String(b.published_at))).slice(0, 3);
  const watch = clips.length ? `<div class="yt-row" aria-label="Watch the video">${clips.map(v => videoFigure(v, escapeHtml(v.title))).join('')}</div>` : '';
  const sections = (Array.isArray(story.sections) ? story.sections : []).map(s => {
    const href = safeHttps(s.source);
    return (s.heading ? `<h2>${escapeHtml(s.heading)}</h2>\n` : '') +
      `<p>${escapeHtml(s.text)}${href ? ` <a href="${escapeHtml(href)}" rel="noopener">${escapeHtml(sourceLabel(href))}</a>` : ''}</p>`;
  }).join('\n');
  const url = `${SITE}/kingdom/${story.slug}`;
  const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: story.title, description: story.description, datePublished: story.published_on, url, publisher: { '@type': 'Organization', name: 'Credabilia', url: SITE },
    ...(clips.length ? { video: clips.map(v => videoObject(v, story.description)) } : {}) }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(story.title)} | Credabilia</title>
<meta name="description" content="${escapeHtml(story.description)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="article"><meta property="og:title" content="${escapeHtml(story.title)}"><meta property="og:description" content="${escapeHtml(story.description)}"><meta property="og:url" content="${url}">
<meta property="article:published_time" content="${escapeHtml(story.published_on)}">
<script type="application/ld+json">${jsonLd}</script>
<link rel="stylesheet" href="/kingdom-navigation.css"><style>${STORY_STYLE}${clips.length ? VIDEO_STYLE : ''}</style><script src="/page-analytics.js" defer></script></head><body><header><a class="kingdom-back" href="/kingdom"><span aria-hidden="true">&larr;</span> Back to stories</a></header><main><article><small><a href="/kingdom">The Memorabilia Kingdom</a> · <time datetime="${escapeHtml(story.published_on)}">${displayDate(story.published_on)}</time></small>
<h1>${escapeHtml(story.title)}</h1>
${watch}${sections}
<p class="note">Source links appear alongside each paragraph.${clips.length ? ` More videos on <a href="/kingdom/videos">The Memorabilia Kingdom videos page</a>.` : ''}</p>
${guidesFor(story.title, signers).map(g => `<p><a href="${signerPath(g.slug)}">What a ${escapeHtml(g.name)} autograph is worth, and how to check one &rarr;</a></p>`).join('')}
${more.length ? `<h2>More stories</h2><ul>${more.map(s => `<li><a href="/kingdom/${escapeHtml(s.slug)}">${escapeHtml(s.title)}</a></li>`).join('')}</ul>` : ''}
</article></main>${MARKET_FOOTER}${clips.length ? PLAY_SCRIPT : ''}</body></html>\n`;
}

const NOT_FOUND = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Story not found | Credabilia</title><meta name="robots" content="noindex"><link rel="stylesheet" href="/kingdom-navigation.css"><style>${STORY_STYLE}</style></head><body><header><a class="kingdom-back" href="/kingdom"><span aria-hidden="true">&larr;</span> Back to stories</a></header><main><h1>Story not found</h1><p><a href="/kingdom">Back to The Memorabilia Kingdom</a></p></main></body></html>`;

export function createHandler({ env, fetcher = fetch }) {
  const supabaseUrl = env('VITE_SUPABASE_URL'), key = env('VITE_SUPABASE_PUBLISHABLE_KEY');
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const guides = createGuideStore({ url: supabaseUrl, key, fetcher });
  const send = (res, status, html, cache) => { res.statusCode = status; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', cache); res.end(html); };
  return async (req, res) => {
    const raw = Array.isArray(req.query?.slug) ? req.query.slug[0] : req.query?.slug;
    try {
      if (!supabaseUrl || !key) throw Error('Supabase is not configured');
      // Videos are extra: if they cannot be read, the story or list still shows, just without them.
      const optional = async path => { try { const r = await fetcher(`${supabaseUrl}/rest/v1/${path}`, { headers }); return r.ok ? await r.json() : []; } catch { return []; } };
      if (raw === undefined || raw === '') {
        const [r, tagged] = await Promise.all([
          fetcher(`${supabaseUrl}/rest/v1/kingdom_articles?select=slug,title,description,published_on&order=published_on.desc,created_at.desc`, { headers }),
          optional('youtube_videos?select=story_slug&story_slug=not.is.null'),
        ]);
        if (!r.ok) throw Error('archive ' + r.status);
        return send(res, 200, archivePage(await r.json(), new Set((Array.isArray(tagged) ? tagged : []).map(v => v.story_slug))), 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
      }
      if (typeof raw !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw) || raw.length > 90) return send(res, 404, NOT_FOUND, 'public, max-age=60');
      // "videos" is the videos page, not a story (a story can never be reached at that one address).
      if (raw === 'videos') {
        const [r, titles] = await Promise.all([
          fetcher(`${supabaseUrl}/rest/v1/youtube_videos?select=video_id,title,description,published_at,is_short,story_slug&order=published_at.desc&limit=300`, { headers }),
          optional('kingdom_articles?select=slug,title&static_page=eq.false'),
        ]);
        if (!r.ok) throw Error('videos ' + r.status);
        return send(res, 200, videosPage(await r.json(), new Map((Array.isArray(titles) ? titles : []).map(s => [s.slug, s.title]))), 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400');
      }
      const [r, videos, stories, signers] = await Promise.all([
        fetcher(`${supabaseUrl}/rest/v1/kingdom_articles?select=slug,title,description,published_on,sections&static_page=eq.false&slug=eq.${raw}`, { headers }),
        optional(`youtube_videos?select=video_id,title,description,published_at,is_short&story_slug=eq.${raw}&order=published_at.asc&limit=6`),
        optional('kingdom_articles?select=slug,title&order=published_on.desc,created_at.desc'),
        guides.list().catch(() => []),
      ]);
      if (!r.ok) throw Error('story ' + r.status);
      const [story] = await r.json();
      if (!story) return send(res, 404, NOT_FOUND, 'public, max-age=60, s-maxage=60');
      return send(res, 200, storyPage(story, videos, stories, signers), 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400');
    } catch (error) {
      console.error('kingdom failed', error?.message);
      return send(res, 503, NOT_FOUND.replace('Story not found', 'The Kingdom is briefly unavailable'), 'no-store');
    }
  };
}

export default createHandler({ env: name => process.env[name] });
