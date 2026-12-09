-- Dealer buy requests. When a buyer asks to buy a Trusted dealer's item, the dealer gets ONE email (Klaviyo event "Dealer Buy Request") with a
-- Yes and a No link. The link opens a small page, no sign-in, where one tap answers "is it still available?". It can answer that one request and
-- nothing else. The operator is alerted (Admin Alert: Dealer Buy Request), alerted again if there is no answer after 6 hours, and the dealer is
-- reminded after 12 hours (the request expires after 24). The operator can also answer on the dealer's behalf (after a phone call), from Admin > Dealers.
--
-- The token is stored as-is, not hashed, because the reminder email has to contain the same link again. That is acceptable here: the table is
-- locked to the server role, a token is good for one yes/no on one request, and it dies when the request is answered or expires (24 hours).

create table public.dealer_answer_links (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.availability_requests(id) on delete cascade,
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  token text not null unique check (char_length(token) = 64),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  alerted_at timestamptz,
  reminded_at timestamptz
);
alter table public.dealer_answer_links enable row level security;
revoke all on public.dealer_answer_links from public,anon,authenticated;

-- Runs when a buy request is created. Only for active dealers; every other seller is untouched.
create function public.start_dealer_buy_request() returns trigger
language plpgsql security definer set search_path='' as $$
declare dealer public.dealer_profiles; item public.listings; tok text; buyer text; email text;
begin
  select * into dealer from public.dealer_profiles where user_id=new.seller_id and active;
  if not found then return null; end if;
  select * into item from public.listings where id=new.listing_id;
  tok:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
  insert into public.dealer_answer_links(request_id,dealer_id,token) values(new.id,dealer.user_id,tok);
  email:=coalesce(nullif(btrim(dealer.contact_email),''),(select u.email from auth.users u where u.id=dealer.user_id));
  perform public.notify_klaviyo(email,'Dealer Buy Request',jsonb_build_object(
    'listing_id',item.id,'title',item.title,'price_cents',item.price_cents,'business_name',dealer.business_name,
    'yes_url','https://credabilia.com/dealer/answer/'||tok||'?a=yes','no_url','https://credabilia.com/dealer/answer/'||tok||'?a=no',
    'expires_hours',24));
  select display_name into buyer from public.profiles where id=new.buyer_id;
  perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Dealer Buy Request',jsonb_build_object(
    'listing_id',item.id,'title',item.title,'price_cents',item.price_cents,'seller_name',dealer.business_name,'buyer_name',coalesce(buyer,'Collector')));
  return null;
end;$$;
revoke all on function public.start_dealer_buy_request() from public,anon,authenticated;
create trigger start_dealer_buy_request after insert on public.availability_requests
  for each row execute function public.start_dealer_buy_request();

-- A dealer gets the dedicated Yes/No email above, so the general "Buy Request Received" email would be a second, confusing message. Same function as the
-- live one; the only change is that email is skipped for an active dealer (push and text still go out).
create or replace function public.request_to_buy(p_listing_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); item public.listings; new_id uuid; new_expires timestamptz;
begin
  if actor is null then raise exception 'Sign in to buy this item' using errcode='42501'; end if;

  update public.checkout_sessions set status='expired' where listing_id=p_listing_id and status='pending' and expires_at<now();
  update public.availability_requests set status='expired' where listing_id=p_listing_id and status in ('pending','confirmed') and expires_at<now();
  update public.listings set status='active' where id=p_listing_id and status='pending'
    and not exists(select 1 from public.checkout_sessions where listing_id=p_listing_id and status='pending')
    and not exists(select 1 from public.availability_requests where listing_id=p_listing_id and status in ('pending','confirmed'));

  select * into item from public.listings where id=p_listing_id for update;
  if not found or item.status<>'active' then raise exception 'This item is not available to buy.'; end if;
  if item.listing_type='auction' then raise exception 'This item is up for auction — place a bid instead.'; end if;
  if item.seller_id=actor then raise exception 'You cannot buy your own listing.'; end if;

  new_expires:=now()+interval '24 hours';
  insert into public.availability_requests(listing_id,buyer_id,seller_id,status,expires_at)
    values(p_listing_id,actor,item.seller_id,'pending',new_expires)
    returning id into new_id;
  update public.listings set status='pending' where id=p_listing_id;

  perform public.notify_push(item.seller_id, 'Is "'||item.title||'" still available?', 'A buyer wants to purchase this item. Confirm or decline in your Sell dashboard.', '/?item='||p_listing_id);
  perform public.notify_sms(item.seller_id, 'Credabilia: A buyer wants to buy "'||item.title||'". Confirm in your Sell dashboard: https://credabilia.com/item/'||p_listing_id||'. Reply STOP to opt out.');
  if not public.is_trusted_dealer(item.seller_id) then
    perform public.notify_klaviyo((select email from auth.users where id=item.seller_id),'Buy Request Received',
      jsonb_build_object('listing_id',p_listing_id,'title',item.title,'price_cents',item.price_cents));
  end if;
  return jsonb_build_object('id',new_id,'listing_id',p_listing_id,'status','pending','expires_at',new_expires);
end;$$;

