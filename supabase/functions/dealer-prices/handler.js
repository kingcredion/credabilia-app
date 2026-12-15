// Behind the price link an operator sends a dealer (/dealer/prices/<token>). The token is the only credential (only its SHA-256 hash is stored) and it can do exactly
// two things: list the dealer's own draft items waiting for a price, and answer each one (set a price, which puts it live, or mark it not for sale).
export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const field = (value, max) => String(value ?? '').trim().slice(0, max);
export function cleanAddress(a) {
  return { name: field(a?.name, 100), street1: field(a?.street1, 100), street2: field(a?.street2, 100), city: field(a?.city, 60), state: field(a?.state, 30), zip: field(a?.zip, 12), country: field(a?.country || 'US', 2), phone: field(a?.phone, 30) };
}

export function createHandler({ createClient, env, sha256 = sha256Hex }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const text = await request.text();
      if (text.length > 4000) return reply({ error: 'Invalid request.' }, 400);
      let body; try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }
      const token = String(body?.token || '');
      if (token.length < 32 || token.length > 200) return reply({ error: 'This link is not valid. Ask us for a new one.' }, 404);
      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const hash = await sha256(token);

      if (body.action === 'open') {
        const { data, error } = await client.rpc('use_dealer_price_link', { p_token_hash: hash });
        if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
        if (!data) return reply({ error: 'This link has expired. Ask us for a new one.' }, 404);
        const items = [];
        for (const item of data.items || []) {
          let photo = null, certificatePhoto = null;
          if (item.photo_path) { const { data: signed } = await client.storage.from('listing-media').createSignedUrl(item.photo_path, 3600); photo = signed?.signedUrl || null; }
          if (item.certificate_path) { const { data: signed } = await client.storage.from('listing-media').createSignedUrl(item.certificate_path, 3600); certificatePhoto = signed?.signedUrl || null; }
          // The certificate as the seller should see it: the photo we attached and what we read off it, so they can say if it is the wrong one.
          const certificate = item.certificate_issuer || certificatePhoto ? { photo: certificatePhoto, issuer: item.certificate_issuer || null, number: item.certificate_number || null, company: item.certificate_company || null } : null;
          items.push({ id: item.id, title: item.title, description: item.description, suggested_cents: item.suggested_cents, photo, certificate });
        }
        return reply({ business_name: data.business_name, fee_bps: data.fee_bps, payouts_ready: !!data.payouts_ready, ship_from: data.ship_from || null, phone: data.phone || '', items });
      }

      if (body.action === 'ship_from') {
        const { error } = await client.rpc('dealer_set_ship_from_via_price_link', { p_token_hash: hash, p_address: cleanAddress(body.address) });
        if (error) return reply({ error: String(error.message || 'Could not save that.').slice(0, 160) }, 400);
        return reply({ ok: true });
      }

      // "Not the right certificate": the item goes back to us with the seller's note and leaves this page until it is fixed.
      if (body.action === 'flag') {
        const listing = String(body.listing_id || '');
        if (!/^[0-9a-f-]{36}$/i.test(listing)) return reply({ error: 'Invalid request.' }, 400);
        const { data, error } = await client.rpc('dealer_flag_item', { p_token_hash: hash, p_listing: listing, p_note: String(body.note || '').slice(0, 500) });
        if (error) return reply({ error: String(error.message || 'Could not send that.').slice(0, 160) }, 400);
        return reply(data);
      }

      if (body.action === 'price' || body.action === 'pass') {
        const listing = String(body.listing_id || '');
        if (!/^[0-9a-f-]{36}$/i.test(listing)) return reply({ error: 'Invalid request.' }, 400);
        const cents = body.action === 'price' ? Math.round(Number(body.price_cents)) : null;
        if (body.action === 'price' && !Number.isFinite(cents)) return reply({ error: 'Enter a price.' }, 400);
        const { data, error } = await client.rpc('dealer_price_item', { p_token_hash: hash, p_listing: listing, p_action: body.action, p_price_cents: cents });
        if (error) return reply({ error: String(error.message || 'Could not save that.').slice(0, 160) }, 400);
        return reply(data);
      }
      return reply({ error: 'Unknown request.' }, 400);
    } catch {
      return reply({ error: 'Something went wrong. Please try again.' }, 503);
    }
  };
}
