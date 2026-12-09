// Operator-only. Creates a trusted dealer's account, issues (or re-issues) their personal upload link, and opens a file they sent.
// The link is shown once, here, because only its hash is stored: to get a link again, issue a new one, which cancels the old one.
export function createHandler({ createClient, env, randomToken = defaultToken, sha256 = sha256Hex }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const authorization = request.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Sign in required.' }, 401);
      const text = await request.text();
      if (text.length > 4000) return reply({ error: 'Invalid request.' }, 400);
      let body; try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }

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
