import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {archivePage, storyPage} from '../api/kingdom.js';
import {redirectTarget} from '../src/retiredUrls.js';

process.env.VITE_SUPABASE_URL = 'https://db.example.test';
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'anon';
const {default: middleware} = await import('../middleware.js');

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
const LINKS = ['href="/"', 'href="/category/sports"', 'href="/category/entertainment"', 'href="/category/history"', 'href="/sell"'];

test('every Kingdom page, including the hand-built one, ends with a way into the marketplace', async () => {
  const story = {slug: 's', title: 'T', description: 'D', published_on: '2026-11-15', sections: [{text: 'A paragraph.'}]};
  for (const html of [archivePage([story]), storyPage(story), await read('public/kingdom/john-lennon-guitar.html')]) {
    const footer = html.split('<footer class="kingdom-market">')[1]?.split('</footer>')[0] || '';
    for (const link of LINKS) assert.ok(footer.includes(link), link);
    assert.ok(html.indexOf('</main>') < html.indexOf('<footer class="kingdom-market">'), 'after the story');
  }
  assert.match(await read('public/kingdom-navigation.css'), /\.kingdom-market a \{[^}]*min-height: 44px/);
});

test('the home page a search engine receives links to the Kingdom, and the old King Credion address goes to the store', async () => {
  assert.equal(redirectTarget('/kingcredion'), '/king');
  assert.equal(redirectTarget('/KingCredion/'), '/king');
  assert.equal(redirectTarget('/king'), null, 'the store itself is not redirected');
  assert.equal(redirectTarget('/kingdom'), null);
  const response = await middleware(new Request('https://credabilia.com/kingcredion', {headers: {'user-agent': 'Googlebot/2.1'}}));
  assert.equal(response.status, 308);
  assert.equal(response.headers.get('location'), 'https://credabilia.com/king');
  assert.match(await read('middleware.js'), /const NAV_LINKS = [^\n]*<a href="\/kingdom">The Memorabilia Kingdom<\/a>/);
});

test('inside the phone apps the Kingdom link opens the website', async () => {
  assert.match(await read('src/App.jsx'), /<a href=\{isNativeApp\(\) \? 'https:\/\/credabilia\.com\/kingdom' : '\/kingdom'\}>The Memorabilia Kingdom<\/a>/);
});

test('no member can take "kingdom" or "kingcredion" as a store name, and earlier reserved names stay reserved', async () => {
  const db = new PGlite({extensions: {vector}});
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema storage;create schema extensions;
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema public,auth,storage to anon,authenticated;grant select,insert,delete,update on storage.objects to anon,authenticated;
      create schema vault;
      create table vault.secrets(id uuid primary key default gen_random_uuid(),name text unique,secret text,description text,created_at timestamptz not null default now());
      create view vault.decrypted_secrets as select id,name,secret as decrypted_secret from vault.secrets;
      create function vault.create_secret(p_secret text,p_name text,p_description text default null) returns uuid language plpgsql as $$
        declare new_id uuid; begin insert into vault.secrets(name,secret,description) values(p_name,p_secret,p_description) returning id into new_id; return new_id; end;$$;
      create function public.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$; create function extensions.gen_random_bytes(p_len integer) returns bytea language sql as $$select decode(md5(random()::text||clock_timestamp()::text),'hex')$$;
      create schema net;
      create table net._http_calls(id serial primary key,url text,body jsonb,headers jsonb,called_at timestamptz default now());
      create function net.http_post(url text,body jsonb default null,headers jsonb default null,timeout_milliseconds integer default null) returns bigint
        language plpgsql as $$ declare new_id bigint; begin insert into net._http_calls(url,body,headers) values(url,body,headers) returning id into new_id; return new_id; end; $$;`);
    // The Kingdom newsroom migrations are not needed for store names, and the test setup cannot apply them.
    const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !/_kingdom_(?!slugs)|newsroom/.test(f)).sort();
    assert.ok(files.includes('202611280180_reserve_kingdom_slugs.sql'));
    for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(text)) continue; await db.exec(text); }
    const user = '99999999-0000-4000-8000-000000000001';
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [user, 'seller@example.test']);
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [user]); await db.exec('set role authenticated');
    for (const reserved of ['kingdom', 'kingcredion', 'marketplace', 'founding', 'podcast', 'category', 'autograph', 'autographs']) await assert.rejects(db.query('select public.update_store_slug($1)', [reserved]), /reserved/, reserved);
    await db.query("select public.update_store_slug('kingdom-cards')");
  } finally { await db.close(); }
});
