import { keptShare, cutoutIsTooSmall } from './cutoutQuality.js';

// Operator-only. Creates a trusted dealer's account, issues (or re-issues) their personal upload link, and opens a file they sent.
// The link is shown once, here, because only its hash is stored: to get a link again, issue a new one, which cancels the old one.
export function createHandler({ createClient, env, randomToken = defaultToken, sha256 = sha256Hex, fetcher = fetch }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const authorization = request.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Sign in required.' }, 401);
      // A photo to clean arrives as a form (the picture is too big for the JSON path); everything else is a small JSON request.
      let body, image = null;
      if ((request.headers.get('Content-Type') || '').includes('multipart/form-data')) {
        const form = await request.formData();
        body = { action: String(form.get('action') || ''), upload_id: String(form.get('upload_id') || '') };
        image = form.get('image');
      } else {
        const text = await request.text();
        if (text.length > 4000) return reply({ error: 'Invalid request.' }, 400);
        try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }
      }

      const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
      const { data: identity, error: authError } = await userClient.auth.getUser();
      if (authError || !identity?.user) return reply({ error: 'Sign in required.' }, 401);
      const { data: isOperator } = await userClient.rpc('is_operator');
      if (isOperator !== true) return reply({ error: 'Only an operator can do this.' }, 403);

      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const origin = (env('SITE_URL') || 'https://credabilia.com').replace(/\/$/, '');

      async function issue(dealerId) {
        const token = randomToken();
        const { error } = await client.rpc('issue_dealer_link', { p_dealer: dealerId, p_token_hash: await sha256(token), p_days: 365 });
        if (error) throw new Error(error.message);
        return `${origin}/dealer/upload/${token}`;
      }

      if (body.action === 'create') {
        const businessName = String(body.business_name || '').trim();
        const email = String(body.email || '').trim().toLowerCase();
        if (businessName.length < 2 || businessName.length > 120) return reply({ error: 'Enter the business name.' }, 400);
        if (!EMAIL.test(email) || email.length > 254) return reply({ error: 'Enter a valid email address.' }, 400);
        let { data: userId } = await client.rpc('find_user_id_by_email', { p_email: email });
        let existing = !!userId;
        if (!userId) {
          const { data, error } = await client.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: businessName } });
          if (error || !data?.user) return reply({ error: 'Could not create the account. ' + (error?.message || '') }, 400);
          userId = data.user.id;
        }
        const { error: dealerError } = await client.rpc('create_dealer', { p_user: userId, p_business_name: businessName, p_email: email, p_phone: body.phone ? String(body.phone).slice(0, 40) : null, p_fee_bps: 1500 });
        if (dealerError) return reply({ error: dealerError.message }, 400);
        return reply({ dealer_id: userId, existing_account: existing, upload_url: await issue(userId) });
      }

      if (body.action === 'link') {
        const dealerId = String(body.dealer_id || '');
        if (!/^[0-9a-f-]{36}$/i.test(dealerId)) return reply({ error: 'Invalid request.' }, 400);
        return reply({ upload_url: await issue(dealerId) });
      }

      if (body.action === 'payout_link') {
        const dealerId = String(body.dealer_id || '');
        if (!/^[0-9a-f-]{36}$/i.test(dealerId)) return reply({ error: 'Invalid request.' }, 400);
        const token = randomToken();
        const { error } = await client.rpc('issue_dealer_payout_link', { p_dealer: dealerId, p_token_hash: await sha256(token), p_hours: 10 });
        if (error) return reply({ error: error.message }, 400);
        return reply({ payout_url: `${origin}/dealer/payouts/${token}`, expires_hours: 10 });
      }

      if (body.action === 'price_link') {
        const dealerId = String(body.dealer_id || '');
        if (!/^[0-9a-f-]{36}$/i.test(dealerId)) return reply({ error: 'Invalid request.' }, 400);
        const token = randomToken();
        const { data, error } = await client.rpc('issue_dealer_price_link', { p_dealer: dealerId, p_token_hash: await sha256(token), p_days: 7 });
        if (error) return reply({ error: error.message }, 400);
        return reply({ price_url: `${origin}/dealer/prices/${token}`, expires_days: 7, waiting: data?.waiting ?? null });
      }

      // Removes the background from one of a dealer's photos (Photoroom, same service the app uses for sellers) and keeps the cutout in the dealer's own folder of
      // listing-media, ready to be a listing's main photo. The caller sends the picture already resized to a JPEG, as the app does before upload.
      if (body.action === 'cutout') {
        if (!env('PHOTOROOM_API_KEY')) return reply({ error: 'Background removal is not connected yet.' }, 503);
        if (!/^[0-9a-f-]{36}$/i.test(body.upload_id) || !image || typeof image === 'string') return reply({ error: 'Invalid request.' }, 400);
        const bytes = new Uint8Array(await image.arrayBuffer());
        if (bytes.length < 1000 || bytes.length > 5242880 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) return reply({ error: 'Send a JPEG photo under 5 MB.' }, 400);
        const { data: upload } = await client.from('dealer_uploads').select('id,dealer_id,mime_type').eq('id', body.upload_id).maybeSingle();
        if (!upload || !upload.mime_type.startsWith('image/')) return reply({ error: 'That is not a dealer photo.' }, 404);
        const form = new FormData();
        form.append('image_file', new Blob([bytes], { type: 'image/jpeg' }), 'photo.jpg');
        form.append('format', 'png');
        const response = await fetcher('https://sdk.photoroom.com/v1/segment', { method: 'POST', headers: { 'x-api-key': env('PHOTOROOM_API_KEY') }, body: form, signal: AbortSignal.timeout(30000) });
        if (!response.ok) return reply({ error: 'The background could not be removed. Try a different photo.' }, 502);
        const result = new Uint8Array(await response.arrayBuffer());
        if (cutoutIsTooSmall(await keptShare(result))) return reply({ error: 'Removing the background would have cut out most of the picture, so the original was kept.' }, 422);
        const path = `${upload.dealer_id}/${crypto.randomUUID()}.png`;
        const { error: putError } = await client.storage.from('listing-media').upload(path, result, { contentType: 'image/png', upsert: false });
        if (putError) return reply({ error: 'Could not save the cleaned photo.' }, 503);
        const { error: recordError } = await client.rpc('record_dealer_cleanup', { p_upload: upload.id, p_path: path });
        if (recordError) return reply({ error: 'Could not save the cleaned photo.' }, 503);
        const { data: signed } = await client.storage.from('listing-media').createSignedUrl(path, 600);
        return reply({ path, url: signed?.signedUrl || null });
      }

      if (body.action === 'cleaned_file') {
        if (!/^[0-9a-f-]{36}$/i.test(body.upload_id || '')) return reply({ error: 'Invalid request.' }, 400);
        const { data: upload } = await client.from('dealer_uploads').select('cleaned_path').eq('id', body.upload_id).maybeSingle();
        if (!upload?.cleaned_path) return reply({ error: 'No cleaned photo yet.' }, 404);
        const { data, error } = await client.storage.from('listing-media').createSignedUrl(upload.cleaned_path, 600);
        if (error || !data) return reply({ error: 'Could not open the file.' }, 503);
        return reply({ url: data.signedUrl });
      }

      if (body.action === 'file') {
        const path = String(body.path || '');
        const { data: known } = await client.from('dealer_uploads').select('id').eq('storage_path', path).maybeSingle();
        if (!known) return reply({ error: 'File not found.' }, 404);
        const { data, error } = await client.storage.from('dealer-uploads').createSignedUrl(path, 600);
        if (error || !data) return reply({ error: 'Could not open the file.' }, 503);
        return reply({ url: data.signedUrl });
      }
      return reply({ error: 'Unknown request.' }, 400);
    } catch (err) {
      return reply({ error: String(err?.message || 'Something went wrong.').slice(0, 200) }, 503);
    }
  };
}

export function defaultToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
