// The dealer upload page's backend. A dealer reaches it from the personal link in their email, with no sign-in. The link's token is the only credential, it is
// stored only as a SHA-256 hash, and it can do exactly two things: open the upload page for its own dealer, and attach files to that dealer's account.
// It cannot read anything back about files, payouts or buyers; the one read it allows is the dealer's own summary (home), which never contains a buyer's details.
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_FILES_PER_REQUEST = 25;
export const TYPES = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf',
  csv: 'text/csv', txt: 'text/plain', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};
const ALLOWED = new Set(Object.values(TYPES));

// Phones and spreadsheet apps often send an empty or odd type, so the file's ending decides, and only a known ending is accepted.
export function fileKind(name, type) {
  const ending = String(name || '').toLowerCase().split('.').pop();
  const byEnding = TYPES[ending];
  if (!byEnding) return null;
  const declared = String(type || '').toLowerCase();
  return ALLOWED.has(declared) && declared !== 'text/plain' ? declared : byEnding;
}
export const safeName = name => String(name || 'file').normalize('NFKD').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+/, '').slice(-80) || 'file';

export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function createHandler({ createClient, env }) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
  const reply = (body, status = 200) => Response.json(body, { status, headers: cors });
  return async request => {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return reply({ error: 'Use POST.' }, 405);
    try {
      const text = await request.text();
      if (text.length > 20000) return reply({ error: 'Invalid request.' }, 400);
      let body; try { body = JSON.parse(text); } catch { return reply({ error: 'Invalid request.' }, 400); }
      const token = String(body?.token || '');
      if (token.length < 32 || token.length > 200) return reply({ error: 'This link is not valid. Ask us for a new one.' }, 404);

      const client = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });
      const hash = await sha256Hex(token);
      const { data: link, error: linkError } = await client.rpc('use_dealer_link', { p_token_hash: hash });
      if (linkError) return reply({ error: 'Something went wrong. Please try again.' }, 503);
      if (!link) return reply({ error: 'This link is not valid any more. Ask us for a new one.' }, 404);

      const action = body?.action;
      if (action === 'open') return reply({ business_name: link.business_name, welcome: !!link.welcome, payouts_ready: !!link.payouts_ready });

      // The dealer's own page: a read-only summary (no buyer details), and a fresh price link so they can set prices straight from it.
      if (action === 'home') {
        const { data, error } = await client.rpc('dealer_home', { p_dealer: link.dealer_id });
        if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
        return reply(data || {});
      }
      if (action === 'accept_agreement') {
        const { error } = await client.rpc('accept_dealer_agreement', { p_dealer: link.dealer_id });
        if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
        return reply({ accepted: true });
      }
      if (action === 'price_link') {
        const raw = crypto.getRandomValues(new Uint8Array(32));
        const priceToken = btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        const { error } = await client.rpc('issue_dealer_price_link', { p_dealer: link.dealer_id, p_token_hash: await sha256Hex(priceToken), p_days: 7 });
        if (error) return reply({ error: 'Something went wrong. Please try again.' }, 503);
        const origin = (env('SITE_URL') || 'https://credabilia.com').replace(/\/$/, '');
        return reply({ price_url: origin + '/dealer/prices/' + priceToken });
      }

      const bucket = client.storage.from('dealer-uploads');
      const folder = `${link.dealer_id}/${link.link_id}`;

      if (action === 'sign') {
        const files = Array.isArray(body.files) ? body.files : [];
        if (!files.length || files.length > MAX_FILES_PER_REQUEST) return reply({ error: `Send between 1 and ${MAX_FILES_PER_REQUEST} files at a time.` }, 400);
        const out = [];
        for (const file of files) {
          const type = fileKind(file?.name, file?.type);
          const size = Number(file?.size);
          if (!type) { out.push({ name: file?.name || '', error: 'Photos, PDFs and spreadsheets only.' }); continue; }
          if (!Number.isFinite(size) || size <= 0 || size > MAX_FILE_BYTES) { out.push({ name: file.name, error: 'Each file must be under 25 MB.' }); continue; }
          const path = `${folder}/${crypto.randomUUID()}-${safeName(file.name)}`;
          const { data, error } = await bucket.createSignedUploadUrl(path);
          if (error || !data) { out.push({ name: file.name, error: 'Could not start this upload. Try again.' }); continue; }
          out.push({ name: file.name, path, token: data.token, type });
        }
        return reply({ files: out });
      }

      if (action === 'done') {
        const items = Array.isArray(body.files) ? body.files.slice(0, MAX_FILES_PER_REQUEST) : [];
        let saved = 0; const failed = [];
        for (const item of items) {
          const path = String(item?.path || '');
          const type = fileKind(item?.name, item?.type);
          // Only a file this link's own folder was signed for, and only one that really arrived.
          if (!path.startsWith(folder + '/') || path.includes('..') || !type) { failed.push(item?.name || ''); continue; }
          const name = path.slice(folder.length + 1);
          const { data: found } = await bucket.list(folder, { search: name, limit: 1 });
          const object = (found || []).find(entry => entry.name === name);
          if (!object) { failed.push(item?.name || ''); continue; }
          const { error } = await client.rpc('record_dealer_upload', { p_link_id: link.link_id, p_path: path, p_name: String(item.name || name).slice(0, 200), p_mime: type, p_size: Number(object.metadata?.size) || Number(item.size) || 0 });
          if (error) { if (/a lot of files/.test(error.message || '')) return reply({ error: error.message, saved }, 429); failed.push(item?.name || ''); continue; }
          saved++;
        }
        return reply({ saved, failed });
      }
      return reply({ error: 'Unknown request.' }, 400);
    } catch {
      return reply({ error: 'Something went wrong. Please try again.' }, 503);
    }
  };
}
