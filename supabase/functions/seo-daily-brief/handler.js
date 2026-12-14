import { analyzeSeo } from './analysis.js';
import { enrichPages } from './pages.js';

const knownIssues = new Set(['SEO_NO_KEY', 'SEO_NO_INPUT', 'SEO_TIMEOUT', 'SEO_UNAVAILABLE', 'SEO_INVALID_OUTPUT']);
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

// This endpoint has exactly one caller, the daily database job. Neither the admin
// dashboard nor a public request can supply URLs, change the model or trigger spend.
export function createHandler({ createClient, env, fetchFn = fetch }) {
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    const key = env('SUPABASE_ANON_KEY');
    const authorization = request.headers.get('authorization');
    if (!key || !/^Bearer \S+$/i.test(authorization || '')) return reply({ error: 'Not authorized.' }, 401);
    // The gateway checks the JWT. Postgres checks the actual caller's grants on both RPCs.
    // Never give an incoming request the function runtime's elevated credentials.
    const db = createClient(env('SUPABASE_URL'), key, {
      global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false }
    });
    let snapshot;
    try {
      const { data, error } = await db.rpc('seo_claim_brief');
      if (error?.code === '42501') return reply({ error: 'Not authorized.' }, 403);
      if (error) throw error;
      snapshot = data;
    } catch {
      return reply({ error: 'Could not start SEO review.' }, 503);
    }
    if (!snapshot?.newest_day) return reply({ skipped: true });
    let document = null, issue = null;
    try {
      if (!env('OPENAI_API_KEY')?.trim()) throw { code: 'SEO_NO_KEY' };
      const pages = await enrichPages(snapshot.pages, fetchFn);
      if (!pages.length) throw { code: 'SEO_NO_INPUT' };
      const draft = await analyzeSeo({ snapshot: { ...snapshot, pages }, env, fetchFn });
      // Save the source figures separately. A generated sentence is never a source for Google metrics.
      const evidence = pages.map(({page, title, description, impressions, clicks, avg_position, queries}) =>
        ({page, title, description, impressions, clicks, avg_position, queries}));
      document = { ...draft, evidence, top_queries: snapshot.top_queries };
    } catch (error) {
      issue = knownIssues.has(error?.code) ? error.code : 'SEO_UNAVAILABLE';
    }
    try {
      const { data, error } = await db.rpc('seo_finish_brief', { p_day: snapshot.newest_day, p_document: document, p_issue: issue });
      if (error || !data) throw new Error();
    } catch {
      return reply({ error: 'Could not save SEO review.' }, 503);
    }
    return issue ? reply({ error: issue }, 502) : reply({ ready: true, data_day: snapshot.newest_day });
  };
}
