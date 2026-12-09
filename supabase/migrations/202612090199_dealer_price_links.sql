-- Price link: after an operator turns a dealer's photos into draft listings, the dealer gets a short-lived link to a page where they set a price for each item
-- (or say it is not for sale). Setting a price makes the item live. Same rules as the other dealer links: only a hash is stored, one live link per dealer,
-- and the link can do exactly this and nothing else. A draft listing that carries a price above the $1 placeholder is shown to the dealer as the suggested price.
create table public.dealer_price_links (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz
);
create index dealer_price_links_dealer on public.dealer_price_links(dealer_id);
alter table public.dealer_price_links enable row level security;
revoke all on public.dealer_price_links from public,anon,authenticated;

create function public.issue_dealer_price_link(p_dealer uuid, p_token_hash text, p_days integer default 7) returns jsonb
language plpgsql security definer set search_path='' as $$
declare new_id uuid; waiting integer;
begin
  if not exists(select 1 from public.dealer_profiles where user_id=p_dealer and active) then raise exception 'No active dealer with that id.'; end if;
  select count(*) into waiting from public.listings where seller_id=p_dealer and status='draft';
  if waiting=0 then raise exception 'Nothing is waiting for a price. Make the draft listings first.'; end if;
  update public.dealer_price_links set revoked_at=now() where dealer_id=p_dealer and revoked_at is null;
  insert into public.dealer_price_links(dealer_id,token_hash,expires_at) values(p_dealer,p_token_hash,now()+make_interval(days=>greatest(1,least(p_days,30)))) returning id into new_id;
  return jsonb_build_object('link_id',new_id,'waiting',waiting);
end;$$;

create function public.use_dealer_price_link(p_token_hash text) returns jsonb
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
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'description',l.description,
        'suggested_cents',case when l.price_cents>100 then l.price_cents end,
        'photo_path',(select m.path from public.listing_media m where m.listing_id=l.id and m.kind='item' order by m.position limit 1)) order by l.created_at)
      from public.listings l where l.seller_id=dealer.user_id and l.status='draft'),'[]'::jsonb));
end;$$;

-- One answer per item. 'price' puts it live at that price; 'pass' takes it off the list (not for sale).
create function public.dealer_price_item(p_token_hash text, p_listing uuid, p_action text, p_price_cents bigint default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links; remaining integer;
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then raise exception 'This link has expired. Ask us for a new one.'; end if;
  if not exists(select 1 from public.dealer_profiles where user_id=link.dealer_id and active) then raise exception 'This link has expired. Ask us for a new one.'; end if;
  if not exists(select 1 from public.listings where id=p_listing and seller_id=link.dealer_id and status='draft') then raise exception 'That item is no longer waiting for a price.'; end if;
  if p_action='price' then
    if p_price_cents is null or p_price_cents<500 or p_price_cents>100000000 then raise exception 'Enter a price between $5 and $1,000,000.'; end if;
    update public.listings set price_cents=p_price_cents,status='active' where id=p_listing;
  elsif p_action='pass' then
    update public.listings set status='archived' where id=p_listing;
  else raise exception 'Unknown answer.'; end if;
  select count(*) into remaining from public.listings where seller_id=link.dealer_id and status='draft';
  return jsonb_build_object('ok',true,'remaining',remaining);
end;$$;

revoke all on function public.issue_dealer_price_link(uuid,text,integer), public.use_dealer_price_link(text), public.dealer_price_item(text,uuid,text,bigint) from public,anon,authenticated;
grant execute on function public.issue_dealer_price_link(uuid,text,integer), public.use_dealer_price_link(text), public.dealer_price_item(text,uuid,text,bigint) to service_role;

-- The operator list also shows how many drafts are waiting for a price and whether a price link is live.
create or replace function public.admin_dealers() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'user_id',d.user_id,'business_name',d.business_name,'contact_email',d.contact_email,'contact_phone',d.contact_phone,'notes',d.notes,
    'fee_bps',d.fee_bps,'active',d.active,'agreement_accepted_at',d.agreement_accepted_at,'welcomed_at',d.welcomed_at,'created_at',d.created_at,
    'slug',p.slug,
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