-- Answers a request as the dealer, reusing the normal respond_to_buy_request (so the buyer gets the same push, text and email as always).
-- A "no" from a dealer means it sold somewhere else, so the item is archived instead of going back on sale.
create function public.answer_as_dealer(p_request uuid, p_dealer uuid, p_available boolean) returns void
language plpgsql security definer set search_path='' as $$
declare previous text:=coalesce(current_setting('request.jwt.claim.sub',true),'');
begin
  perform set_config('request.jwt.claim.sub',p_dealer::text,true);
  perform public.respond_to_buy_request(p_request,p_available);
  perform set_config('request.jwt.claim.sub',previous,true);
  if not p_available then
    update public.listings set status='archived' where id=(select listing_id from public.availability_requests where id=p_request) and status='active';
  end if;
  update public.dealer_answer_links set used_at=now() where request_id=p_request and used_at is null;
end;$$;
revoke all on function public.answer_as_dealer(uuid,uuid,boolean) from public,anon,authenticated;

-- The page behind the email link. p_available null = just look; true/false = answer. Returns null for an unknown link.
create function public.use_dealer_answer_link(p_token text, p_available boolean default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_answer_links; req public.availability_requests; item public.listings; dealer public.dealer_profiles; state text;
begin
  select * into link from public.dealer_answer_links where token=p_token;
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  select * into req from public.availability_requests where id=link.request_id;
  select * into item from public.listings where id=req.listing_id;
  state:=case when req.status='pending' and req.expires_at>now() then 'open' when req.status='confirmed' then 'yes' when req.status='declined' then 'no' else 'expired' end;
  if p_available is not null and state='open' then
    perform public.answer_as_dealer(req.id,dealer.user_id,p_available);
    state:=case when p_available then 'yes' else 'no' end;
  end if;
  return jsonb_build_object('state',state,'title',item.title,'price_cents',item.price_cents,'business_name',dealer.business_name,'expires_at',req.expires_at,
    'photo_path',(select m.path from public.listing_media m where m.listing_id=item.id and m.kind='item' order by m.position limit 1));
end;$$;
revoke all on function public.use_dealer_answer_link(text,boolean) from public,anon,authenticated;
grant execute on function public.use_dealer_answer_link(text,boolean) to service_role;

-- Operator: dealer requests still waiting, and answering one on the dealer's behalf.
create function public.admin_dealer_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('request_id',r.id,'title',l.title,'price_cents',l.price_cents,'business_name',d.business_name,
      'contact_phone',d.contact_phone,'created_at',r.created_at,'expires_at',r.expires_at,'buyer_name',coalesce(p.display_name,'A collector')) order by r.created_at)
    from public.availability_requests r join public.dealer_profiles d on d.user_id=r.seller_id join public.listings l on l.id=r.listing_id
    left join public.profiles p on p.id=r.buyer_id where r.status='pending' and r.expires_at>now()),'[]'::jsonb);
end;$$;
revoke all on function public.admin_dealer_requests() from public,anon;
grant execute on function public.admin_dealer_requests() to authenticated;

create function public.admin_answer_dealer_request(p_request uuid, p_available boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare req public.availability_requests;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  select * into req from public.availability_requests where id=p_request;
  if not found or not public.is_trusted_dealer(req.seller_id) then raise exception 'That is not a dealer request.'; end if;
  perform public.answer_as_dealer(p_request,req.seller_id,p_available);
  return jsonb_build_object('ok',true,'status',case when p_available then 'confirmed' else 'declined' end);
end;$$;
revoke all on function public.admin_answer_dealer_request(uuid,boolean) from public,anon;
grant execute on function public.admin_answer_dealer_request(uuid,boolean) to authenticated;

-- Every 15 minutes: operator alert after 6 hours with no answer, dealer reminder after 12 hours. Each goes out once.
create function public.send_dealer_request_reminders() returns void
language plpgsql security definer set search_path='' as $$
declare r record; email text;
begin
  for r in select k.id link_id, k.token, k.alerted_at, k.reminded_at, q.created_at, q.expires_at, l.id listing_id, l.title, l.price_cents, d.business_name, d.contact_email, d.contact_phone, d.user_id
    from public.dealer_answer_links k join public.availability_requests q on q.id=k.request_id join public.listings l on l.id=q.listing_id
    join public.dealer_profiles d on d.user_id=k.dealer_id
    where k.used_at is null and q.status='pending' and q.expires_at>now() loop
    if r.alerted_at is null and r.created_at<now()-interval '6 hours' then
      update public.dealer_answer_links set alerted_at=now() where id=r.link_id;
      perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Dealer Not Answering',jsonb_build_object(
        'listing_id',r.listing_id,'title',r.title,'price_cents',r.price_cents,'seller_name',r.business_name,'phone',coalesce(r.contact_phone,''),'hours_waiting',6));
    end if;
    if r.reminded_at is null and r.created_at<now()-interval '12 hours' then
      update public.dealer_answer_links set reminded_at=now() where id=r.link_id;
      email:=coalesce(nullif(btrim(r.contact_email),''),(select u.email from auth.users u where u.id=r.user_id));
      perform public.notify_klaviyo(email,'Dealer Buy Request Reminder',jsonb_build_object(
        'listing_id',r.listing_id,'title',r.title,'price_cents',r.price_cents,'business_name',r.business_name,
        'yes_url','https://credabilia.com/dealer/answer/'||r.token||'?a=yes','no_url','https://credabilia.com/dealer/answer/'||r.token||'?a=no',
        'hours_left',greatest(1,ceil(extract(epoch from r.expires_at-now())/3600)::integer)));
    end if;
  end loop;
end;$$;
revoke all on function public.send_dealer_request_reminders() from public,anon,authenticated;

select cron.schedule('dealer-request-reminders','*/15 * * * *','select public.send_dealer_request_reminders();');
