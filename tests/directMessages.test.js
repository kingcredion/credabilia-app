import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {vector} from '@electric-sql/pglite/vector';

const A = '11111111-1111-4111-8111-1111111111aa', B = '22222222-2222-4222-8222-2222222222bb', C = '33333333-3333-4333-8333-3333333333cc', OP = '44444444-4444-4444-8444-4444444444dd';

async function setup() {
  const db = new PGlite({extensions: {vector}});
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create schema storage;create schema extensions;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,unique(bucket_id,name));
    alter table storage.objects enable row level security;
    grant usage on schema public,auth,storage to anon,authenticated,service_role;grant select,insert,delete,update on storage.objects to anon,authenticated;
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
  const files = (await readdir(new URL('../supabase/migrations/', import.meta.url))).filter(f => f.endsWith('.sql') && !/kingdom|newsroom/.test(f)).sort();
  for (const file of files) { const text = await readFile(new URL('../supabase/migrations/' + file, import.meta.url), 'utf8'); if (/cron.(un)?schedule|seo_internal\.autopilot/.test(text)) continue; await db.exec(text); }
  await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now()),($5,$6,now()),($7,$8,now())', [A, 'a@example.test', B, 'b@example.test', C, 'c@example.test', OP, 'op@example.test']);
  await db.query('insert into public.operators(user_id) values($1)', [OP]);
  await db.query("update public.profiles set created_at=now()-interval '90 days' where id in ($1,$2,$3)", [A, B, C]); // established accounts, unless a test says otherwise
  const as = async (actor, role = 'authenticated') => { await db.exec('reset role'); await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor || '']); await db.exec('set role ' + role); };
  const raw = async (sql, params) => { await db.exec('reset role'); return db.query(sql, params); };
  const start = async (from, to, body = 'Hi, I saw your collection. Do you collect pennants?') => { await as(from); return (await db.query('select public.start_direct_thread($1,$2) as r', [to, body])).rows[0].r; };
  const send = async (from, thread, body) => { await as(from); return (await db.query('select public.send_direct_message($1,$2) as r', [thread, body])).rows[0].r; };
  const list = async who => { await as(who); return (await db.query('select public.list_direct_threads() as l')).rows[0].l; };
  return {db, as, raw, start, send, list};
}

test('the first message is a request; the other person answering accepts it; then both can chat', async () => {
  const {db, as, start, send, list} = await setup();
  try {
    const first = await start(A, B);
    assert.equal(first.status, 'pending'); assert.equal(first.message.body, 'Hi, I saw your collection. Do you collect pennants?');
    // A sees it, waiting; B sees a request
    const a1 = (await list(A))[0], b1 = (await list(B))[0];
    assert.deepEqual([a1.status, a1.incoming, a1.counterparty_id, a1.unread], ['pending', false, B, false]);
    assert.deepEqual([b1.status, b1.incoming, b1.counterparty_id, b1.unread], ['pending', true, A, true]);
    assert.match(b1.counterparty_slug, /^member-/);
    // A cannot send a second message before B answers, nor start again
    await assert.rejects(send(A, first.thread_id, 'Hello? Are you there?'), /Waiting for them to accept/);
    await assert.rejects(start(A, B, 'One more try'), /Waiting for them to accept/);
    // B's bell shows the request, and it clears once B reads it
    await as(B);
    const bell = (await db.query('select public.my_notifications() as n')).rows[0].n.filter(n => n.conversation_id === first.thread_id);
    assert.equal(bell.length, 1); assert.equal(bell[0].kind, 'message'); assert.match(bell[0].message, /message request/);
    await db.query('select public.mark_direct_read($1)', [first.thread_id]);
    assert.equal((await db.query('select public.my_notifications() as n')).rows[0].n.filter(n => n.conversation_id === first.thread_id).length, 0);
    // B replies: that accepts the request
    const reply = await send(B, first.thread_id, 'Yes! Mostly NFL pennants from the 70s.');
    assert.equal(reply.status, 'accepted');
    const after = await list(A);
    assert.deepEqual([after[0].status, after[0].unread], ['accepted', true]);
    await send(A, first.thread_id, 'Nice, I would love to see them.');
    await as(A);
    const messages = (await db.query('select public.get_direct_messages($1) as m', [first.thread_id])).rows[0].m;
    assert.deepEqual(messages.map(m => m.sender_id), [A, B, A]);
    // a stranger can read nothing and send nothing
    await as(C);
    await assert.rejects(db.query('select public.get_direct_messages($1)', [first.thread_id]), /Conversation not found/);
    await assert.rejects(db.query('select public.send_direct_message($1,$2)', [first.thread_id, 'hello']), /Conversation not found/);
    assert.deepEqual((await db.query('select public.list_direct_threads() as l')).rows[0].l, []);
  } finally { await db.close(); }
});

