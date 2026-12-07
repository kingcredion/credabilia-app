begin;

-- Rewards center ---------------------------------------------------------------------------------------------------------------------------------------------------
-- Step one of the Rewards tab: three one-time or milestone rewards, paid in Credion Coins (1 coin = $1 of checkout credit, see 202609300037_credion_coins.sql).
-- Audits keep their own path (XP, then the monthly top-10% pool in run_monthly_auditor_rewards) and are not touched here.
--   payout setup     1 coin   Stripe says the member can take payments
--   first listing    2 coins  a live listing with 3+ item photos, up to 7 days old, from a payout-ready seller
--   sale milestones  2 / 5 / 10 coins at the 1st / 5th / 25th completed sale (paid out, not a test order, $20+, to a different buyer each time)
-- Every reward is paid at most once per member (unique on user, kind, ref), and all non-audit rewards together stop at 20 coins a calendar month.
-- Each reward is worth less than the platform fee the qualifying activity already paid, and none of them can be cashed out: coins only discount checkout, up to 50% of an item's price.
-- Members claim by opening the Rewards tab (claim_rewards); nothing is paid by a trigger, so a reward can never fire inside someone else's transaction.

create table public.reward_grants(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('payout_setup','first_listing','sale_milestone')),
  ref text not null,
  amount_cents bigint not null check (amount_cents>0),
  created_at timestamptz not null default now(),
  unique(user_id,kind,ref)
);
create index reward_grants_user_month on public.reward_grants(user_id,created_at);
alter table public.reward_grants enable row level security;
revoke all on public.reward_grants from public,anon,authenticated;
grant select on public.reward_grants to authenticated;
create policy reward_grants_self on public.reward_grants for select to authenticated using (user_id=(select auth.uid()));

-- The numbers live in one place so the page and the payout can never disagree.
create function public.reward_amount_cents(p_kind text) returns bigint
language sql immutable set search_path='' as $$
  select case p_kind when 'payout_setup' then 100::bigint when 'first_listing' then 200::bigint end;
$$;
create function public.reward_milestones() returns table(n integer, amount_cents bigint)
language sql immutable set search_path='' as $$
  select * from (values (1,200::bigint),(5,500::bigint),(25,1000::bigint)) as t(n,amount_cents);
$$;
create function public.reward_monthly_cap_cents() returns bigint
language sql immutable set search_path='' as $$ select 2000::bigint; $$;
create function public.reward_reason(p_kind text, p_ref text) returns text
language sql immutable set search_path='' as $$
  select case p_kind
    when 'payout_setup' then 'Reward — finished payout setup'
    when 'first_listing' then 'Reward — first listing'
    when 'sale_milestone' then 'Reward — sale milestone ('||replace(p_ref,'sale-','')||')'
    else 'Reward' end;
$$;
revoke all on function public.reward_amount_cents(text), public.reward_milestones(), public.reward_monthly_cap_cents(), public.reward_reason(text,text) from public,anon,authenticated;

-- Completed sales that count toward milestones: paid out to the seller, a real order, $20 or more, and one per buyer.
create function public.reward_completed_sales(p_user uuid) returns integer
language sql stable security definer set search_path='' as $$
  select count(distinct pu.buyer_id)::integer from public.purchases pu
  where pu.seller_id=p_user and pu.escrow_status='released' and pu.funds_released_at is not null
    and not coalesce(pu.test_order,false) and pu.price_cents>=2000 and pu.buyer_id<>p_user;
$$;

-- Every reward the member has earned right now, whether or not it has been paid yet.
create function public.reward_candidates(p_user uuid) returns table(kind text, ref text, amount_cents bigint)
language sql stable security definer set search_path='' as $$
  with ready as (select exists(select 1 from public.stripe_accounts s where s.user_id=p_user and s.charges_enabled) as ok)
  select 'payout_setup'::text, 'once'::text, public.reward_amount_cents('payout_setup') from ready where ok
  union all
  select 'first_listing', 'once', public.reward_amount_cents('first_listing') from ready where ok
    and exists(select 1 from public.listings l
      where l.seller_id=p_user and l.status in ('active','pending','sold') and l.created_at<=now()-interval '7 days'
        and (select count(*) from public.listing_media m where m.listing_id=l.id and m.kind='item')>=3)
  union all
  select 'sale_milestone', 'sale-'||ms.n, ms.amount_cents from public.reward_milestones() ms
    where public.reward_completed_sales(p_user)>=ms.n;
$$;
revoke all on function public.reward_completed_sales(uuid), public.reward_candidates(uuid) from public,anon,authenticated;

