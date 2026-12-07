begin;

-- Rewards, growth step: friend referral coins, member badges, a weekly audit challenge --------------------------------------------------------------------------------
-- 1. Two-sided referral coins. When someone who joined through a member's invite link completes a first order of $30 or more (paid out, not a test order, from a seller who is
--    neither them nor their inviter), the inviter gets 2 coins for that friend and the friend gets 2 coins. Coins only discount checkout (50% of an item's price at most). The
--    $30 minimum makes the platform fee on that order ($4.48 at $30) larger than the 4 coins paid, so a referral never costs more than the order earned. Both rewards count toward
--    the same 20-coin monthly limit as the other rewards, and both are paid by claim_rewards() when the member opens the Rewards tab.
-- 2. Badges, worked out from facts already in the database (completed sales, ratings, audits, purchases, challenge weeks). Nothing is stored; they cannot be bought or faked.
-- 3. A weekly challenge: audit 5 items in a calendar week (Monday to Sunday, UTC) for a fixed 10 XP. XP only ranks participation; it is not money. The challenge never adds
--    audit rows, so the monthly pool ranking is untouched.

-- 1. Referral coins ---------------------------------------------------------------------------------------------------------------------------------------------------------
alter table public.reward_grants drop constraint reward_grants_kind_check;
alter table public.reward_grants add constraint reward_grants_kind_check
  check (kind in ('payout_setup','first_listing','sale_milestone','referral_friend','referral_welcome'));

create or replace function public.reward_amount_cents(p_kind text) returns bigint
language sql immutable set search_path='' as $$
  select case p_kind when 'payout_setup' then 100::bigint when 'first_listing' then 200::bigint
    when 'referral_friend' then 200::bigint when 'referral_welcome' then 200::bigint end;
$$;
create function public.reward_referral_min_order_cents() returns bigint
language sql immutable set search_path='' as $$ select 3000::bigint; $$;
create or replace function public.reward_reason(p_kind text, p_ref text) returns text
language sql immutable set search_path='' as $$
  select case p_kind
    when 'payout_setup' then 'Reward — finished payout setup'
    when 'first_listing' then 'Reward — first listing'
    when 'sale_milestone' then 'Reward — sale milestone ('||replace(p_ref,'sale-','')||')'
    when 'referral_friend' then 'Reward — a friend you invited bought'
    when 'referral_welcome' then 'Reward — welcome gift for your first order'
    else 'Reward' end;
$$;
revoke all on function public.reward_referral_min_order_cents() from public,anon,authenticated;

-- A referred friend whose first qualifying order is in: paid out, a real order, big enough, bought after joining, from someone other than themselves or their inviter.
create function public.reward_friend_ready(p_friend uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.profiles f
    where f.id=p_friend and f.referred_by is not null and f.referred_by<>f.id and f.banned_at is null and f.deleted_at is null
      and exists(select 1 from public.purchases pu
        where pu.buyer_id=f.id and pu.escrow_status='released' and pu.funds_released_at is not null and not coalesce(pu.test_order,false)
          and pu.price_cents>=public.reward_referral_min_order_cents() and pu.seller_id<>f.id and pu.seller_id<>f.referred_by
          and pu.created_at>=coalesce(f.referred_at,f.created_at)));
$$;
revoke all on function public.reward_friend_ready(uuid) from public,anon,authenticated;

create or replace function public.reward_candidates(p_user uuid) returns table(kind text, ref text, amount_cents bigint)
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
    where public.reward_completed_sales(p_user)>=ms.n
  union all
  select 'referral_welcome', 'once', public.reward_amount_cents('referral_welcome') from public.profiles f
    where f.id=p_user and public.reward_friend_ready(f.id)
      and exists(select 1 from public.profiles r where r.id=f.referred_by and r.banned_at is null and r.deleted_at is null)
  union all
  select 'referral_friend', f.id::text, public.reward_amount_cents('referral_friend') from public.profiles f
    where f.referred_by=p_user and f.id<>p_user and public.reward_friend_ready(f.id);
$$;

-- 2. Badges -------------------------------------------------------------------------------------------------------------------------------------------------------------------
-- 3. The weekly challenge (its wins table comes first because the badge facts count challenge weeks) ---------------------------------------------------------------------------------------------------------------------------------------------------
create table public.weekly_challenge_wins(
  user_id uuid not null references public.profiles(id) on delete cascade,
  week_start date not null,
  xp integer not null check (xp>0),
  created_at timestamptz not null default now(),
  primary key(user_id,week_start)
);
alter table public.weekly_challenge_wins enable row level security;
revoke all on public.weekly_challenge_wins from public,anon,authenticated;
grant select on public.weekly_challenge_wins to authenticated;
create policy weekly_challenge_wins_self on public.weekly_challenge_wins for select to authenticated using (user_id=(select auth.uid()));

create function public.weekly_challenge_goal() returns integer language sql immutable set search_path='' as $$ select 5; $$;
create function public.weekly_challenge_xp() returns integer language sql immutable set search_path='' as $$ select 10; $$;
create function public.weekly_challenge_week() returns date language sql stable set search_path='' as $$ select date_trunc('week',now() at time zone 'utc')::date; $$;
revoke all on function public.weekly_challenge_goal(), public.weekly_challenge_xp(), public.weekly_challenge_week() from public,anon,authenticated;

-- Audits this week by this member (the same rows the monthly pool counts; the challenge adds none).
create function public.weekly_challenge_audits(p_user uuid) returns integer
language sql stable security definer set search_path='' as $$
  select count(*)::integer from public.reward_events where user_id=p_user and created_at>=(public.weekly_challenge_week()::timestamp at time zone 'utc');
$$;
revoke all on function public.weekly_challenge_audits(uuid) from public,anon,authenticated;

-- Fixed prize, paid once per week, safe to call as often as you like.
create function public.claim_weekly_challenge() returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); me public.profiles; week date:=public.weekly_challenge_week(); inserted integer:=0;
begin
  if actor is null then raise exception 'Sign in first.' using errcode='42501'; end if;
  select * into me from public.profiles where id=actor for update;
  if not found or me.banned_at is not null or me.deleted_at is not null then return jsonb_build_object('xp_earned',0); end if;
  if public.weekly_challenge_audits(actor)<public.weekly_challenge_goal() then return jsonb_build_object('xp_earned',0); end if;
  insert into public.weekly_challenge_wins(user_id,week_start,xp) values(actor,week,public.weekly_challenge_xp()) on conflict do nothing;
  get diagnostics inserted = row_count;
  if inserted=0 then return jsonb_build_object('xp_earned',0); end if;
  update public.user_progress set xp=xp+public.weekly_challenge_xp() where user_id=actor;
  return jsonb_build_object('xp_earned',public.weekly_challenge_xp());
