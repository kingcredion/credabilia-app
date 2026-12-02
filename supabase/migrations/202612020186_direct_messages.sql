-- Direct messages between members, with no item in between. They are a separate system from the item conversations (those stay exactly as they are), with the
-- safety rules built in:
--   * the first message is a REQUEST: one message, and the person has to accept before anyone can keep chatting (replying counts as accepting)
--   * a limit on new requests per day (5; 2 while the account is under a week old) and on requests waiting for an answer (15); a declined request cannot be sent again
--   * no links, emails, phone numbers, social handles or payment apps in a message (message_contact_problem; mirrored in src/profileRules.js), so deals stay in Credabilia
--   * each member chooses who can start a conversation with them: everyone, only people they have traded with, or no one (profiles.dm_setting)
--   * blocks work both ways, deleted and banned accounts cannot be messaged, and a reported person's messages to the reporter reach the operator (admin_list_reports)
-- Everything goes through security-definer functions; the tables cannot be read or written directly.
begin;

alter table public.profiles add column dm_setting text not null default 'everyone' check (dm_setting in ('everyone','traded','nobody'));

create table public.direct_threads(
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id),
  user_b uuid not null references public.profiles(id),
  initiator_id uuid not null references public.profiles(id),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  a_last_read_at timestamptz, b_last_read_at timestamptz,
  a_cleared_at timestamptz, b_cleared_at timestamptz,
  check (user_a < user_b),
  check (initiator_id in (user_a, user_b)),
  unique (user_a, user_b)
);
create index direct_threads_user_b on public.direct_threads(user_b);
create index direct_threads_initiator on public.direct_threads(initiator_id, created_at);
create table public.direct_messages(
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.direct_threads(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index direct_messages_thread on public.direct_messages(thread_id, created_at);
create index direct_messages_sender on public.direct_messages(sender_id, created_at);
alter table public.direct_threads enable row level security;
alter table public.direct_messages enable row level security;
revoke all on public.direct_threads, public.direct_messages from public,anon,authenticated;

-- What may not be in a message ---------------------------------------------------------------------------------------------------
create function public.message_contact_problem(p_text text) returns text
language plpgsql immutable set search_path='' as $$
declare t text:=coalesce(p_text,'');
begin
  if t ~* '(https?://|www[.])' or t ~* '[a-z0-9-]+[.](com|net|org|io|co|app|me|ly|gg|tv|us|info|biz|xyz|shop|store)([^a-z0-9]|$)'
     or t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+' or t ~* '(^|[^a-z0-9])@[a-z0-9_.]{2,}'
     or t ~ '([0-9][ .()-]*){10,}'
     or t ~* '(whatsapp|telegram|venmo|zelle|cash ?app|paypal|instagram|facebook|snapchat|tiktok|discord)' then
    return 'For your safety, keep links, emails, phone numbers, social handles and payment apps out of messages. Credabilia keeps deals and payments inside the app.';
  end if;
  return null;
end;$$;

-- Who can message whom -----------------------------------------------------------------------------------------------------------
create function public.direct_access_problem(p_actor uuid, p_other uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
  if p_other is null or p_other=p_actor then return 'You cannot message yourself.'; end if;
  if exists(select 1 from public.profiles where id=p_actor and (banned_at is not null or deleted_at is not null)) then return 'Your account cannot send messages.'; end if;
  if not exists(select 1 from public.profiles where id=p_other and banned_at is null and deleted_at is null) then return 'You cannot message this person.'; end if;
  if exists(select 1 from public.blocks where (blocker_id=p_actor and blocked_id=p_other) or (blocker_id=p_other and blocked_id=p_actor)) then return 'You cannot message this person.'; end if;
  return null;
end;$$;
revoke all on function public.direct_access_problem(uuid,uuid) from public,anon,authenticated;

create function public.have_traded(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.purchases where (buyer_id=p_a and seller_id=p_b) or (buyer_id=p_b and seller_id=p_a))
      or exists(select 1 from public.conversations where (buyer_id=p_a and seller_id=p_b) or (buyer_id=p_b and seller_id=p_a));
$$;
revoke all on function public.have_traded(uuid,uuid) from public,anon,authenticated;

-- Sending ------------------------------------------------------------------------------------------------------------------------
create function public.send_direct_message(p_thread uuid, p_body text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); clean text; thread public.direct_threads; recipient uuid; problem text; new_id uuid; new_created timestamptz; sender_name text; recent integer; new_status text;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  clean:=btrim(coalesce(p_body,''));
  if char_length(clean)<1 or char_length(clean)>2000 then raise exception 'Write a message between 1 and 2000 characters.'; end if;
  problem:=public.message_contact_problem(clean);
  if problem is not null then raise exception '%',problem; end if;
  select * into thread from public.direct_threads where id=p_thread and actor in (user_a,user_b) for update;
  if not found then raise exception 'Conversation not found.'; end if;
  recipient:=case when thread.user_a=actor then thread.user_b else thread.user_a end;
  problem:=public.direct_access_problem(actor,recipient);
  if problem is not null then raise exception '%',problem; end if;
  select count(*) into recent from public.direct_messages where sender_id=actor and created_at>now()-interval '1 minute';
  if recent>=20 then raise exception 'You are sending messages too fast. Wait a moment.'; end if;
  if thread.status='pending' then
    if thread.initiator_id=actor then raise exception 'Waiting for them to accept your request. They need to accept before you can keep chatting.'; end if;
    update public.direct_threads set status='accepted', decided_at=now() where id=thread.id; -- answering a request accepts it
  elsif thread.status='declined' then
    if thread.initiator_id=actor then raise exception 'This person is not accepting messages from you.'; end if;
    update public.direct_threads set status='accepted', decided_at=now() where id=thread.id; -- they changed their mind
  end if;
  insert into public.direct_messages(thread_id,sender_id,body) values(thread.id,actor,clean) returning id,created_at into new_id,new_created;
  select display_name into sender_name from public.profiles where id=actor;
  perform public.notify_push(recipient, coalesce(sender_name,'A collector')||' sent you a message', left(clean,120), '/?conversation='||thread.id);
  select status into new_status from public.direct_threads where id=thread.id;
  return jsonb_build_object('thread_id',thread.id,'status',new_status,
    'message',jsonb_build_object('id',new_id,'body',clean,'created_at',new_created,'sender_id',actor,'sender_name',sender_name));
end;$$;
revoke all on function public.send_direct_message(uuid,text) from public,anon;
grant execute on function public.send_direct_message(uuid,text) to authenticated;

-- The first message to someone: a request. If a conversation with them already exists, this is just a message in it.
create function public.start_direct_thread(p_recipient uuid, p_body text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); clean text; problem text; me public.profiles; recip public.profiles; thread public.direct_threads; ua uuid; ub uuid; recent integer; cap integer; waiting integer; sender_name text; new_created timestamptz; new_id uuid;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  problem:=public.direct_access_problem(actor,p_recipient);
  if problem is not null then raise exception '%',problem; end if;
  clean:=btrim(coalesce(p_body,''));
  if char_length(clean)<1 or char_length(clean)>500 then raise exception 'Write a first message between 1 and 500 characters.'; end if;
  problem:=public.message_contact_problem(clean);
  if problem is not null then raise exception '%',problem; end if;
  ua:=case when actor<p_recipient then actor else p_recipient end; ub:=case when actor<p_recipient then p_recipient else actor end;
  select * into thread from public.direct_threads where user_a=ua and user_b=ub;
  if found then return public.send_direct_message(thread.id,clean); end if;

  select * into me from public.profiles where id=actor;
  select * into recip from public.profiles where id=p_recipient;
  if recip.dm_setting='nobody' then raise exception 'This person is not accepting new messages.'; end if;
  if recip.dm_setting='traded' and not public.have_traded(actor,p_recipient) then raise exception 'This person only accepts messages from people they have bought from or sold to.'; end if;
  cap:=case when me.created_at>now()-interval '7 days' then 2 else 5 end;
  select count(*) into recent from public.direct_threads where initiator_id=actor and created_at>now()-interval '24 hours';
  if recent>=cap then raise exception 'You have reached today''s limit for new conversations. Try again tomorrow.'; end if;
  select count(*) into waiting from public.direct_threads where initiator_id=actor and status='pending';
  if waiting>=15 then raise exception 'You have too many requests waiting for an answer.'; end if;

  insert into public.direct_threads(user_a,user_b,initiator_id) values(ua,ub,actor) returning * into thread;
  insert into public.direct_messages(thread_id,sender_id,body) values(thread.id,actor,clean) returning id,created_at into new_id,new_created;
  select display_name into sender_name from public.profiles where id=actor;
  perform public.notify_push(p_recipient, coalesce(sender_name,'A collector')||' wants to message you', left(clean,120), '/?conversation='||thread.id);
  return jsonb_build_object('thread_id',thread.id,'status','pending',
    'message',jsonb_build_object('id',new_id,'body',clean,'created_at',new_created,'sender_id',actor,'sender_name',sender_name));
end;$$;
revoke all on function public.start_direct_thread(uuid,text) from public,anon;
grant execute on function public.start_direct_thread(uuid,text) to authenticated;

-- Accept or decline a request ------------------------------------------------------------------------------------------------------
create function public.respond_direct_request(p_thread uuid, p_accept boolean) returns text
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); thread public.direct_threads; problem text;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into thread from public.direct_threads where id=p_thread and actor in (user_a,user_b) for update;
  if not found then raise exception 'Conversation not found.'; end if;
  if thread.initiator_id=actor then raise exception 'Only the person who received the request can answer it.'; end if;
  if p_accept then
    problem:=public.direct_access_problem(actor,thread.initiator_id);
    if problem is not null then raise exception '%',problem; end if;
    update public.direct_threads set status='accepted', decided_at=now() where id=thread.id;
    return 'accepted';
  end if;
  -- declined: it leaves the decliner's inbox and the sender can never send another request to this person
  update public.direct_threads set status='declined', decided_at=now(),
    a_cleared_at=case when user_a=actor then now() else a_cleared_at end, b_cleared_at=case when user_b=actor then now() else b_cleared_at end where id=thread.id;
  return 'declined';
end;$$;
revoke all on function public.respond_direct_request(uuid,boolean) from public,anon;
grant execute on function public.respond_direct_request(uuid,boolean) to authenticated;

-- Reading ------------------------------------------------------------------------------------------------------------------------
create function public.get_direct_messages(p_thread uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if not exists(select 1 from public.direct_threads where id=p_thread and actor in (user_a,user_b)) then raise exception 'Conversation not found.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'body',m.body,'created_at',m.created_at,'sender_id',m.sender_id,'sender_name',p.display_name) order by m.created_at)
    from public.direct_messages m join public.profiles p on p.id=m.sender_id where m.thread_id=p_thread),'[]'::jsonb);
end;$$;
revoke all on function public.get_direct_messages(uuid) from public,anon;
grant execute on function public.get_direct_messages(uuid) to authenticated;

create function public.mark_direct_read(p_thread uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  update public.direct_threads set a_last_read_at=case when user_a=actor then now() else a_last_read_at end, b_last_read_at=case when user_b=actor then now() else b_last_read_at end
    where id=p_thread and actor in (user_a,user_b);
end;$$;
revoke all on function public.mark_direct_read(uuid) from public,anon;
grant execute on function public.mark_direct_read(uuid) to authenticated;

create function public.clear_direct_thread(p_thread uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  update public.direct_threads set a_cleared_at=case when user_a=actor then now() else a_cleared_at end, b_cleared_at=case when user_b=actor then now() else b_cleared_at end
    where id=p_thread and actor in (user_a,user_b);
end;$$;
revoke all on function public.clear_direct_thread(uuid) from public,anon;
grant execute on function public.clear_direct_thread(uuid) to authenticated;

-- The inbox rows for direct conversations (the app merges them with the item conversations). A conversation that was cleared comes back when something new arrives.
create function public.list_direct_threads() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'kind','direct','status',t.status,'incoming',t.initiator_id<>auth.uid(),
    'counterparty_id',o.id,'counterparty_name',o.display_name,'counterparty_slug',case when o.deleted_at is null and o.banned_at is null then o.slug else null end,'counterparty_avatar_path',case when o.deleted_at is null then o.avatar_path else null end,
    'last_message_at',coalesce(lm.created_at,t.created_at),'last_message_body',lm.body,
    'unread',lm.created_at is not null and lm.sender_id<>auth.uid() and lm.created_at>coalesce(case when t.user_a=auth.uid() then t.a_last_read_at else t.b_last_read_at end,'-infinity'::timestamptz)
  ) order by coalesce(lm.created_at,t.created_at) desc),'[]'::jsonb)
  from public.direct_threads t
  join public.profiles o on o.id=case when t.user_a=auth.uid() then t.user_b else t.user_a end
  left join lateral (select body,created_at,sender_id from public.direct_messages where thread_id=t.id order by created_at desc limit 1) lm on true
  where auth.uid() in (t.user_a,t.user_b)
    and coalesce(lm.created_at,t.created_at) > coalesce(case when t.user_a=auth.uid() then t.a_cleared_at else t.b_cleared_at end,'-infinity'::timestamptz);
