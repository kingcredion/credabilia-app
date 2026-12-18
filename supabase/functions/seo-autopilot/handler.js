import { judge, styleOf } from './judge.js';

// The SEO autopilot's daily run. It holds no rules about wording: the site decides what may change (src/seoOverrides.js, asked at
// /api/seo-check and applied again whenever a guide is shown) and the database enforces the limits (three guides a day, one change per
// guide at a time, the switch). This function only carries the day's suggestions from one to the other and reads the results.
// Suggestions come from the morning review and, for opening questions only, from searches that are rising on a guide (work.trends).
const SITE = 'https://credabilia.com';
// Not a secret: IndexNow requires the key to be published at this address on the site.
const INDEXNOW_KEY = '6ed58606ac6c7f4f63c6be16455214fb';
const GUIDE = /^\/autograph\/[a-z0-9]+(?:-[a-z0-9]+)*$/;
const reply = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const list = value => Array.isArray(value) ? value : [];
const text = (value, max) => typeof value === 'string' && value.length <= max ? value : '';

// Ask the site which parts of one suggestion its rules accept.
async function ask(action, fetchFn) {
  let response;
  try {
    response = await fetchFn(SITE + '/api/seo-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(8000),
      body: JSON.stringify({ page: action.page, title: text(action.title, 200), description: text(action.description, 400), query: text(action.query, 200), hint: text(action.content, 700) }) });
  } catch { return null; }
  if (!response?.ok) return null;
  const answer = await response.json().catch(() => null);
  if (!answer || answer.page !== action.page || typeof answer.accepted !== 'object' || !answer.accepted) return null;
  return answer;
}

export function createHandler({ createClient, env, fetchFn = fetch }) {
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    const key = env('SUPABASE_ANON_KEY'), authorization = request.headers.get('authorization');
    if (!key || !/^Bearer \S+$/i.test(authorization || '')) return reply({ error: 'Not authorized.' }, 401);
    // The caller's own grants decide: only the daily database job may run these two functions.
    const db = createClient(env('SUPABASE_URL'), key, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
    let work;
    try {
      const { data, error } = await db.rpc('seo_autopilot_claim');
      if (error?.code === '42501') return reply({ error: 'Not authorized.' }, 403);
      if (error) throw error;
      work = data;
    } catch { return reply({ error: 'Could not start.' }, 503); }
    if (!work?.enabled) return reply({ off: true });

    const verdicts = list(work.due).filter(d => Number.isInteger(d?.id)).map(d => ({ id: d.id, ...judge(d) })).filter(v => v.status !== 'wait');
    const changes = [], held = list(work.skipped).map(s => ({ page: text(s?.page, 200), reason: text(s?.reason, 300) })).filter(s => s.page);
    const reviewed = list(work.actions).slice(0, 3).map(action => ({ ...action, reviewed: true }));
    // A rising search can only choose which kind of item a guide opens with. Ones the rules turn down are noted so they are not asked again tomorrow.
    const rising = list(work.trends).slice(0, 8).map(t => ({ page: t?.page, query: text(t?.query, 120) })).filter(t => t.query);
    const passed = [];
    let asked = 0, answered = 0;
    for (const action of [...reviewed, ...rising]) {
      if (changes.length >= 3) break;
      if (!GUIDE.test(action?.page || '') || changes.some(c => c.page === action.page)) continue;
      const answer = await ask(action, fetchFn);
      asked++; if (answer) answered++;
      if (!action.reviewed) {
        const focus = answer?.known ? text(answer.accepted.focus, 12) : '';
        if (focus) changes.push({ page: action.page, title: '', description: '', focus, style: 'plain', note: 'rising search: ' + action.query });
        else if (answer) passed.push({ page: action.page, query: action.query });
        continue;
      }
      if (!answer) { held.push({ page: action.page, reason: 'the site could not check the wording today' }); continue; }
      const accepted = { title: text(answer.accepted.title, 65), description: text(answer.accepted.description, 165), focus: text(answer.accepted.focus, 12) };
      const turnedDown = Object.entries(answer.rejected || {}).map(([part, why]) => `${part} (${why})`).join(', ').slice(0, 200);
      if (!answer.known || !(accepted.title || accepted.description || accepted.focus)) {
        held.push({ page: action.page, reason: turnedDown ? 'the rules turned it down: ' + turnedDown : 'nothing in it could be used' });
        continue;
      }
      changes.push({ page: action.page, ...accepted, style: styleOf(accepted), note: turnedDown ? 'left out: ' + turnedDown : '' });
    }
    // If the site answered nothing at all, only the verdicts are saved and the day stays open: the afternoon run tries again.
    const unreachable = asked > 0 && !answered;
    if (unreachable) held.length = 0;
    if (!verdicts.length && !changes.length && !held.length && !passed.length) return reply({ idle: true });

    let pages;
    try {
      const { data, error } = await db.rpc('seo_autopilot_finish', { p_run: { data_day: unreachable ? null : work.data_day, verdicts, changes, held, passed } });
      if (error) throw error;
      pages = list(data?.pages).filter(p => GUIDE.test(p));
    } catch { return reply({ error: 'Could not save.' }, 503); }
    // Tell Bing and the other IndexNow search engines. Google finds the change on its next visit.
    if (pages.length) {
      await fetchFn('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' }, signal: AbortSignal.timeout(8000),
        body: JSON.stringify({ host: 'credabilia.com', key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: pages.map(p => SITE + p) }) }).catch(() => {});
    }
    return reply({ changed: pages.length, judged: verdicts.length, held: held.length });
  };
}