end;$$;
revoke all on function public.claim_weekly_challenge() from public,anon;
grant execute on function public.claim_weekly_challenge() to authenticated;

-- 2 (continued). The facts every badge is worked out from.
create function public.member_badge_stats(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'completed_sales',public.reward_completed_sales(p_user),
    'rating_avg',coalesce((select round(avg(rating)::numeric,2) from public.seller_ratings where seller_id=p_user and hidden_at is null),0),
    'rating_count',(select count(*) from public.seller_ratings where seller_id=p_user and hidden_at is null),
    'audits',(select count(*) from public.reward_events where user_id=p_user),
    'purchases',(select count(*) from public.purchases pu where pu.buyer_id=p_user and pu.seller_id<>p_user and pu.escrow_status='released' and not coalesce(pu.test_order,false)),
    'challenge_weeks',(select count(*) from public.weekly_challenge_wins where user_id=p_user));
$$;
revoke all on function public.member_badge_stats(uuid) from public,anon,authenticated;

-- The badges a member has earned, highest of each ladder only. The thresholds are repeated in src/rewards.js (BADGE_LADDERS) for the "next badge" hints; a test keeps them in step.
create function public.member_badges(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare s jsonb:=public.member_badge_stats(p_user); badges jsonb:='[]'::jsonb;
  sales integer:=(s->>'completed_sales')::integer; rating numeric:=(s->>'rating_avg')::numeric; ratings integer:=(s->>'rating_count')::integer;
  audits integer:=(s->>'audits')::integer; bought integer:=(s->>'purchases')::integer; weeks integer:=(s->>'challenge_weeks')::integer;
begin
  if sales>=10 and ratings>=5 and rating>=4.7 then badges:=badges||to_jsonb('top_seller'::text);
  elsif sales>=3 and ratings>=3 and rating>=4.5 then badges:=badges||to_jsonb('trusted_seller'::text); end if;
  if audits>=50 then badges:=badges||to_jsonb('senior_auditor'::text);
  elsif audits>=10 then badges:=badges||to_jsonb('active_auditor'::text); end if;
  if bought>=10 then badges:=badges||to_jsonb('serious_collector'::text);
  elsif bought>=3 then badges:=badges||to_jsonb('collector'::text); end if;
  if weeks>=4 then badges:=badges||to_jsonb('challenger'::text); end if;
  return badges;
end;$$;
revoke all on function public.member_badges(uuid) from public,anon,authenticated;

-- Seller pages show the member's badges.
create or replace function public.get_storefront(p_slug text) returns jsonb
language sql stable security definer set search_path='' as $$
  select (select jsonb_build_object(
    'id',p.id,'display_name',p.display_name,'slug',p.slug,'member_since',p.created_at,'bio',p.bio,'avatar_path',p.avatar_path,
    'badges',public.member_badges(p.id),
    'sales_count',(select count(*) from public.purchases where seller_id=p.id),
    'rating_avg',(select round(avg(rating)::numeric,2) from public.seller_ratings where seller_id=p.id and hidden_at is null),
    'rating_count',(select count(*) from public.seller_ratings where seller_id=p.id and hidden_at is null),
    'reviews',public.seller_review_list(p.id,20,0),
    'listings',coalesce((select jsonb_agg(jsonb_build_object(
        'id',l.id,'title',l.title,'category',l.category,'price_cents',l.price_cents,
        'media',coalesce((select jsonb_agg(jsonb_build_object('path',m.path,'kind',m.kind) order by m.position) from public.listing_media m where m.listing_id=l.id and m.kind='item'),'[]'::jsonb)
      ) order by l.created_at desc)
      from public.listings l where l.seller_id=p.id and l.status='active'),'[]'::jsonb)
  ) from public.profiles p where p.slug=lower(btrim(p_slug)) and p.deleted_at is null and p.banned_at is null);
$$;

-- What the Rewards tab shows ------------------------------------------------------------------------------------------------------------------------------------------------
create or replace function public.my_rewards() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); me public.profiles; payout_ready boolean; listing_state text:='none'; days_left integer:=null; sales integer; granted jsonb; history jsonb; month_total bigint;
  welcome text:='none'; friends_paid integer; friends_total integer; week date:=public.weekly_challenge_week(); done_week boolean;
