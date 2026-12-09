-- Trusted dealers: memorabilia dealers without a website who send us their inventory and let us list it for them.
--  * dealer_profiles   one row per dealer account (an ordinary member account plus this row). Created only by an operator, through the dealer-admin function.
--  * dealer_upload_links  the personal upload link in a dealer's email. Only a hash of the token is stored. The link can attach files to the dealer's
--                         account and nothing else: it signs nobody in and reads nothing.
--  * dealer_uploads    the files a dealer sent, waiting for an operator to turn them into listings.
--  * The selling fee on a dealer's sale is the dealer's own rate (15% by default, nothing added), decided in finalize_checkout_session like every other fee.
--  * Listings from a dealer carry trusted_dealer=true in the browse payload so the page can show the badge.
-- Nothing here is readable by anon or authenticated directly. Operators go through the admin_* functions; the upload page goes through the dealer-upload function,
-- which uses the service role.
begin;

create table public.dealer_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  business_name text not null check (char_length(business_name) between 2 and 120),
  contact_email text not null check (char_length(contact_email) between 3 and 254),
  contact_phone text check (contact_phone is null or char_length(contact_phone) <= 40),
  notes text not null default '' check (char_length(notes) <= 2000),
  fee_bps integer not null default 1500 check (fee_bps between 0 and 5000),
  active boolean not null default true,
  agreement_accepted_at timestamptz,
  welcomed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.dealer_upload_links (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz
);
create index dealer_upload_links_dealer on public.dealer_upload_links(dealer_id);

-- A separate link, made by an operator, that signs the dealer in once and opens the payout (Stripe) setup. It stops working after 10 hours,
-- after a handful of uses, or as soon as the dealer has finished the Stripe form. Only its hash is stored.
create table public.dealer_payout_links (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  use_count integer not null default 0,
  last_used_at timestamptz
);
create index dealer_payout_links_dealer on public.dealer_payout_links(dealer_id);

create table public.dealer_uploads (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  link_id uuid references public.dealer_upload_links(id) on delete set null,
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  status text not null default 'new' check (status in ('new','imported','skipped')),
  created_at timestamptz not null default now()
);
create index dealer_uploads_dealer on public.dealer_uploads(dealer_id, created_at desc);

alter table public.dealer_profiles enable row level security;
alter table public.dealer_upload_links enable row level security;
alter table public.dealer_uploads enable row level security;
alter table public.dealer_payout_links enable row level security;
revoke all on public.dealer_profiles, public.dealer_upload_links, public.dealer_uploads, public.dealer_payout_links from public,anon,authenticated;