-- Pay whatever the member has earned and not yet been paid, within the monthly cap. Safe to call as often as you like.
create function public.claim_rewards() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); me public.profiles; c record; gid uuid; month_total bigint; granted jsonb:='[]'::jsonb; cap bigint:=public.reward_monthly_cap_cents();
begin
  if actor is null then raise exception 'Sign in first.' using errcode='42501'; end if;
  select * into me from public.profiles where id=actor for update; -- one claim at a time per member, so the cap cannot be raced
  if not found or me.banned_at is not null or me.deleted_at is not null then return granted; end if;
  select coalesce(sum(amount_cents),0) into month_total from public.reward_grants where user_id=actor and created_at>=date_trunc('month',now());
  for c in select * from public.reward_candidates(actor) loop
    if exists(select 1 from public.reward_grants g where g.user_id=actor and g.kind=c.kind and g.ref=c.ref) then continue; end if;
    if month_total+c.amount_cents>cap then continue; end if; -- stays earned; it is paid next month
    gid:=null;
    insert into public.reward_grants(user_id,kind,ref,amount_cents) values(actor,c.kind,c.ref,c.amount_cents) on conflict do nothing returning id into gid;
    if gid is null then continue; end if;
    insert into public.credit_events(user_id,amount_cents,reason) values(actor,c.amount_cents,public.reward_reason(c.kind,c.ref));
    month_total:=month_total+c.amount_cents;
    granted:=granted||jsonb_build_array(jsonb_build_object('kind',c.kind,'ref',c.ref,'amount_cents',c.amount_cents,'reason',public.reward_reason(c.kind,c.ref)));
  end loop;
  return granted;
end;$$;
revoke all on function public.claim_rewards() from public,anon;
grant execute on function public.claim_rewards() to authenticated;

-- What the Rewards tab shows: the facts, not the wording.
create function public.my_rewards() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); payout_ready boolean; listing_state text:='none'; days_left integer:=null; sales integer; granted jsonb; history jsonb; month_total bigint;
begin
  if actor is null then raise exception 'Sign in first.' using errcode='42501'; end if;
  select exists(select 1 from public.stripe_accounts s where s.user_id=actor and s.charges_enabled) into payout_ready;

  if exists(select 1 from public.reward_grants g where g.user_id=actor and g.kind='first_listing') then listing_state:='paid';
  elsif exists(select 1 from public.reward_candidates(actor) c where c.kind='first_listing') then listing_state:='earned';
  else
    select min(greatest(1, ceil(extract(epoch from (l.created_at+interval '7 days'-now()))/86400)::integer)) into days_left
      from public.listings l
      where l.seller_id=actor and l.status in ('active','pending','sold') and l.created_at>now()-interval '7 days'
        and (select count(*) from public.listing_media m where m.listing_id=l.id and m.kind='item')>=3;
    if days_left is not null then listing_state:='waiting'; end if;
  end if;

  sales:=public.reward_completed_sales(actor);
  select coalesce(sum(amount_cents),0) into month_total from public.reward_grants where user_id=actor and created_at>=date_trunc('month',now());
  select coalesce(jsonb_agg(jsonb_build_object('kind',g.kind,'ref',g.ref,'amount_cents',g.amount_cents,'created_at',g.created_at) order by g.created_at),'[]'::jsonb)
    into granted from public.reward_grants g where g.user_id=actor;
  select coalesce(jsonb_agg(jsonb_build_object('amount_cents',h.amount_cents,'reason',h.reason,'created_at',h.created_at) order by h.created_at desc),'[]'::jsonb)
    into history from (select * from public.credit_events where user_id=actor order by created_at desc limit 20) h;

  return jsonb_build_object(
    'balance_cents',(select coalesce(sum(amount_cents),0) from public.credit_events where user_id=actor),
    'month_earned_cents',month_total,'month_cap_cents',public.reward_monthly_cap_cents(),
    'payout',jsonb_build_object('ready',payout_ready,'amount_cents',public.reward_amount_cents('payout_setup')),
    'first_listing',jsonb_build_object('state',listing_state,'days_left',days_left,'amount_cents',public.reward_amount_cents('first_listing')),
    'sales',jsonb_build_object('completed',sales,'milestones',(select jsonb_agg(jsonb_build_object('n',n,'amount_cents',amount_cents) order by n) from public.reward_milestones())),
    'granted',granted,'history',history);
end;$$;
revoke all on function public.my_rewards() from public,anon;
grant execute on function public.my_rewards() to authenticated;

commit;
