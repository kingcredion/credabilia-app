import {test} from 'node:test';
import assert from 'node:assert/strict';

process.env.VITE_SUPABASE_URL = 'https://db.example.test';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'anon';
const {default: middleware} = await import('../middleware.js');

const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const SHELL = '<html><head><title>Credabilia | The Memorabilia Kingdom</title><meta name="description" content="x" /></head><body></body></html>';

function withFetch(rpc) {
  const original = globalThis.fetch;
  globalThis.fetch = async url => {
    const rpcName = String(url).match(/\/rest\/v1\/rpc\/(\w+)/)?.[1];
    if (rpcName) { const {ok = true, body = null} = rpc[rpcName]?.() || {}; return {ok, json: async () => body}; }
    return {ok: true, text: async () => SHELL};
  };
  return () => { globalThis.fetch = original; };
}
const request = path => new Request('https://credabilia.com' + path, {headers: {'user-agent': GOOGLEBOT}});

test('a profile with nothing on it says noindex; one with a bio or things for sale does not, and the bio is in the description', async () => {
  const empty = withFetch({get_storefront: () => ({body: {display_name: 'Blair B.', sales_count: 0, listings: [], bio: null}})});
  try {
    const html = await (await middleware(request('/member-a1b2c3'))).text();
    assert.match(html, /<title>Blair B\. \| Credabilia<\/title>/);
    assert.match(html, /name="robots" content="noindex, follow"/);
  } finally { empty(); }
  const withBio = withFetch({get_storefront: () => ({body: {display_name: 'Blair B.', sales_count: 0, listings: [], bio: 'Nurse by day. I love vintage pennants.', avatar_path: 'u/a.jpg'}})});
  try {
    const html = await (await middleware(request('/member-a1b2c3'))).text();
    assert.doesNotMatch(html, /content="noindex/);
    assert.match(html, /Nurse by day\. I love vintage pennants\./);
    assert.match(html, /storage\/v1\/object\/public\/avatars\/u\/a\.jpg/);
  } finally { withBio(); }
});

test('the names of the app\'s own pages are never looked up as profiles', async () => {
  let lookups = 0;
  const restore = withFetch({get_storefront: () => { lookups += 1; return {body: null}; }});
  try {
    for (const path of ['/account', '/profile', '/settings']) await middleware(request(path));
    assert.equal(lookups, 0);
  } finally { restore(); }
});