test('no links, emails, phone numbers, handles or payment apps in a message', async () => {
  const {start, send} = await setup();
  const bad = ['see www.example.com', 'email me bob@example.org', 'call 702 555 0123', 'add me @bobcards', 'pay by venmo', 'message me on whatsapp'];
  for (const text of bad) await assert.rejects(start(A, B, text), /keep links, emails, phone numbers/, text);
  const ok = await start(A, B, 'Collecting since 1986. Love the 1991-92 sets.');
  await send(B, ok.thread_id, 'Same here!');
  for (const text of bad) await assert.rejects(send(A, ok.thread_id, text), /keep links, emails, phone numbers/, text);
  await assert.rejects(start(A, C, ''), /between 1 and 500/);
  await assert.rejects(start(A, C, 'x'.repeat(501)), /between 1 and 500/);
});

test('limits: new requests per day (lower for a brand-new account), requests waiting, and speed', async () => {
  const {db, as, raw, start, send} = await setup();
  try {
    const extra = [];
    for (let i = 0; i < 7; i++) { const id = '5555555' + i + '-5555-4555-8555-555555555555'; extra.push(id); await raw('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [id, 'x' + i + '@example.test']); }
    // an account made today: 2 new conversations a day
    await raw("update public.profiles set created_at=now() where id=$1", [A]);
    await start(A, extra[0]); await start(A, extra[1]);
    await assert.rejects(start(A, extra[2]), /limit for new conversations/);
    // an established account: 5 a day
    await raw("update public.profiles set created_at=now()-interval '30 days' where id=$1", [A]);
    await start(A, extra[2]); await start(A, extra[3]); await start(A, extra[4]);
    await assert.rejects(start(A, extra[5]), /limit for new conversations/);
    // a day later the daily limit is open again, but too many requests still waiting is not
    await raw("update public.direct_threads set created_at=now()-interval '2 days'");
    for (let i = 0; i < 10; i++) { const id = '6666666' + (i % 10) + '-6666-4666-8666-66666666666' + i; await raw('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [id, 'y' + i + '@example.test']); await raw("update public.profiles set created_at=now()-interval '30 days' where id=$1", [id]); await raw("insert into public.direct_threads(user_a,user_b,initiator_id,created_at) select least(a,b),greatest(a,b),a,now()-interval '2 days' from (select $1::uuid as a,$2::uuid as b) q", [A, id]); }
    await assert.rejects(start(A, extra[6]), /too many requests waiting/);
    // speed: 20 messages in a minute is the most
    const thread = (await start(B, C)).thread_id; await send(C, thread, 'hi');
    await raw("insert into public.direct_messages(thread_id,sender_id,body) select $1,$2,'spam '||g from generate_series(1,20) g", [thread, B]);
    await assert.rejects(send(B, thread, 'one more'), /too fast/);
  } finally { await db.close(); }
});

test('declining: it leaves the inbox, cannot be sent again, and only the receiver can answer', async () => {
  const {db, as, start, send, list} = await setup();
  try {
    const t = (await start(A, B)).thread_id;
    await as(A); await assert.rejects(db.query('select public.respond_direct_request($1,true)', [t]), /Only the person who received/);
    await as(C); await assert.rejects(db.query('select public.respond_direct_request($1,true)', [t]), /Conversation not found/);
    await as(B); assert.equal((await db.query('select public.respond_direct_request($1,false) as s', [t])).rows[0].s, 'declined');
    assert.deepEqual(await list(B), [], 'gone from the decliner\'s inbox');
    const mine = await list(A); assert.equal(mine[0].status, 'declined');
    await assert.rejects(send(A, t, 'Please?'), /not accepting messages from you/);
    await assert.rejects(start(A, B, 'A new request'), /not accepting messages from you/);
    // B can still change their mind by writing, which accepts
    const back = await send(B, t, 'Sorry, I was busy. Hello!');
    assert.equal(back.status, 'accepted');
    await send(A, t, 'No problem!');
    // and accepting directly also works
    const t2 = (await start(C, B)).thread_id;
    await as(B); assert.equal((await db.query('select public.respond_direct_request($1,true) as s', [t2])).rows[0].s, 'accepted');
    await send(C, t2, 'Thanks for accepting');
  } finally { await db.close(); }
});

test('who can start a conversation: everyone, only people I have traded with, or no one', async () => {
  const {db, as, raw, start, send} = await setup();
  try {
    await as(B);
    await assert.rejects(db.query("select public.set_dm_setting('whenever')"), /Choose who can message you/);
    await db.query("select public.set_dm_setting('traded')");
    await assert.rejects(start(A, B), /only accepts messages from people they have bought from or sold to/);
    // an item conversation between them counts as having traded
    const sellerListing = await (async () => {
      const path = B + '/aaaaaaaa-aaaa-4aaa-8aaa-000000000001.png';
      await raw("insert into storage.objects(bucket_id,name) values('listing-media',$1)", [path]);
      await as(B);
      return (await db.query("select public.create_listing_with_details('Fictional signed card','A fictional description for testing.','Sports',5000,'',null,null,null,$1,'{}','[]',8,8,6,4,false,'fixed',null,null,null,false,null,false,null) as id", [JSON.stringify([{path, kind: 'item'}])])).rows[0].id;
    })();
    await as(A); await db.query('select public.get_or_create_conversation($1)', [sellerListing]);
    const t = await start(A, B);
    assert.equal(t.status, 'pending');
    // no one: new requests stop, a conversation that already exists carries on
    await as(B); await db.query('select public.respond_direct_request($1,true)', [t.thread_id]); await db.query("select public.set_dm_setting('nobody')");
    await send(A, t.thread_id, 'Still here');
    await assert.rejects(start(C, B), /not accepting new messages/);
    await as(null, 'anon'); await assert.rejects(db.query("select public.set_dm_setting('everyone')"), /permission denied/);
  } finally { await db.close(); }
});

test('blocks, deleted and banned accounts, clearing, and the tables are closed', async () => {
  const {db, as, raw, start, send, list} = await setup();
  try {
    const t = (await start(A, B)).thread_id; await send(B, t, 'hello');
    // clearing hides it until something new arrives
    await as(A); await db.query('select public.clear_direct_thread($1)', [t]);
    assert.deepEqual(await list(A), []);
    await send(B, t, 'still there?');
    assert.equal((await list(A)).length, 1);
    // a block, either way, stops messages
    await raw('insert into public.blocks(blocker_id,blocked_id) values($1,$2)', [B, A]);
    await assert.rejects(send(A, t, 'hi'), /cannot message this person/);
    await assert.rejects(send(B, t, 'hi'), /cannot message this person/);
    await raw('delete from public.blocks');
    await send(A, t, 'ok');
    // banned or deleted people cannot be messaged, and cannot message
    await raw('update public.profiles set banned_at=now() where id=$1', [B]);
    await assert.rejects(send(A, t, 'hi'), /cannot message this person/);
    await assert.rejects(start(A, B), /cannot message this person/);
    await assert.rejects(send(B, t, 'hi'), /cannot send messages/);
    await raw('update public.profiles set banned_at=null, deleted_at=now() where id=$1', [B]);
    await assert.rejects(start(C, B), /cannot message this person/);
    assert.equal((await list(A))[0].counterparty_slug, null, 'a deleted member has no profile link');
    await assert.rejects(start(A, A), /cannot message yourself/);
    // nothing can be read or written straight from the tables
    await as(A);
    for (const sql of ['select * from public.direct_threads', 'select * from public.direct_messages', "insert into public.direct_messages(thread_id,sender_id,body) values('" + t + "','" + A + "','x')"]) await assert.rejects(db.query(sql), /permission denied/, sql);
    await as(null, 'anon');
    for (const sql of ["select public.start_direct_thread('" + B + "','hi')", 'select public.list_direct_threads()']) await assert.rejects(db.query(sql), /permission denied/, sql);
  } finally { await db.close(); }
});

test('a report about a person shows the operator what they sent the reporter, and only that', async () => {
  const {db, as, start, send} = await setup();
  try {
    const t = (await start(A, B, 'Hello there')).thread_id; await send(B, t, 'A rude reply');
    await send(A, t, 'Please stop.');
    const other = (await start(C, B, 'Hi from someone else')).thread_id; // an unrelated conversation of the reported person
    await as(A); await db.query("select public.report_content('user',$1,'Harassment','They were rude')", [B]);
    await as(OP);
    const report = (await db.query('select public.admin_list_reports() as r')).rows[0].r[0];
    assert.equal(report.target_type, 'user'); assert.equal(report.member.id, B);
    assert.deepEqual(report.direct_messages.map(m => [m.from, m.body]), [['reporter', 'Hello there'], ['reported', 'A rude reply'], ['reporter', 'Please stop.']]);
    assert.ok(!JSON.stringify(report).includes('Hi from someone else'), 'the reported person\'s other conversations stay private');
    await as(A); await assert.rejects(db.query('select public.admin_list_reports()'), /Not authorized/);
    assert.ok(other);
  } finally { await db.close(); }
});

test('the message rule is the same in the database and in the app', async () => {
  const {db, raw} = await setup();
  try {
    const {messageProblem} = await import('../src/profileRules.js');
    const samples = ['I sell cars and love 90s baseball cards.', 'Collecting since 1986. Jerseys and signed balls.', 'Find me at www.example.com', 'mycards.shop is my store', 'email me bob@example.org', 'follow @bobcards',
      'call 702 555 0123 now', 'DM me on Instagram', 'pay by venmo', 'Whatsapp me', 'Cards from 1986-1991 mostly', 'Ask me about vintage pennants!'];
    for (const text of samples) assert.equal((await raw('select public.message_contact_problem($1) as p', [text])).rows[0].p === null, messageProblem(text) === null, text);
  } finally { await db.close(); }
});
