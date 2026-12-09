-- Dealer shipping. Two pieces:
--  1. The address a dealer ships from. It is the same saved address field every seller already has (profiles.shipping_address), which the label tool
--     reads as the ship-from address. A dealer gives it on the price page (items go live only once it is in), or on the Yes page if it is still
--     missing, or the operator types it in after a phone call.
--  2. The label. After a buyer pays, the operator buys the label on the dealer's behalf (Admin > Dealers) and the dealer gets a link to a page
--     showing it (Print or save), emailed by Klaviyo (event "Dealer Label Ready") and copyable by the operator to send by text.

-- Cleans and saves a ship-from address for a dealer. Internal: only the wrappers below call it.
create function public.save_dealer_ship_from(p_dealer uuid, p_address jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare dealer public.dealer_profiles; clean jsonb; k text;
begin
  select * into dealer from public.dealer_profiles where user_id=p_dealer;
  if not found then raise exception 'No dealer with that id.'; end if;
  if p_address is null or jsonb_typeof(p_address)<>'object' then raise exception 'Fill in the address.'; end if;
  clean:=jsonb_build_object(
    'name',left(btrim(coalesce(nullif(btrim(p_address->>'name'),''),dealer.business_name)),100),
    'street1',left(btrim(coalesce(p_address->>'street1','')),100),'street2',left(btrim(coalesce(p_address->>'street2','')),100),
    'city',left(btrim(coalesce(p_address->>'city','')),60),'state',upper(left(btrim(coalesce(p_address->>'state','')),30)),
    'zip',left(btrim(coalesce(p_address->>'zip','')),12),'country',upper(left(btrim(coalesce(nullif(btrim(p_address->>'country'),''),'US')),2)),
    'phone',left(btrim(coalesce(nullif(btrim(p_address->>'phone'),''),dealer.contact_phone,'')),30));
  foreach k in array array['name','street1','city','state','zip','country'] loop
    if clean->>k='' then raise exception 'Fill in all required address fields.'; end if;
  end loop;
  update public.profiles set shipping_address=clean where id=p_dealer;
end;$$;
revoke all on function public.save_dealer_ship_from(uuid,jsonb) from public,anon,authenticated;

create function public.dealer_set_ship_from_via_price_link(p_token_hash text, p_address jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links;
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found or not exists(select 1 from public.dealer_profiles where user_id=link.dealer_id and active) then raise exception 'This link has expired. Ask us for a new one.'; end if;
  perform public.save_dealer_ship_from(link.dealer_id,p_address);
end;$$;
create function public.dealer_set_ship_from_via_answer_link(p_token text, p_address jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare link public.dealer_answer_links;
begin
  select * into link from public.dealer_answer_links where token=p_token;
  if not found or not exists(select 1 from public.dealer_profiles where user_id=link.dealer_id and active) then raise exception 'This link is not valid.'; end if;
  perform public.save_dealer_ship_from(link.dealer_id,p_address);
end;$$;
create function public.admin_set_dealer_ship_from(p_dealer uuid, p_address jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  perform public.save_dealer_ship_from(p_dealer,p_address);
end;$$;
revoke all on function public.dealer_set_ship_from_via_price_link(text,jsonb), public.dealer_set_ship_from_via_answer_link(text,jsonb) from public,anon,authenticated;
grant execute on function public.dealer_set_ship_from_via_price_link(text,jsonb), public.dealer_set_ship_from_via_answer_link(text,jsonb) to service_role;
revoke all on function public.admin_set_dealer_ship_from(uuid,jsonb) from public,anon;
grant execute on function public.admin_set_dealer_ship_from(uuid,jsonb) to authenticated;

-- The price page now shows the saved ship-from address (so the dealer can check it) and refuses to put an item live without one.
create or replace function public.use_dealer_price_link(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links; dealer public.dealer_profiles;
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  update public.dealer_price_links set last_used_at=now() where id=link.id;
  return jsonb_build_object('dealer_id',dealer.user_id,'business_name',dealer.business_name,'fee_bps',dealer.fee_bps,
    'payouts_ready',exists(select 1 from public.stripe_accounts where user_id=dealer.user_id and charges_enabled),
    'ship_from',(select shipping_address from public.profiles where id=dealer.user_id),
    'phone',dealer.contact_phone,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'description',l.description,
        'suggested_cents',case when l.price_cents>100 then l.price_cents end,
        'photo_path',(select m.path from public.listing_media m where m.listing_id=l.id and m.kind='item' order by m.position limit 1)) order by l.created_at)
      from public.listings l where l.seller_id=dealer.user_id and l.status='draft'),'[]'::jsonb));
end;$$;

create or replace function public.dealer_price_item(p_token_hash text, p_listing uuid, p_action text, p_price_cents bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links; remaining integer;
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then raise exception 'This link has expired. Ask us for a new one.'; end if;
  if not exists(select 1 from public.dealer_profiles where user_id=link.dealer_id and active) then raise exception 'This link has expired. Ask us for a new one.'; end if;
  if not exists(select 1 from public.listings where id=p_listing and seller_id=link.dealer_id and status='draft') then raise exception 'That item is no longer waiting for a price.'; end if;
  if p_action='price' then
    if p_price_cents is null or p_price_cents<500 or p_price_cents>100000000 then raise exception 'Enter a price between $5 and $1,000,000.'; end if;
    if (select shipping_address from public.profiles where id=link.dealer_id) is null then raise exception 'Add the address you ship from first.'; end if;
    update public.listings set price_cents=p_price_cents,status='active' where id=p_listing;
  elsif p_action='pass' then
    update public.listings set status='archived' where id=p_listing;
  else raise exception 'Unknown answer.'; end if;
  select count(*) into remaining from public.listings where seller_id=link.dealer_id and status='draft';
  return jsonb_build_object('ok',true,'remaining',remaining);
end;$$;

-- The Yes page also says whether the ship-from address is missing, so it can ask for it after the answer.
create or replace function public.use_dealer_answer_link(p_token text, p_available boolean default null) returns jsonb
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
    'needs_ship_from',(select shipping_address is null from public.profiles where id=dealer.user_id),'phone',dealer.contact_phone,
    'photo_path',(select m.path from public.listing_media m where m.listing_id=item.id and m.kind='item' order by m.position limit 1));
end;$$;

-- Labels. The token is stored as-is (like the buy-request answer link) so the operator can copy the same link again to send by text.
-- It opens one page, for one order, and shows the label and tracking. It can do nothing else. It lasts 30 days.
create table public.dealer_label_links (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null unique references public.purchases(id) on delete cascade,
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  token text not null unique check (char_length(token) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  last_used_at timestamptz
);
alter table public.dealer_label_links enable row level security;
revoke all on public.dealer_label_links from public,anon,authenticated;

create function public.issue_dealer_label_link(p_purchase uuid, p_notify boolean default true) returns jsonb
language plpgsql security definer set search_path='' as $$
declare purchase public.purchases; dealer public.dealer_profiles; item public.listings; link public.dealer_label_links; tok text; email text;
begin
  select * into purchase from public.purchases where id=p_purchase;
  if not found then raise exception 'Sale not found.'; end if;
  select * into dealer from public.dealer_profiles where user_id=purchase.seller_id and active;
  if not found then raise exception 'That sale is not from a Trusted dealer.'; end if;
  if purchase.label_url is null then raise exception 'Buy the label first.'; end if;
  select * into link from public.dealer_label_links where purchase_id=p_purchase;
  if found then
    update public.dealer_label_links set expires_at=now()+interval '30 days' where id=link.id;
    tok:=link.token;
  else
    tok:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
    insert into public.dealer_label_links(purchase_id,dealer_id,token) values(p_purchase,dealer.user_id,tok);
  end if;
  if p_notify then
    select * into item from public.listings where id=purchase.listing_id;
    email:=coalesce(nullif(btrim(dealer.contact_email),''),(select u.email from auth.users u where u.id=dealer.user_id));
    perform public.notify_klaviyo(email,'Dealer Label Ready',jsonb_build_object(
      'listing_id',item.id,'title',item.title,'price_cents',purchase.price_cents,'business_name',dealer.business_name,
      'label_page_url','https://credabilia.com/dealer/label/'||tok,'tracking_number',coalesce(purchase.tracking_number,'')));
  end if;
  return jsonb_build_object('token',tok,'label_page_url','https://credabilia.com/dealer/label/'||tok);
end;$$;
revoke all on function public.issue_dealer_label_link(uuid,boolean) from public,anon,authenticated;
grant execute on function public.issue_dealer_label_link(uuid,boolean) to service_role;

create function public.use_dealer_label_link(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_label_links; purchase public.purchases; item public.listings; dealer public.dealer_profiles;
begin
  select * into link from public.dealer_label_links where token=p_token and expires_at>now();
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  update public.dealer_label_links set last_used_at=now() where id=link.id;
  select * into purchase from public.purchases where id=link.purchase_id;
  select * into item from public.listings where id=purchase.listing_id;
  return jsonb_build_object('business_name',dealer.business_name,'title',item.title,'label_url',purchase.label_url,'tracking_number',purchase.tracking_number,
    'tracking_url',purchase.tracking_url,'carrier',purchase.shipping_provider,'service',coalesce(purchase.shipping_service_name,purchase.shipping_service),
    'delivered',purchase.delivered_at is not null,
    'photo_path',(select m.path from public.listing_media m where m.listing_id=item.id and m.kind='item' order by m.position limit 1));
end;$$;
revoke all on function public.use_dealer_label_link(text) from public,anon,authenticated;
grant execute on function public.use_dealer_label_link(text) to service_role;

-- Operator list: paid dealer orders that need a label, and ones already shipped in the last 30 days.
create function public.admin_dealer_sales() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('purchase_id',p.id,'title',l.title,'price_cents',p.price_cents,'business_name',d.business_name,'dealer_id',d.user_id,
      'contact_phone',d.contact_phone,'created_at',p.created_at,'shipped_at',p.shipped_at,'tracking_number',p.tracking_number,
      'has_ship_from',(select shipping_address is not null from public.profiles where id=d.user_id),
      'has_label_link',exists(select 1 from public.dealer_label_links k where k.purchase_id=p.id),
      'service',coalesce(p.shipping_service_name,p.shipping_service),'seller_pays_shipping',p.seller_pays_shipping,
      'refund_open',exists(select 1 from public.refund_requests r where r.purchase_id=p.id and r.status in ('pending','contested','partial_offered','return_required','accepted'))
    ) order by p.shipped_at is not null, p.created_at desc)
    from public.purchases p join public.dealer_profiles d on d.user_id=p.seller_id join public.listings l on l.id=p.listing_id
    where p.fulfillment_method='ship' and not coalesce(p.test_order,false) and p.escrow_status='held' and (p.shipped_at is null or p.shipped_at>now()-interval '30 days')),'[]'::jsonb);
