-- Trusted dealers and the DM.
--  * While a dealer is in the program Credabilia answers their buyers, so a dealer cannot send in a conversation where they are the seller.
--    They can read it and, from the message screen, switch to a regular seller account and carry on the conversation themselves.
--  * Nothing about an account changes while any order is open: that covers switching to a regular account AND deleting the account.
--  * When a dealer switches, every operator gets a push, so a real handoff can be told from someone going around the program.
--  * A dealer who has left no longer counts in the operator's "dealer messages waiting" list or bell.

-- 1. One definition of "open orders" for everything on this page.
create function public.has_open_orders(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.purchases p
                 where (p.seller_id=p_user or p.buyer_id=p_user) and p.escrow_status='held' and not coalesce(p.test_order,false))
      or exists(select 1 from public.refund_requests r
                 where (r.buyer_id=p_user or r.seller_id=p_user) and r.status not in ('refunded','denied'))
      or exists(select 1 from public.availability_requests a
                 where (a.buyer_id=p_user or a.seller_id=p_user) and a.status in ('pending','confirmed') and a.expires_at>now());
$$;
revoke all on function public.has_open_orders(uuid) from public,anon,authenticated;

-- 2. Switching to a regular account waits for open orders, and tells the operators when it happens.
create or replace function public.my_dealer_leave() returns void
language plpgsql security definer set search_path='' as $$
declare dealer_label text; op record;
begin
  if auth.uid() is null or not public.is_trusted_dealer(auth.uid()) then raise exception 'Only a Trusted dealer can do this.' using errcode='42501'; end if;
  if public.has_open_orders(auth.uid()) then
    raise exception 'Please wait until your open orders are complete before switching. You can switch as soon as they are.';
  end if;
  select business_name into dealer_label from public.dealer_profiles where user_id=auth.uid();
  update public.dealer_profiles set active=false where user_id=auth.uid();
  update public.dealer_upload_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=auth.uid();
  update public.dealer_payout_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=auth.uid();
  begin
    for op in select user_id from public.operators loop
      perform public.notify_push(op.user_id, 'Dealer switched to a regular account', coalesce(dealer_label,'A dealer')||' left the Trusted dealer program and now answers buyers themselves. Open Admin, Dealers to look.', '/account/admin');
    end loop;
  exception when others then null;
  end;
end;$$;

-- 3. Deleting an account waits for open orders too (it already waited for active listings and open refunds).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if exists(select 1 from public.listings where seller_id=actor and status='active') then
    raise exception 'Please remove or sell your active listings before deleting your account.';
  end if;
  if public.has_open_orders(actor) then
    raise exception 'Please wait until your open orders are complete before deleting your account.';
  end if;
  update public.profiles set display_name='Deleted user', shipping_address=null, deleted_at=now() where id=actor;
end;$$;

-- 4. send_message: a Trusted dealer cannot reply as the seller. (Everything else in the function is unchanged.)
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.send_message(uuid,text)'::regprocedure) into def;
  patched:=replace(def,$a$  recipient:=case when conv.buyer_id=actor then conv.seller_id else conv.buyer_id end;$a$,
$b$  if conv.seller_id=actor and public.is_trusted_dealer(actor) then
    raise exception 'Credabilia answers buyers for you while you are a Trusted dealer. Switch to a regular seller account to answer them yourself.';
  end if;
  recipient:=case when conv.buyer_id=actor then conv.seller_id else conv.buyer_id end;$b$);
  if patched=def then raise exception 'send_message did not contain the expected text'; end if;
  execute patched;
end $$;

-- 5. Only dealers still in the program count as "waiting for an answer".
create or replace function public.admin_dealer_messages() returns jsonb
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
  join public.dealer_profiles d on d.user_id=c.seller_id and d.active
  join public.listings l on l.id=c.listing_id
  join public.profiles bp on bp.id=c.buyer_id
  join lateral (select sender_id,body,created_at from public.messages where conversation_id=c.id order by created_at desc limit 1) lm on true
  where lm.sender_id=c.buyer_id), '[]'::jsonb);
end;$$;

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
      from public.conversations c join public.dealer_profiles d on d.user_id=c.seller_id and d.active
      join lateral (select sender_id,created_at from public.messages where conversation_id=c.id order by created_at desc limit 1) lm on true
      where public.is_operator() and lm.sender_id=c.buyer_id
      having count(*)>0) b),'[]'::jsonb);
$$;
