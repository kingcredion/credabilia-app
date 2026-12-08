// Listing videos through Mux. Two kinds of request come here:
//  - from the app (signed in): {action:'create'|'status'|'remove', listing_id}. "create" returns a one-time Mux upload link; the phone sends the video
//    straight to Mux, never through us. "status" asks Mux how processing is going (so the seller sees it finish even without the webhook).
//  - from Mux (no sign-in, signed with MUX_WEBHOOK_SECRET): "the video is ready / failed". Verified before anything is read.
// The database decides who may do what (listing_video_* functions); this only talks to Mux. Videos over 30 seconds are deleted and marked rejected.
export const MAX_SECONDS = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MUX = 'https://api.mux.com/video/v1';

export async function verifyMuxSignature(header, body, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(String(header).split(',').map(part => part.trim().split('=')));
  const t = Number(parts.t);
  if (!parts.v1 || !Number.isFinite(t) || Math.abs(nowSeconds - t) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.t}.${body}`)));
  const expected = [...mac].map(b => b.toString(16).padStart(2, '0')).join('');
  if (expected.length !== parts.v1.length) return false;
  let diff = 0; for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  return diff === 0;
}

// What a Mux video's state means for us.
export function judgeAsset(asset) {
  if (!asset) return { status: 'processing' };
  if (asset.status === 'errored') return { status: 'errored', error: asset.errors?.messages?.[0] || 'Mux could not process this video.' };
  if (asset.status !== 'ready') return { status: 'processing' };
  const duration = Number(asset.duration) || 0;
  if (duration > MAX_SECONDS + 1) return { status: 'rejected', error: `Videos can be up to ${MAX_SECONDS} seconds. This one is ${Math.round(duration)}.`, duration };
  const playback = (asset.playback_ids || []).find(p => p.policy === 'public');
  if (!playback) return { status: 'errored', error: 'This video has no public playback.' };
  return { status: 'ready', playback_id: playback.id, duration };
}

export function createHandler({ createClient, env, fetcher = fetch }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
  const mux = (path, init = {}) => fetcher(MUX + path, { ...init, signal: AbortSignal.timeout(15000), headers: { Authorization: 'Basic ' + btoa(env('MUX_TOKEN_ID') + ':' + env('MUX_TOKEN_SECRET')), 'Content-Type': 'application/json', ...(init.headers || {}) } });
  const muxJson = async (path, init) => { const res = await mux(path, init); if (!res.ok) throw new Error('mux ' + res.status); return (await res.json()).data; };
  const deleteAsset = async assetId => {
    const res = await mux('/assets/' + encodeURIComponent(assetId), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) console.error('Mux would not delete a video: HTTP ' + res.status);
    return res.ok || res.status === 404;
  };

  async function emptyTrash(admin, limit = 5) {
    const { data: ids } = await admin.rpc('claim_mux_trash', { p_limit: limit });
    for (const id of ids || []) { let ok = false; try { ok = await deleteAsset(id); } catch { /* try again next time */ } if (!ok) await admin.rpc('requeue_mux_trash', { p_asset_id: id }); }
  }
  // Record what Mux says; a video no listing owns any more (or one that is too long) is deleted from Mux straight away.
  async function record(admin, { uploadId, assetId, asset }) {
    const verdict = judgeAsset(asset);
    const { data: owned } = await admin.rpc('listing_video_update', { p_upload_id: uploadId || null, p_asset_id: assetId || null, p_status: verdict.status,
      p_playback_id: verdict.playback_id || null, p_duration: verdict.duration ?? null, p_error: verdict.error || null });
    if (assetId && (owned === false || verdict.status === 'rejected')) { try { if (!(await deleteAsset(assetId))) await admin.rpc('requeue_mux_trash', { p_asset_id: assetId }); } catch { await admin.rpc('requeue_mux_trash', { p_asset_id: assetId }); } }
    return verdict;
  }

  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      if (!env('MUX_TOKEN_ID') || !env('MUX_TOKEN_SECRET')) return reply({ error: 'Videos are not connected yet.' }, 503);
      const raw = await request.text();
      if (raw.length > 100000) return reply({ error: 'Invalid request.' }, 400);
      const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

      // From Mux.
      const signature = request.headers.get('mux-signature');
      if (signature) {
        if (!(await verifyMuxSignature(signature, raw, env('MUX_WEBHOOK_SECRET')))) return reply({ error: 'Bad signature.' }, 401);
        let event; try { event = JSON.parse(raw); } catch { return reply({ error: 'Invalid request.' }, 400); }
        const data = event?.data || {};
        if (event?.type === 'video.upload.asset_created') await admin.rpc('listing_video_update', { p_upload_id: data.id, p_asset_id: data.asset_id, p_status: 'processing', p_playback_id: null, p_duration: null, p_error: null });
        else if (event?.type === 'video.asset.ready' || event?.type === 'video.asset.errored') await record(admin, { uploadId: data.upload_id, assetId: data.id, asset: data });
        // Mux calls in often, so it is a good moment to retry deleting videos that could not be deleted before.
        try { await emptyTrash(admin, 3); } catch { /* next time */ }
        return reply({ ok: true });
      }

      // From the app.
      const authorization = request.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Sign in required.' }, 401);
      let body; try { body = JSON.parse(raw || '{}'); } catch { return reply({ error: 'Invalid request.' }, 400); }
      const { action, listing_id: listingId } = body || {};
      if (!['create', 'status', 'remove'].includes(action) || typeof listingId !== 'string' || !UUID.test(listingId)) return reply({ error: 'Invalid request.' }, 400);
      const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
      const { data: identity, error: authError } = await userClient.auth.getUser();
      if (authError || !identity?.user) return reply({ error: 'Sign in required.' }, 401);
      const actor = identity.user.id;

      if (action === 'create') {
        const { data: problem } = await admin.rpc('listing_video_problem', { p_actor: actor, p_listing: listingId });
        if (problem) return reply({ error: problem }, 403);
        try { await emptyTrash(admin); } catch { /* cleanup is best-effort */ }
        const upload = await muxJson('/uploads', { method: 'POST', body: JSON.stringify({ cors_origin: '*', timeout: 3600,
          new_asset_settings: { playback_policies: ['public'], video_quality: 'basic', max_resolution_tier: '1080p', passthrough: listingId } }) });
        const { error } = await admin.rpc('listing_video_start', { p_actor: actor, p_listing: listingId, p_upload_id: upload.id });
        if (error) { try { await mux('/uploads/' + encodeURIComponent(upload.id) + '/cancel', { method: 'PUT' }); } catch { /* it times out on its own */ } return reply({ error: error.message || 'Could not start the upload.' }, 403); }
        return reply({ url: upload.url, max_seconds: MAX_SECONDS });
      }

      if (action === 'remove') {
        const { data: removed } = await admin.rpc('listing_video_remove', { p_actor: actor, p_listing: listingId });
        if (!removed) return reply({ error: 'Video not found.' }, 404);
        try { await emptyTrash(admin); } catch { /* the trash keeps it for next time */ }
        return reply({ removed: true });
      }

      // status
      const { data: video } = await admin.rpc('listing_video_for', { p_actor: actor, p_listing: listingId });
      if (!video) return reply({ video: null });
      if (video.status === 'uploading' || video.status === 'processing') {
        let assetId = video.asset_id;
        if (!assetId) {
          const upload = await muxJson('/uploads/' + encodeURIComponent(video.upload_id));
          if (['errored', 'cancelled', 'timed_out'].includes(upload.status)) {
            await admin.rpc('listing_video_update', { p_upload_id: video.upload_id, p_asset_id: null, p_status: 'errored', p_playback_id: null, p_duration: null, p_error: 'The upload did not finish. Try again.' });
            return reply({ video: { ...video, status: 'errored', error: 'The upload did not finish. Try again.' } });
          }
          assetId = upload.asset_id;
        }
        if (assetId) {
          const verdict = await record(admin, { uploadId: video.upload_id, assetId, asset: await muxJson('/assets/' + encodeURIComponent(assetId)) });
          return reply({ video: { ...video, asset_id: assetId, status: verdict.status, playback_id: verdict.playback_id || null, duration_seconds: verdict.duration ?? null, error: verdict.error || null } });
        }
      }
      return reply({ video });
    } catch (err) { console.error('listing-video failed: ' + (err?.message || err)); return reply({ error: 'Videos are temporarily unavailable. Try again later.' }, 503); }
  };
}