end;$$;
revoke all on function public.admin_dealer_sales() from public,anon;
grant execute on function public.admin_dealer_sales() to authenticated;

-- The operator list also shows each dealer's ship-from address.
create or replace function public.admin_dealers() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'user_id',d.user_id,'business_name',d.business_name,'contact_email',d.contact_email,'contact_phone',d.contact_phone,'notes',d.notes,
    'fee_bps',d.fee_bps,'active',d.active,'agreement_accepted_at',d.agreement_accepted_at,'welcomed_at',d.welcomed_at,'created_at',d.created_at,
    'slug',p.slug,'ship_from',p.shipping_address,
    'new_uploads',(select count(*) from public.dealer_uploads u where u.dealer_id=d.user_id and u.status='new'),
    'last_upload_at',(select max(u.created_at) from public.dealer_uploads u where u.dealer_id=d.user_id),
    'live_listings',(select count(*) from public.listings l where l.seller_id=d.user_id and l.status='active'),
    'draft_listings',(select count(*) from public.listings l where l.seller_id=d.user_id and l.status='draft'),
    'has_active_link',exists(select 1 from public.dealer_upload_links k where k.dealer_id=d.user_id and k.revoked_at is null and k.expires_at>now()),
    'payouts_ready',exists(select 1 from public.stripe_accounts a where a.user_id=d.user_id and a.charges_enabled),
    'payouts_submitted',exists(select 1 from public.stripe_accounts a where a.user_id=d.user_id and a.details_submitted),
    'has_payout_link',exists(select 1 from public.dealer_payout_links k where k.dealer_id=d.user_id and k.revoked_at is null and k.expires_at>now() and k.use_count<10),
    'has_price_link',exists(select 1 from public.dealer_price_links k where k.dealer_id=d.user_id and k.revoked_at is null and k.expires_at>now())
  ) order by d.created_at desc) from public.dealer_profiles d join public.profiles p on p.id=d.user_id),'[]'::jsonb);
end;$$;
