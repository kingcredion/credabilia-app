// The server's own content check for a collection item a member keeps on their profile shelf (photo, name and note). The database calls it (through pg_net)
// after an item is added or its name or note is changed; the answer is recorded by the database, which hides and removes anything flagged. The app never gets
// to say what the answer was.
// No sign-in or secret: it only acts on a request the database has already queued, once, so calling it cannot change an answer or run up extra calls.
// It uses OpenAI's moderation service (free): the words and the photo are judged together, and an item is shown only if both pass.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MODEL = 'omni-moderation-latest';

export function createHandler({ createClient, env, fetcher = fetch }) {
  const reply = (body, status = 200) => Response.json(body, { status });
  async function moderate(input) {
    const response = await fetcher('https://api.openai.com/v1/moderations', {
      method: 'POST', headers: { Authorization: 'Bearer ' + env('OPENAI_API_KEY'), 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30000),
      body: JSON.stringify({ model: MODEL, input }),
    });
    if (!response.ok) throw new Error('moderation unavailable');
    const result = (await response.json())?.results?.[0];
    if (typeof result?.flagged !== 'boolean') throw new Error('moderation unreadable'); // an answer that is not a clear yes or no changes nothing
    return !result.flagged;
  }
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const raw = await request.text(); if (raw.length > 200) return reply({ error: 'Invalid request.' }, 400);
      let id; try { id = JSON.parse(raw)?.item_id; } catch { return reply({ error: 'Invalid request.' }, 400); }
      if (typeof id !== 'string' || !UUID.test(id)) return reply({ error: 'Invalid request.' }, 400);
      if (!env('OPENAI_API_KEY')) return reply({ error: 'The collection check is not connected.' }, 503);

      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: job, error: claimError } = await client.rpc('claim_collection_check', { p_item: id });
      if (claimError) return reply({ error: 'Could not start the check.' }, 500);
      if (!job) return reply({ skipped: true });

      let ok = await moderate([job.title, job.note].filter(value => typeof value === 'string' && value.trim()).join('\n').slice(0, 2000));
      if (ok) {
        const { data: blob } = await client.storage.from('collection-photos').download(job.photo_path);
        // A photo that cannot be read as a picture is not shown as passed: it is treated as not acceptable.
        if (!blob || blob.size > 1572864 || !PHOTO_TYPES.includes(blob.type)) ok = false;
        else {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          ok = await moderate([{ type: 'image_url', image_url: { url: `data:${blob.type};base64,${btoa(binary)}` } }]);
        }
      }
      const { data: outcome, error } = await client.rpc('finish_collection_check', { p_item: id, p_requested_at: job.requested_at, p_ok: ok });
      if (error) return reply({ error: 'Could not save the result.' }, 500);
      if (outcome?.removed_photo_path) await client.storage.from('collection-photos').remove([outcome.removed_photo_path]).catch(() => {});
      return reply({ ok, stale: !!outcome?.stale });
    } catch { return reply({ error: 'The collection check is temporarily unavailable.' }, 503); }
  };
}
