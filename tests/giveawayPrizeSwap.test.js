import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';
import {PROMO_LINE, prizeCrop, promoHeadline} from '../src/giveaway.js';

const read = async path => (await readFile(new URL('../' + path, import.meta.url), 'utf8')).replace(/\r\n/g, '\n');

test('the home page line names the glove, falls back to the real title for any other prize, and never makes a download the way to enter', () => {
  assert.equal(promoHeadline({listing_id: '2222104b-382d-4cd4-910a-c9cd6a302b63', title: 'Mike Tyson Red Everlast Boxing Glove with Handwritten Signature'}), 'Win this Mike Tyson boxing glove. Free to enter.');
  assert.equal(promoHeadline({listing_id: 'another', title: 'Signed baseball'}), 'Win this Signed baseball. Free to enter.');
  assert.equal(PROMO_LINE, 'Now on iPhone and Android. Enter in the app or on the web.');
  assert.doesNotMatch(promoHeadline({title: 'x'}) + ' ' + PROMO_LINE, /download|install|authentic/i);
});

test('the home page has one giveaway banner, only while a giveaway is running: the "Win this" drop with the prize, right under the items at the top', async () => {
  const app = await read('src/App.jsx'), card = await read('src/Giveaway.jsx');
  assert.match(app, /<DiscoverHero [^\n]*\/>\n(\s*\{landing && [^\n]*\n)?\s*\{giveaway && <div className="discover-promo"><GiveawayCard giveaway=\{giveaway\} item=\{giveawayItem\}[^\n]*inApp=\{isNativeApp\(\)\}\/><\/div>\}/);
  // One banner on the home page; the Rewards tab shows its own copy of the card.
  assert.equal(app.split('<div className="discover-promo"><GiveawayCard ').length - 1, 1);
  assert.equal(app.split('<GiveawayCard ').length - 1, 2);
  assert.doesNotMatch(app + card, /GiveawayPromo/);
  assert.match(card, /<GiveawayRibbon\/>\s*\{!expanded && <><strong>\{prizeShortName\(giveaway\)\}<\/strong>/);
  assert.match(card, /\{!expanded && <PrizeCutout giveaway=\{giveaway\} item=\{item\}\/>\}/);
  // Open, it is the same see-through prize straight on the green: no framed photo box behind it.
  assert.match(card, /<PrizeCutout giveaway=\{giveaway\} item=\{item\} sharp\/>/);
  assert.doesNotMatch(card.split('export function GiveawayCard')[1].split('export function GiveawayPanel')[0], /<ItemArt[^>]*photo=/);
});

test('the banner zooms in on the glove inside its see-through photo, and shows any other prize whole', () => {
  const crop = prizeCrop({listing_id: '2222104b-382d-4cd4-910a-c9cd6a302b63'});
  assert.deepEqual(crop.frame, {aspectRatio: '916 / 544'});
  assert.equal(crop.image.width, '147.38%');
  assert.equal(crop.image.left, '-31.88%');
  assert.equal(crop.image.top, '-114.71%');
  assert.equal(prizeCrop({listing_id: 'another'}), null);
});

test('the rules name the glove, describe its seal without vouching for it, and say openly what changed', async () => {
  const rules = (await read('src/Legal.jsx')).split('export function GiveawayRulesPage()')[1].split('</LegalShell>')[0];
  assert.match(rules, /Change on November 27, 2026:/);
  assert.match(rules, /replaces a Michael Vick football jersey, which is no longer available/);
  assert.match(rules, /moved from April 14, 2027 to May 27, 2027/);
  assert.match(rules, /Entries made before this change still count/);
  assert.match(rules, /Mike Tyson Red Everlast Boxing Glove with Handwritten Signature/);
  assert.match(rules, /No certificate number is on file, and the Sponsor has not verified the seal or the signature/);
  assert.match(rules, /\$189/);
});

test('a blocked owner account cannot enter or hold a ticket, and everyone else is unaffected', async () => {
  const db = new PGlite({extensions: {vector}});
  const owner = '11111111-1111-4111-8111-1111111111aa', member = '22222222-2222-4222-8222-2222222222bb';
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
    const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !/kingdom|newsroom/.test(f)).sort(); // the Kingdom newsroom files are not needed here
    for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(text)) continue; await db.exec(text); }
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now())', [owner, 'owner-two@example.test', member, 'member@example.test']);
    const ok = async id => (await db.query('select public.giveaway_user_ok($1) as ok', [id])).rows[0].ok;
    assert.equal(await ok(owner), true);
    assert.equal(await ok(member), true);
    await db.query("insert into public.giveaway_blocked_accounts(user_id,note) values($1,'Sponsor''s own account')", [owner]);
    assert.equal(await ok(owner), false, 'the blocked account is refused');
    assert.equal(await ok(member), true, 'others are unaffected');
    assert.equal((await db.query('select count(*)::int as n from public.operators where user_id=$1', [owner])).rows[0].n, 0, 'blocking gives no operator rights');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [member]); await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from public.giveaway_blocked_accounts'), /permission denied/, 'members cannot read the list');
  } finally { await db.close(); }
});
