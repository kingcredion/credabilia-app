// The support bot's facts, built from the site's own code (src/botFacts.js) on every deploy. The bot (supabase/functions/support-chat) reads this
// at most every 5 minutes, so it always describes the site as it is. Public facts only: the same things the bot tells any member.
import { BOT_FACTS } from '../src/botFacts.js';

export default function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; res.setHeader('Allow', 'GET, HEAD'); return res.end(); }
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.statusCode = 200;
  res.end(req.method === 'HEAD' ? undefined : JSON.stringify(BOT_FACTS));
}
