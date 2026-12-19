// The SEO autopilot asks here what it may change on a guide before it stores anything: POST {page, title, description, query, hint}. The answer says which
// parts pass the rules in src/seoOverrides.js and why the rest was turned down. It reads nothing private and changes nothing: the same rules run again
// whenever the guide is shown.
import { checkProposal, slugOfPage } from '../src/seoOverrides.js';
import { createGuideStore } from '../src/signerGuides.js';

const text = (v, max) => typeof v === 'string' && v.length <= max ? v : '';

export const createHandler = ({ env, fetcher = fetch }) => {
 const guides = createGuideStore({ url: env('VITE_SUPABASE_URL'), key: env('VITE_SUPABASE_PUBLISHABLE_KEY'), fetcher });
 return async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end(JSON.stringify({ error: 'Use POST.' })); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  if (!body || typeof body !== 'object' || Array.isArray(body)) { res.statusCode = 400; return res.end(JSON.stringify({ error: 'Send JSON.' })); }
  const page = text(body.page, 200), slug = slugOfPage(page);
  let signer;
  try { signer = slug ? await guides.guide(slug) : null; } catch (error) { console.error('seo-check', error?.message); res.statusCode = 503; return res.end(JSON.stringify({ error: 'The guides cannot be read right now.' })); }
  res.statusCode = 200;
  res.end(JSON.stringify(checkProposal({ page, title: text(body.title, 200), description: text(body.description, 400), query: text(body.query, 200), hint: text(body.hint, 700) }, signer)));
 };
};

export default createHandler({ env: name => process.env[name] });
