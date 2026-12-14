const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Operator-only. Texts a dealer their label page, through the same sender that texts our own alerts (send-sms). The number is read here from the
// account, never taken from the browser, and the reply says whether the text was really accepted so the operator is not left guessing.
export function createHandler({ createClient, env, fetcher = fetch }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const authorization = request.headers.get('Authorization');
      if (!authorization?.startsWith('Bearer ')) return reply({ error: 'Sign in required.' }, 401);
      const raw = await request.text();
      if (raw.length > 2000) return reply({ error: 'Invalid request.' }, 400);
      let body;
      try { body = JSON.parse(raw); } catch { return reply({ error: 'Invalid request.' }, 400); }

      const userClient = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
      const { data: identity, error: authError } = await userClient.auth.getUser();
      if (authError || !identity?.user) return reply({ error: 'Sign in required.' }, 401);
      const { data: isOperator } = await userClient.rpc('is_operator');
      if (isOperator !== true) return reply({ error: 'Only an operator can do this.' }, 403);

      const purchaseId = String(body.purchase_id || '');
      if (body.action !== 'text_label' || !UUID_RE.test(purchaseId)) return reply({ error: 'Invalid request.' }, 400);
      if (!env('SMS_TRIGGER_SECRET')) return reply({ error: 'Text messages are not connected yet.' }, 503);

      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: sale } = await client.from('purchases').select('id,seller_id,listings!purchases_listing_id_fkey(title)').eq('id', purchaseId).maybeSingle();
      if (!sale) return reply({ error: 'Sale not found.' }, 404);
      const { data: dealer } = await client.from('dealer_profiles').select('contact_phone').eq('user_id', sale.seller_id).maybeSingle();
      let phone = String(dealer?.contact_phone || '').trim();
      if (!phone) {
        const { data: account } = await client.from('profiles').select('phone_number').eq('id', sale.seller_id).maybeSingle();
        phone = String(account?.phone_number || '').trim();
      }
      if (phone.replace(/\D/g, '').length < 10) return reply({ error: 'This dealer has no phone number. Add one with Edit on their card.' }, 400);
      // The label link rules live in the database: it refuses a sale that is not a managed account's, or has no label yet. false = do not email.
      const { data: link, error: linkError } = await client.rpc('issue_dealer_label_link', { p_purchase: purchaseId, p_notify: false });
      if (linkError) return reply({ error: linkError.message }, 400);
      const title = String(sale.listings?.title || 'Your item').slice(0, 80);
      const message = 'Credabilia: "' + title + '" sold. Print your shipping label here: ' + link.label_page_url + ' Reply STOP to opt out.';
      const response = await fetcher(env('SUPABASE_URL') + '/functions/v1/send-sms', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sms-secret': env('SMS_TRIGGER_SECRET') }, body: JSON.stringify({ phone, body: message }), signal: AbortSignal.timeout(15000) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.sent !== 1) return reply({ error: /21610|unsubscribed/i.test(result.detail || '') ? 'That number replied STOP, so it cannot be texted.' : 'The text did not send. Copy the link and send it yourself.' }, 502);
      return reply({ sent: true });
    } catch {
      return reply({ error: 'Could not send the text. Try again.' }, 503);
    }
  };
}
