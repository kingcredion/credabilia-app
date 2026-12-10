-- Buyer <-> dealer messages. A dealer has no app, so when a buyer messages a Trusted dealer's item:
--  * the dealer is not emailed or pushed (they could not answer from the app anyway),
--  * the operator gets "Admin Alert: Dealer Message" (email), a push, and a bell item "N dealer messages waiting",
--  * the operator answers from Admin > Dealers; the buyer sees it in the same conversation, from the dealer's side, starting
--    "Credabilia, on behalf of <business>:" so it is always clear who is speaking.

-- 1. send_message: for a dealer recipient, alert the operator instead of the dealer. (Everything else in the function is unchanged.)
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.send_message(uuid,text)'::regprocedure) into def;
  patched:=replace(def,'select display_name into sender_name from public.profiles where id=actor;',
'select display_name into sender_name from public.profiles where id=actor;
  if public.is_trusted_dealer(recipient) then
    declare op record; dealer_label text;
    begin
      select title into item_title from public.listings where id=conv.listing_id;
      select business_name into dealer_label from public.dealer_profiles where user_id=recipient;
      begin
        perform public.notify_operator_alert(''Admin Alert: Dealer Message'', jsonb_build_object(''listing_id'',conv.listing_id,''title'',item_title,''dealer'',dealer_label,
          ''buyer_name'',coalesce(sender_name,''A collector''),''message'',left(clean,300),''admin_url'',''https://credabilia.com/account/admin''));
        for op in select user_id from public.operators loop
          perform public.notify_push(op.user_id, ''Dealer message: ''||coalesce(dealer_label,''dealer''), coalesce(sender_name,''A buyer'')||'' asked about "''||coalesce(item_title,''an item'')||''". Open Admin, Dealers to answer.'', ''/account/admin'');
        end loop;
      exception when others then null;
      end;
    end;
    return jsonb_build_object(''id'',new_id,''body'',clean,''created_at'',new_created,''sender_id'',actor,''sender_name'',sender_name);
  end if;');
  if patched=def then raise exception 'send_message did not contain the expected text'; end if;
  execute patched;
end $$;

-- 2. The operator's list of dealer conversations where the buyer spoke last.
create function public.admin_dealer_messages() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'conversation_id',c.id,'listing_id',c.listing_id,'title',l.title,'dealer',d.business_name,'buyer_name',coalesce(bp.display_name,'A collector'),
    'last_message',lm.body,'at',lm.created_at,
    'thread',(select jsonb_agg(jsonb_build_object('from',case when m.sender_id=c.buyer_id then 'buyer' else 'dealer' end,'body',m.body,'at',m.created_at) order by m.created_at)
              from (select * from public.messages where conversation_id=c.id order by created_at desc limit 6) m)
  ) order by lm.created_at desc)
  from public.conversations c
  join public.dealer_profiles d on d.user_id=c.seller_id
  join public.listings l on l.id=c.listing_id
  join public.profiles bp on bp.id=c.buyer_id
  join lateral (select sender_id,body,created_at from public.messages where conversation_id=c.id order by created_at desc limit 1) lm on true
  where lm.sender_id=c.buyer_id), '[]'::jsonb);
end;$$;
revoke all on function public.admin_dealer_messages() from public, anon;
grant execute on function public.admin_dealer_messages() to authenticated;

-- 3. The operator answers on the dealer's behalf. The message sits on the dealer's side of the conversation; the buyer is told by push and the usual New Message email.
create function public.admin_dealer_reply(p_conversation uuid, p_body text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare conv public.conversations; dealer_label text; clean text; full_text text; new_id uuid; new_created timestamptz; item_title text;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  clean:=btrim(p_body);
  if clean='' or length(clean)>1800 then raise exception 'Write a message between 1 and 1800 characters.'; end if;
  select * into conv from public.conversations where id=p_conversation;
  if not found then raise exception 'Conversation not found.'; end if;
  select business_name into dealer_label from public.dealer_profiles where user_id=conv.seller_id;
  if dealer_label is null then raise exception 'That is not a dealer conversation.'; end if;
  full_text:='Credabilia, on behalf of '||dealer_label||': '||clean;
  insert into public.messages(conversation_id,sender_id,body) values(p_conversation,conv.seller_id,full_text) returning id,created_at into new_id,new_created;
  perform public.notify_push(conv.buyer_id, dealer_label||' replied', left(clean,120), '/?conversation='||p_conversation);
  select title into item_title from public.listings where id=conv.listing_id;
  perform public.notify_klaviyo_user(conv.buyer_id,'New Message',jsonb_build_object('listing_id',conv.listing_id,'title',item_title,'sender_name',dealer_label,
    'conversation_url','https://credabilia.com/?conversation='||p_conversation));
  return jsonb_build_object('id',new_id,'body',full_text,'created_at',new_created);
end;$$;
revoke all on function public.admin_dealer_reply(uuid,text) from public, anon;
grant execute on function public.admin_dealer_reply(uuid,text) to authenticated;

-- 4. The bell: orders waiting for a label (from before) plus messages waiting for an answer.
create or replace function public.my_dealer_alerts() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce((
    select jsonb_agg(jsonb_build_object('kind','admin_dealer_orders','role','operator','purchase_id',null,'listing_id',null,'title',null,'conversation_id',null,'expires_at',null,
      'at',a.at,'count',a.n,'message',a.n||' dealer order'||case when a.n=1 then '' else 's' end||' waiting for a label'))
    from (select count(*) n, max(p.created_at) at
      from public.purchases p join public.dealer_profiles d on d.user_id=p.seller_id
      where public.is_operator() and p.fulfillment_method='ship' and p.escrow_status='held' and p.shipped_at is null and not coalesce(p.test_order,false)
      having count(*)>0) a),'[]'::jsonb)
  ||
  coalesce((
    select jsonb_agg(jsonb_build_object('kind','admin_dealer_messages','role','operator','purchase_id',null,'listing_id',null,'title',null,'conversation_id',null,'expires_at',null,
      'at',b.at,'count',b.n,'message',b.n||' dealer message'||case when b.n=1 then '' else 's' end||' waiting for an answer'))
    from (select count(*) n, max(lm.created_at) at
      from public.conversations c join public.dealer_profiles d on d.user_id=c.seller_id
      join lateral (select sender_id,created_at from public.messages where conversation_id=c.id order by created_at desc limit 1) lm on true
      where public.is_operator() and lm.sender_id=c.buyer_id
      having count(*)>0) b),'[]'::jsonb);
$$;
