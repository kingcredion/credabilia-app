import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';

test('a message the member cleared no longer sits in the bell, a newer message brings it back, and the other side is unaffected', async () => {
  const db = new PGlite({extensions: {vector}});
  const seller = '11111111-1111-4111-8111-1111111111aa', buyer = '22222222-2222-4222-8222-2222222222bb';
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
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now())', [seller, 'seller@example.test', buyer, 'buyer@example.test']);
    const as = async actor => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]); await db.exec('set role authenticated'); };
    const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
    const messages = async () => (await db.query('select public.my_notifications() as n')).rows[0].n.filter(x => x.kind === 'message');

    await as(seller);
    await db.query('select public.save_shipping_address($1)', [{name: 'Sam Seller', street1: '123 Main St', city: 'Springfield', state: 'IL', zip: '62704', country: 'US'}]);
    await db.query("select public.save_stripe_account('acct_test_seller')");
    await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [seller]); await db.exec('set role service_role');
    await db.query("select public.update_stripe_account_status('acct_test_seller',true,true)");
    await as(seller);
    const path = seller + '/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaa0001.png';
    await raw("insert into storage.objects(bucket_id,name) values('listing-media',$1)", [path]);
    const listing = (await db.query("select public.create_listing_with_details('Fictional item','A fictional description for testing.','Sports',5000,'',null,null,null,$1,'{}','[]',8,8,6,4,false) as id", [JSON.stringify([{path, kind: 'item'}])])).rows[0].id;

    await as(buyer);
    const conversation = (await db.query('select public.get_or_create_conversation($1) as c', [listing])).rows[0].c.id ?? null;
    const conv = conversation || (await raw('select id from public.conversations where listing_id=$1', [listing])).rows[0].id;
    await as(buyer);
    await db.query("select public.send_message($1,'Is this still for sale?')", [conv]);

    await as(seller);
    assert.equal((await messages()).length, 1, 'an unread message from the buyer is in the seller\'s bell');
    await db.query('select public.clear_conversation($1)', [conv]);
    assert.equal((await messages()).length, 0, 'clearing it takes it out of the bell, nothing is stuck');

    await as(buyer);
    assert.equal((await messages()).length, 0, 'the buyer sent it, so nothing for them');
    await db.query("select public.send_message($1,'Hello? Any update?')", [conv]);
    await as(seller);
    assert.equal((await messages()).length, 1, 'a newer message brings the conversation back into the bell');
    await db.query('select public.mark_messages_read($1)', [conv]);
    assert.equal((await messages()).length, 0, 'reading it still clears it as before');

    // the same rule on the buyer's side, and it never touches the other party's bell
    await as(seller);
    await db.query("select public.send_message($1,'Yes, it is.')", [conv]);
    await as(buyer);
    assert.equal((await messages()).length, 1);
    await db.query('select public.clear_conversation($1)', [conv]);
    assert.equal((await messages()).length, 0);
    await as(seller);
    assert.equal((await messages()).length, 0, 'the seller has nothing unread and is unaffected');
  } finally { await db.close(); }
});
