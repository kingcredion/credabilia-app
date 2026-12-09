// Behind the Yes / No links in the "is it still available?" email to a Trusted dealer (/dealer/answer/<token>). The token is the only credential and
// it can answer that one request, nothing else. Opening the page only looks (so an email scanner that opens links cannot answer for the dealer);
// the answer is sent when the dealer taps the button.
const field = (value, max) => String(value ?? '').trim().slice(0, max);
export function cleanAddress(a) {
  return { name: field(a?.name, 100), street1: field(a?.street1, 100), street2: field(a?.street2, 100), city: field(a?.city, 60), state: field(a?.state, 30), zip: field(a?.zip, 12), country: field(a?.country || 'US', 2), phone: field(a?.phone, 30) };
}

export function createHandler({ createClient, env }) {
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
      if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: 'This link is not valid.' }, 404);
      if (!['open', 'yes', 'no', 'ship_from'].includes(body.action)) return reply({ error: 'Unknown request.' }, 400);
      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      if (body.action === 'ship_from') {
        const { error } = await client.rpc('dealer_set_ship_from_via_answer_link', { p_token: token, p_address: cleanAddress(body.address) });
        if (error) return reply({ error: String(error.message || 'Could not save that.').slice(0, 160) }, 400);
        return reply({ ok: true });
      }
      const { data, error } = await client.rpc('use_dealer_answer_link', { p_token: token, p_available: body.action === 'open' ? null : body.action === 'yes' });
      if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
      if (!data) return reply({ error: 'This link is not valid.' }, 404);
      let photo = null;
      if (data.photo_path) { const { data: signed } = await client.storage.from('listing-media').createSignedUrl(data.photo_path, 3600); photo = signed?.signedUrl || null; }
      return reply({ state: data.state, title: data.title, price_cents: data.price_cents, business_name: data.business_name, needs_ship_from: !!data.needs_ship_from, phone: data.phone || '', photo });
    } catch {
      return reply({ error: 'Something went wrong. Please try again.' }, 503);
    }
  };
}
