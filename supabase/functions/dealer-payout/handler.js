// Behind the one-time payout link an operator sends a dealer (/dealer/payouts/<token>). The link's token is the only credential and only its SHA-256 hash is stored.
// It is good for 48 hours, a handful of uses, and stops as soon as the dealer has finished the Stripe form. Each use signs the dealer in (a fresh Supabase sign-in
// token for their own email) so Stripe's setup opens with no code to type. The token never signs anyone in as a different person: it is tied to one dealer.
export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function createHandler({ createClient, env, sha256 = sha256Hex }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const text = await request.text();
      if (text.length > 2000) return reply({ error: 'Invalid request.' }, 400);
      let body; try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }
      const token = String(body?.token || '');
      if (token.length < 32 || token.length > 200) return reply({ error: 'This link is not valid. Ask us for a new one.' }, 404);
      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data: link, error } = await client.rpc('use_dealer_payout_link', { p_token_hash: await sha256(token) });
      if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
      if (!link) return reply({ error: 'This link has expired. Ask us for a new one.' }, 404);
      if (link.done) return reply({ done: true, business_name: link.business_name });
      const { data, error: linkError } = await client.auth.admin.generateLink({ type: 'magiclink', email: link.email });
      const tokenHash = data?.properties?.hashed_token;
      if (linkError || !tokenHash) return reply({ error: 'Could not sign you in. Please try again.' }, 503);
      return reply({ done: false, business_name: link.business_name, token_hash: tokenHash });
    } catch {
      return reply({ error: 'Something went wrong. Please try again.' }, 503);
    }
  };
}