$$;
revoke all on function public.list_direct_threads() from public,anon;
grant execute on function public.list_direct_threads() to authenticated;

-- Who may start a conversation with me ------------------------------------------------------------------------------------------
create function public.set_dm_setting(p_setting text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_setting not in ('everyone','traded','nobody') then raise exception 'Choose who can message you.'; end if;
  update public.profiles set dm_setting=p_setting where id=auth.uid();
end;$$;
revoke all on function public.set_dm_setting(text) from public,anon;
grant execute on function public.set_dm_setting(text) to authenticated;

-- The bell and the Messages badge: an unread direct message (or a request waiting for an answer) is a "message" alert, like an item message ------------------
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.my_notifications()'::regprocedure) into def;
  patched:=replace(def,'select ''partial_offered'', ''buyer'', p.id,',
    'select ''message'', ''buyer'', null::uuid, null::uuid, ''Direct message'','
    ||' case when t.status=''pending'' then o.display_name||'' sent you a message request'' else ''New message from ''||o.display_name end, lm.created_at, t.id, null::timestamptz'
    ||' from public.direct_threads t join public.profiles o on o.id=case when t.user_a=auth.uid() then t.user_b else t.user_a end'
    ||' join lateral (select created_at,sender_id from public.direct_messages where thread_id=t.id order by created_at desc limit 1) lm on true'
    ||' where auth.uid() in (t.user_a,t.user_b) and t.status<>''declined'' and lm.sender_id<>auth.uid()'
    ||' and lm.created_at>coalesce(case when t.user_a=auth.uid() then t.a_last_read_at else t.b_last_read_at end,''-infinity''::timestamptz)'
    ||' and lm.created_at>coalesce(case when t.user_a=auth.uid() then t.a_cleared_at else t.b_cleared_at end,''-infinity''::timestamptz)'
    ||' union all select ''partial_offered'', ''buyer'', p.id,');
  if patched=def then raise exception 'my_notifications did not contain the expected branch'; end if;
  execute patched;
end;
$patch$;

-- A report about a person also shows the operator what that person sent the reporter in direct messages (the reporter chose to share it) ------------------------
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.admin_list_reports(text)'::regprocedure) into def;
  patched:=replace(def,'''message'',case when r.target_type=''message''',
    '''direct_messages'',case when r.target_type=''user'' then (select jsonb_agg(jsonb_build_object(''from'',case when dm.sender_id=r.reporter_id then ''reporter'' else ''reported'' end,''body'',dm.body,''sent_at'',dm.created_at) order by dm.created_at)'
    ||' from (select m.* from public.direct_messages m join public.direct_threads dt on dt.id=m.thread_id'
    ||' where dt.user_a=least(r.reporter_id,r.target_id) and dt.user_b=greatest(r.reporter_id,r.target_id) order by m.created_at desc limit 20) dm) else null end,'
    ||'''message'',case when r.target_type=''message''');
  if patched=def then raise exception 'admin_list_reports did not contain the expected message branch'; end if;
  execute patched;
end;
$patch$;

commit;