begin
  if actor is null then raise exception 'Sign in first.' using errcode='42501'; end if;
  select * into me from public.profiles where id=actor;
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

  if exists(select 1 from public.reward_grants g where g.user_id=actor and g.kind='referral_welcome') then welcome:='paid';
  elsif exists(select 1 from public.reward_candidates(actor) c where c.kind='referral_welcome') then welcome:='earned';
  elsif me.referred_by is not null then welcome:='waiting'; end if;
  select count(*) into friends_paid from public.reward_grants g where g.user_id=actor and g.kind='referral_friend';
  select count(*) into friends_total from public.profiles f where f.referred_by=actor and f.id<>actor and f.banned_at is null and f.deleted_at is null;
  select exists(select 1 from public.weekly_challenge_wins w where w.user_id=actor and w.week_start=week) into done_week;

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
    'referral',jsonb_build_object('amount_cents',public.reward_amount_cents('referral_friend'),'min_order_cents',public.reward_referral_min_order_cents(),
      'referred',me.referred_by is not null,'welcome_state',welcome,'friends_paid',friends_paid,'friends_waiting',greatest(0,friends_total-friends_paid)),
    'badges',jsonb_build_object('earned',public.member_badges(actor),'stats',public.member_badge_stats(actor)),
    'challenge',jsonb_build_object('goal',public.weekly_challenge_goal(),'xp',public.weekly_challenge_xp(),'audits',public.weekly_challenge_audits(actor),'done',done_week,
      'ends_at',((week+7)::timestamp at time zone 'utc'),'days_left',greatest(1,ceil(extract(epoch from (((week+7)::timestamp at time zone 'utc')-now()))/86400)::integer)),
    'granted',granted,'history',history);
end;$$;

commit;
