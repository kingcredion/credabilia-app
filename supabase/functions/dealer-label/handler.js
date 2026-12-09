// Behind the label link sent to a Trusted dealer (/dealer/label/<token>). The token opens one order's page: the label to print or save, the carrier and
// the tracking number. It can do nothing else.
export function createHandler({ createClient, env }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const text = await request.text();
      if (text.length > 1000) return reply({ error: 'Invalid request.' }, 400);
      let body; try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }
      const token = String(body?.token || '');
      if (!/^[0-9a-f]{64}$/.test(token)) return reply({ error: 'This link is not valid.' }, 404);
      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const { data, error } = await client.rpc('use_dealer_label_link', { p_token: token });
      if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
      if (!data) return reply({ error: 'This link has expired. Ask us for a new one.' }, 404);
      let photo = null;
      if (data.photo_path) { const { data: signed } = await client.storage.from('listing-media').createSignedUrl(data.photo_path, 3600); photo = signed?.signedUrl || null; }
      return reply({ business_name: data.business_name, title: data.title, label_url: data.label_url, tracking_number: data.tracking_number, tracking_url: data.tracking_url, carrier: data.carrier, service: data.service, delivered: !!data.delivered, photo });
    } catch {
      return reply({ error: 'Something went wrong. Please try again.' }, 503);
    }
  };
}
