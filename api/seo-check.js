// The SEO autopilot asks here what it may change on a guide before it stores anything: POST {page, title, description, query, hint}. The answer says which
// parts pass the rules in src/seoOverrides.js and why the rest was turned down. It reads nothing private and changes nothing: the same rules run again
// whenever the guide is shown.
import { checkProposal } from '../src/seoOverrides.js';

const text = (v, max) => typeof v === 'string' && v.length <= max ? v : '';

export default function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end(JSON.stringify({ error: 'Use POST.' })); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object' || Array.isArray(body)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'Send JSON.' })); }
  res.statusCode = 200;
  res.end(JSON.stringify(checkProposal({ page: text(body.page, 200), title: text(body.title, 200), description: text(body.description, 400), query: text(body.query, 200), hint: text(body.hint, 700) })));
}
