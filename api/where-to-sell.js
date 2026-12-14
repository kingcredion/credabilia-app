// /sell/where-to-sell-sports-memorabilia (vercel.json rewrite): the comparison page in src/whereToSell.js, served as plain HTML to people and crawlers alike.
import { whereToSellPage } from '../src/whereToSell.js';
import { sendHtml } from '../src/guideShell.js';

export default function handler(req, res) {
  return sendHtml(res, 200, whereToSellPage(), 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
}
