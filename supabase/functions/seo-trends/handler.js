import { scout } from './scout.js';

// One caller, the daily database job, and one run a day (the database refuses a second). It spends one request on Astra's news search and
// hands the names to the database, which decides what, if anything, each one changes.
const ISSUES = new Set(['TRENDS_NO_KEY', 'TRENDS_TIMEOUT', 'TRENDS_UNAVAILABLE', 'TRENDS_DENIED', 'TRENDS_REJECTED', 'TRENDS_INVALID_OUTPUT']);
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export function createHandler({ createClient, env, fetchFn = fetch }) {
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    const key = env('SUPABASE_ANON_KEY'), authorization = request.headers.get('authorization');
    if (!key || !/^Bearer \S+$/i.test(authorization || '')) return reply({ error: 'Not authorized.' }, 401);
    // The caller's own grants decide: only the daily database job may run these two functions.
    const db = createClient(env('SUPABASE_URL'), key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    let work;
    try {
      const { data, error } = await db.rpc('seo_trends_claim');
      if (error?.code === '42501') return reply({ error: 'Not authorized.' }, 403);
      if (error) throw error;
      work = data;
    } catch { return reply({ error: 'Could not start.' }, 503); }
    if (!work?.enabled) return reply({ off: true });
    if (work.done || !work.day) return reply({ done: true });

    let trends = [], issue = null;
    try { trends = await scout({ known: work.known, day: work.day, env, fetchFn }); }
    catch (error) { issue = ISSUES.has(error?.code) ? error.code : 'TRENDS_UNAVAILABLE'; }
    try {
      const { data, error } = await db.rpc('seo_trends_finish', { p_run: { trends, issue } });
      if (error) throw error;
      return issue ? reply({ error: issue }, 502) : reply({ found: Number(data?.saved) || 0 });
    } catch { return reply({ error: 'Could not save.' }, 503); }
  };
}
