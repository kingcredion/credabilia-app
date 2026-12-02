// The server's own content check for public profiles. The database calls it (through pg_net) after a member adds or changes a bio or photo; the answer is
// recorded by the database, which removes anything flagged. The app never gets to say what the answer was.
// No sign-in or secret: it only acts on a request the database has already queued, once, so calling it cannot change an answer or run up extra calls.
// It uses OpenAI's moderation service (free): the text and the photo are judged separately, so one flagged item does not remove the other.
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
      let id; try { id = JSON.parse(raw)?.user_id; } catch { return reply({ error: 'Invalid request.' }, 400); }
      if (typeof id !== 'string' || !UUID.test(id)) return reply({ error: 'Invalid request.' }, 400);
      if (!env('OPENAI_API_KEY')) return reply({ error: 'The profile check is not connected.' }, 503);

      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: job, error: claimError } = await client.rpc('claim_profile_check', { p_user: id });
      if (claimError) return reply({ error: 'Could not start the check.' }, 500);
      if (!job) return reply({ skipped: true });

      let bioOk = true, photoOk = true;
      const words = [job.bio, job.display_name].filter(value => typeof value === 'string' && value.trim()).join('\n');
      if (job.bio && words) bioOk = await moderate(words.slice(0, 2000));
      if (job.avatar_path) {
        const { data: blob } = await client.storage.from('avatars').download(job.avatar_path);
        // A photo that cannot be read as a picture is not shown as passed: it is treated as not acceptable.
        if (!blob || blob.size > 1048576 || !PHOTO_TYPES.includes(blob.type)) photoOk = false;
        else {
          const bytes = new Uint8Array(await blob.arrayBuffer());
          let binary = ''; for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
          photoOk = await moderate([{ type: 'image_url', image_url: { url: `data:${blob.type};base64,${btoa(binary)}` } }]);
        }
      }
      const { data: outcome, error } = await client.rpc('finish_profile_check', { p_user: id, p_requested_at: job.requested_at, p_bio_ok: bioOk, p_photo_ok: photoOk });
      if (error) return reply({ error: 'Could not save the result.' }, 500);
      if (outcome?.removed_photo_path) await client.storage.from('avatars').remove([outcome.removed_photo_path]).catch(() => {});
      return reply({ bio_ok: bioOk, photo_ok: photoOk, removed: outcome?.removed || [], stale: !!outcome?.stale });
    } catch { return reply({ error: 'The profile check is temporarily unavailable.' }, 503); }
  };
}