-- Private bucket for what dealers send: photos, spreadsheets, PDFs. No storage policies, so only the service role (the dealer-upload function) can touch it.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('dealer-uploads','dealer-uploads',false,26214400,array[
  'image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf','text/csv','text/plain',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- The dealer's selling fee. Null for anyone who is not an active dealer, so every other seller keeps the normal fee.
create function public.dealer_fee_cents(p_seller uuid, p_price_cents bigint) returns bigint
language sql stable security definer set search_path='' as $$
  select round(p_price_cents * d.fee_bps / 10000.0)::bigint from public.dealer_profiles d where d.user_id=p_seller and d.active;
$$;
revoke all on function public.dealer_fee_cents(uuid,bigint) from public,anon,authenticated;
grant execute on function public.dealer_fee_cents(uuid,bigint) to service_role;

create function public.is_trusted_dealer(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.dealer_profiles where user_id=p_user and active);
$$;
revoke all on function public.is_trusted_dealer(uuid) from public,anon,authenticated;
grant execute on function public.is_trusted_dealer(uuid) to service_role;

do $patch$
declare r record; def text; patched integer:=0;
begin
  -- 1. The one place a purchase's fee is decided: a dealer's sale uses the dealer's rate.
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='finalize_checkout_session' loop
    def:=pg_get_functiondef(r.oid);
    if position('fee:=case when waived then public.payment_processing_cents(target.price_cents) else public.platform_fee_cents(target.price_cents) end;' in def)=0 then
      raise exception 'finalize_checkout_session: the fee line was not found'; end if;
    def:=replace(def,'fee:=case when waived then public.payment_processing_cents(target.price_cents) else public.platform_fee_cents(target.price_cents) end;',
      'fee:=case when waived then public.payment_processing_cents(target.price_cents) else public.platform_fee_cents(target.price_cents) end;'||chr(10)||
      '  if public.dealer_fee_cents(target.seller_id,target.price_cents) is not null then fee:=public.dealer_fee_cents(target.seller_id,target.price_cents); end if;');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'finalize_checkout_session was not found'; end if;

  -- 2. The browse payload says whether a listing's seller is a trusted dealer.
  patched:=0;
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='browse_listings_with_certificates' loop
    def:=pg_get_functiondef(r.oid);
    if position('''king_collection'',exists(' in def)=0 then raise exception 'browse_listings_with_certificates: the king_collection line was not found'; end if;
    def:=replace(def,'''king_collection'',exists(','''trusted_dealer'',public.is_trusted_dealer(l.seller_id),'||chr(10)||'  ''king_collection'',exists(');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'browse_listings_with_certificates was not found'; end if;
end;$patch$;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- Service-role functions (called by the dealer-admin and dealer-upload edge functions only).
-- Also gives the account its public name (the business name) and, if it only has the automatic member-xxxxxx address, a store page address made from it, so the dealer's items link to a real profile.
create function public.create_dealer(p_user uuid, p_business_name text, p_email text, p_phone text default null, p_fee_bps integer default 1500) returns jsonb
language plpgsql security definer set search_path='' as $$
declare base text; candidate text; tries integer:=0;
begin
  if not exists(select 1 from public.profiles where id=p_user) then raise exception 'That account has no profile yet.'; end if;
  insert into public.dealer_profiles(user_id,business_name,contact_email,contact_phone,fee_bps)
    values(p_user,btrim(p_business_name),lower(btrim(p_email)),nullif(btrim(coalesce(p_phone,'')),''),p_fee_bps)
    on conflict (user_id) do update set business_name=excluded.business_name,contact_email=excluded.contact_email,contact_phone=excluded.contact_phone,active=true;
  update public.profiles set display_name=left(btrim(p_business_name),100) where id=p_user;
  if coalesce((select slug from public.profiles where id=p_user),'member-000000') ~ '^member-[0-9a-f]{6}$' then
    base:=btrim(regexp_replace(lower(btrim(p_business_name)),'[^a-z0-9]+','-','g'),'-');
    base:=btrim(left(base,24),'-');
    if char_length(base)<3 then base:='dealer-'||substr(replace(p_user::text,'-',''),1,6); end if;
    perform set_config('request.jwt.claim.sub',p_user::text,true);
    loop
      candidate:=case when tries=0 then base else base||'-'||(tries+1) end;
      begin perform public.update_store_slug(candidate); exit;
      exception when others then tries:=tries+1; if tries>20 then exit; end if; end;
    end loop;
    perform set_config('request.jwt.claim.sub','',true);
  end if;
  return jsonb_build_object('dealer_id',p_user,'slug',(select slug from public.profiles where id=p_user));
end;$$;

create function public.find_user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path='' as $$
  select id from auth.users where lower(email)=lower(btrim(p_email)) limit 1;
$$;

-- One live link per dealer: issuing a new one cancels the old one, so a lost or forwarded email is fixed by sending a new link.
create function public.issue_dealer_link(p_dealer uuid, p_token_hash text, p_days integer default 365) returns jsonb
language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
  if not exists(select 1 from public.dealer_profiles where user_id=p_dealer and active) then raise exception 'No active dealer with that id.'; end if;
  update public.dealer_upload_links set revoked_at=now() where dealer_id=p_dealer and revoked_at is null;
  insert into public.dealer_upload_links(dealer_id,token_hash,expires_at) values(p_dealer,p_token_hash,now()+make_interval(days=>greatest(1,least(p_days,730))))
    returning id into new_id;
  return jsonb_build_object('link_id',new_id);
end;$$;

-- Checks a link and returns who it belongs to. welcome is true only the first time a dealer opens any link, so the page can show the congratulations once.
create function public.use_dealer_link(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_upload_links; dealer public.dealer_profiles; first_visit boolean;
begin
  select * into link from public.dealer_upload_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  first_visit:=dealer.welcomed_at is null;
  update public.dealer_upload_links set last_used_at=now() where id=link.id;
  if first_visit then update public.dealer_profiles set welcomed_at=now() where user_id=dealer.user_id; end if;
  return jsonb_build_object('link_id',link.id,'dealer_id',dealer.user_id,'business_name',dealer.business_name,'welcome',first_visit,
    'payouts_ready',exists(select 1 from public.stripe_accounts where user_id=dealer.user_id and charges_enabled),
    'uploads_today',(select count(*) from public.dealer_uploads where dealer_id=dealer.user_id and created_at>now()-interval '24 hours'));
end;$$;

create function public.record_dealer_upload(p_link_id uuid, p_path text, p_name text, p_mime text, p_size bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_upload_links; new_id uuid;
begin
  select * into link from public.dealer_upload_links where id=p_link_id and revoked_at is null and expires_at>now();
  if not found then raise exception 'This upload link is no longer active.'; end if;
  if (select count(*) from public.dealer_uploads where dealer_id=link.dealer_id and created_at>now()-interval '24 hours')>=400 then
    raise exception 'That is a lot of files for one day. Please contact us and we will help.'; end if;
  insert into public.dealer_uploads(dealer_id,link_id,storage_path,file_name,mime_type,size_bytes)
    values(link.dealer_id,link.id,p_path,left(p_name,200),p_mime,p_size) returning id into new_id;
  return jsonb_build_object('id',new_id);
end;$$;

-- Operator makes a payout link: one live link per dealer, good for p_hours (default 10).
create function public.issue_dealer_payout_link(p_dealer uuid, p_token_hash text, p_hours integer default 10) returns jsonb
language plpgsql security definer set search_path='' as $$
declare new_id uuid; ends timestamptz;
begin
  if not exists(select 1 from public.dealer_profiles where user_id=p_dealer and active) then raise exception 'No active dealer with that id.'; end if;
  if exists(select 1 from public.stripe_accounts where user_id=p_dealer and details_submitted) then raise exception 'This dealer has already finished payout setup.'; end if;
  update public.dealer_payout_links set revoked_at=now() where dealer_id=p_dealer and revoked_at is null;
  ends:=now()+make_interval(hours=>greatest(1,least(p_hours,72)));
  insert into public.dealer_payout_links(dealer_id,token_hash,expires_at) values(p_dealer,p_token_hash,ends) returning id into new_id;
  return jsonb_build_object('link_id',new_id,'expires_at',ends);
end;$$;

-- Checks a payout link. Valid until it expires, is replaced, is used 10 times, or the dealer has finished the Stripe form (then it is closed and says so).
create function public.use_dealer_payout_link(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_payout_links; dealer public.dealer_profiles; address text;
begin
  select * into link from public.dealer_payout_links where token_hash=p_token_hash and revoked_at is null and expires_at>now() and use_count<10;
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  if exists(select 1 from public.stripe_accounts where user_id=dealer.user_id and details_submitted) then
    update public.dealer_payout_links set revoked_at=now() where id=link.id;
    return jsonb_build_object('done',true,'business_name',dealer.business_name);
  end if;
  select email into address from auth.users where id=dealer.user_id;
  if address is null then return null; end if;
  update public.dealer_payout_links set use_count=use_count+1,last_used_at=now() where id=link.id;
  return jsonb_build_object('done',false,'dealer_id',dealer.user_id,'business_name',dealer.business_name,'email',address);
end;$$;

revoke all on function public.find_user_id_by_email(text), public.create_dealer(uuid,text,text,text,integer), public.issue_dealer_link(uuid,text,integer), public.use_dealer_link(text),
  public.record_dealer_upload(uuid,text,text,text,bigint), public.issue_dealer_payout_link(uuid,text,integer), public.use_dealer_payout_link(text) from public,anon,authenticated;
grant execute on function public.find_user_id_by_email(text), public.create_dealer(uuid,text,text,text,integer), public.issue_dealer_link(uuid,text,integer), public.use_dealer_link(text),
  public.record_dealer_upload(uuid,text,text,text,bigint), public.issue_dealer_payout_link(uuid,text,integer), public.use_dealer_payout_link(text) to service_role;

-- ---------------------------------------------------------------------------------------------------------------------------------
-- Operator screens.
create function public.admin_dealers() returns jsonb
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
    'has_active_link',exists(select 1 from public.dealer_upload_links k where k.dealer_id=d.user_id and k.revoked_at is null and k.expires_at>now()),
    'payouts_ready',exists(select 1 from public.stripe_accounts a where a.user_id=d.user_id and a.charges_enabled),
    'payouts_submitted',exists(select 1 from public.stripe_accounts a where a.user_id=d.user_id and a.details_submitted),
    'has_payout_link',exists(select 1 from public.dealer_payout_links k where k.dealer_id=d.user_id and k.revoked_at is null and k.expires_at>now() and k.use_count<10)
  ) order by d.created_at desc) from public.dealer_profiles d join public.profiles p on p.id=d.user_id),'[]'::jsonb);
end;$$;

create function public.admin_dealer_uploads(p_dealer uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'file_name',u.file_name,'mime_type',u.mime_type,'size_bytes',u.size_bytes,
    'status',u.status,'created_at',u.created_at,'storage_path',u.storage_path) order by u.created_at desc)
    from public.dealer_uploads u where u.dealer_id=p_dealer),'[]'::jsonb);
end;$$;

create function public.admin_update_dealer(p_user uuid, p_business_name text, p_phone text, p_notes text, p_active boolean, p_fee_bps integer, p_agreement_accepted boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  update public.dealer_profiles set business_name=btrim(p_business_name),contact_phone=nullif(btrim(coalesce(p_phone,'')),''),notes=coalesce(p_notes,''),
    active=p_active,fee_bps=p_fee_bps,
    agreement_accepted_at=case when p_agreement_accepted then coalesce(agreement_accepted_at,now()) else null end
    where user_id=p_user;
  if not found then raise exception 'No dealer with that id.'; end if;
  update public.profiles set display_name=left(btrim(p_business_name),100) where id=p_user;
  if not p_active then
    update public.dealer_upload_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=p_user;
    update public.dealer_payout_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=p_user;
  end if;
end;$$;

create function public.admin_mark_dealer_uploads(p_ids uuid[], p_status text) returns integer
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  if p_status not in ('new','imported','skipped') then raise exception 'Unknown status.'; end if;
  update public.dealer_uploads set status=p_status where id=any(p_ids);
  get diagnostics changed=row_count;
  return changed;
end;$$;

revoke all on function public.admin_dealers(), public.admin_dealer_uploads(uuid), public.admin_update_dealer(uuid,text,text,text,boolean,integer,boolean),
  public.admin_mark_dealer_uploads(uuid[],text) from public,anon;
grant execute on function public.admin_dealers(), public.admin_dealer_uploads(uuid), public.admin_update_dealer(uuid,text,text,text,boolean,integer,boolean),
  public.admin_mark_dealer_uploads(uuid[],text) to authenticated;

commit;
