-- "Managed by Credabilia": a request from a signed-in account (/sell-for-me). It changes nothing on the account; an operator approves or declines it.

-- A buy request only counts as open while its item is still unsold. (A confirmed request stays on record after checkout until it expires,
-- which made a finished sale look open for up to two days.)
create or replace function public.has_open_orders(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.purchases p
                 where (p.seller_id=p_user or p.buyer_id=p_user) and p.escrow_status='held' and not coalesce(p.test_order,false))
      or exists(select 1 from public.refund_requests r
                 where (r.buyer_id=p_user or r.seller_id=p_user) and r.status not in ('refunded','denied'))
      or exists(select 1 from public.availability_requests a join public.listings l on l.id=a.listing_id
                 where (a.buyer_id=p_user or a.seller_id=p_user) and a.status in ('pending','confirmed') and a.expires_at>now()
                   and l.status in ('active','pending'));
$$;

create table public.handled_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  name text not null,
  email text not null,
  phone text,
  business_name text,
  items text not null,
  item_count text not null,
  status text not null default 'new' check (status in ('new','approved','declined')),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
-- Personal details: no direct access for anyone but the server. Everything goes through the three functions below.
alter table public.handled_requests enable row level security;
revoke all on public.handled_requests from public,anon,authenticated;
create unique index handled_requests_one_open on public.handled_requests(user_id) where status='new';

-- Signed-in accounts only. The email is the account's own, never typed. One request waits at a time: sending again updates it.
create function public.submit_handled_request(p_name text, p_phone text, p_business_name text, p_items text, p_item_count text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); v_name text:=btrim(coalesce(p_name,'')); v_email text; v_items text:=btrim(coalesce(p_items,'')); v_phone text; v_business text; op record;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select lower(email) into v_email from auth.users where id=actor;
  if v_email is null then raise exception 'Add an email address to your account first.'; end if;
  if char_length(v_name) not between 2 and 100 then raise exception 'Enter your name.'; end if;
  if char_length(v_items) not between 3 and 1000 then raise exception 'Tell us what you want to sell.'; end if;
  if p_item_count is null or p_item_count not in ('1-10','11-50','51-200','More than 200') then raise exception 'Choose about how many items.'; end if;
  v_phone:=nullif(left(btrim(coalesce(p_phone,'')),40),''); v_business:=nullif(left(btrim(coalesce(p_business_name,'')),120),'');
  update public.handled_requests set name=v_name, phone=v_phone, business_name=v_business, items=v_items, item_count=p_item_count where user_id=actor and status='new';
  if found then return; end if;
  insert into public.handled_requests(user_id,name,email,phone,business_name,items,item_count)
    values(actor,v_name,v_email,v_phone,v_business,v_items,p_item_count);
  begin
    for op in select user_id from public.operators loop
      perform public.notify_push(op.user_id,'New request: Managed by Credabilia',left(v_name,60)||' wants us to sell '||p_item_count||' items. Open Admin, Dealers.','/account/admin');
    end loop;
  exception when others then null;
  end;
end;$$;
revoke all on function public.submit_handled_request(text,text,text,text,text) from public,anon;
grant execute on function public.submit_handled_request(text,text,text,text,text) to authenticated;

create function public.admin_handled_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.handled_requests r where r.status='new'),'[]'::jsonb);
end;$$;
revoke all on function public.admin_handled_requests() from public,anon;
grant execute on function public.admin_handled_requests() to authenticated;

create function public.admin_close_handled_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  if p_status not in ('approved','declined') then raise exception 'Invalid request.'; end if;
  update public.handled_requests set status=p_status, handled_at=now() where id=p_id and status='new';
end;$$;
revoke all on function public.admin_close_handled_request(uuid,text) from public,anon;
grant execute on function public.admin_close_handled_request(uuid,text) to authenticated;

-- Turning an existing account into a handled one is a change to that account, so it waits for open orders like every other change.
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.create_dealer(uuid,text,text,text,integer)'::regprocedure) into def;
  patched:=replace(def,$a$  insert into public.dealer_profiles(user_id,business_name,contact_email,contact_phone,fee_bps)$a$,
$b$  if not public.is_trusted_dealer(p_user) and public.has_open_orders(p_user) then
    raise exception 'This account has open orders. Approve it once they are complete.';
  end if;
  insert into public.dealer_profiles(user_id,business_name,contact_email,contact_phone,fee_bps)$b$);
  if patched=def then raise exception 'create_dealer did not contain the expected text'; end if;
  execute patched;
end $$;

-- The program's public name is "Managed by Credabilia"; the one server message a signed-in seller can meet says so.
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.send_message(uuid,text)'::regprocedure) into def;
  patched:=replace(def,'while you are a Trusted dealer.','while your items are Managed by Credabilia.');
  if patched=def then raise exception 'send_message did not contain the expected text'; end if;
  execute patched;
end $$;

-- The other server messages that used the old name.
do $$
declare def text; patched text; target record;
begin
  for target in select * from (values
    ('public.issue_dealer_label_link(uuid,boolean)','That sale is not from a Trusted dealer.','That sale is not from a managed account.'),
    ('public.my_dealer_price_link(text)','Only a Trusted dealer can do this.','Only a managed account can do this.'),
    ('public.my_dealer_leave()','Only a Trusted dealer can do this.','Only a managed account can do this.'),
    ('public.my_dealer_leave()','left the Trusted dealer program','left Managed by Credabilia'),
    -- /sell-for-me is a page of ours, so no member can take it as their page address.
    ('public.update_store_slug(text)','''sell'',''item''','''sell'',''sell-for-me'',''item''')
  ) as t(fn,old,new) loop
    select pg_get_functiondef(target.fn::regprocedure) into def;
    patched:=replace(def,target.old,target.new);
    if patched=def then raise exception '% did not contain the expected text', target.fn; end if;
    execute patched;
  end loop;
end $$;
