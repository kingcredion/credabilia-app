begin;

-- Follow: one-way, no approval. Following someone puts a quiet item in your bell when they list something new; ringing the bell on their
-- profile also sends it to your phone (or browser) as a push. The table is never read directly: everything goes through the functions below.
create table public.follows(
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  push boolean not null default false,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),   -- the bell only shows listings that went live after this (following, or opening their alert, moves it)
  last_pushed_at timestamptz,                   -- at most one push per followed member per hour, however many items they list
  primary key(follower_id, followed_id),
  check (follower_id <> followed_id)
);
create index follows_followed on public.follows(followed_id);
alter table public.follows enable row level security;
revoke all on public.follows from public, anon, authenticated;

-- When a listing first became visible to buyers. Set once: on a listing created live, or the moment a draft or a held listing goes live.
-- Older listings stay empty, so following someone never floods the bell with what they already had up.
alter table public.listings add column went_live_at timestamptz;

create function public.set_listing_went_live() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.status = 'active' and new.went_live_at is null
     and (tg_op = 'INSERT' or old.status in ('draft', 'needs_review')) then
    new.went_live_at := now();
  end if;
  return new;
end;$$;
create trigger listings_set_went_live before insert or update of status on public.listings
  for each row execute function public.set_listing_went_live();

create function public.follow_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.blocks where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a));
$$;
revoke all on function public.follow_blocked(uuid, uuid) from public, anon, authenticated;

-- Push to followers who rang the bell. Bundled: one push per followed member per hour, so ten new items buzz a phone once.
create function public.push_new_listing_to_followers() returns trigger
language plpgsql security definer set search_path='' as $$
declare seller_name text; f record;
begin
  if new.went_live_at is null or (tg_op = 'UPDATE' and old.went_live_at is not null) then return null; end if;
  select display_name into seller_name from public.profiles where id = new.seller_id and banned_at is null and deleted_at is null;
  if not found then return null; end if;
  for f in
    update public.follows fo set last_pushed_at = now()
    where fo.followed_id = new.seller_id and fo.push
      and (fo.last_pushed_at is null or fo.last_pushed_at < now() - interval '1 hour')
      and exists(select 1 from public.profiles pr where pr.id = fo.follower_id and pr.banned_at is null and pr.deleted_at is null)
      and not public.follow_blocked(fo.follower_id, fo.followed_id)
    returning fo.follower_id
  loop
    perform public.notify_push(f.follower_id, coalesce(nullif(seller_name, ''), 'A seller you follow') || ' listed a new item', left(new.title, 120), '/item/' || new.id);
  end loop;
  return null;
end;$$;
revoke all on function public.push_new_listing_to_followers() from public, anon, authenticated;
create trigger listings_push_to_followers after insert or update of status on public.listings
  for each row when (new.status = 'active') execute function public.push_new_listing_to_followers();

-- What a profile shows: follower and following counts for everyone; for a signed-in visitor, whether they follow, whether their bell is on,
-- and whether this member follows them back.
create function public.get_follow_info(p_member uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'followers', (select count(*) from public.follows f join public.profiles p on p.id = f.follower_id
                  where f.followed_id = p_member and p.banned_at is null and p.deleted_at is null),
    'following', (select count(*) from public.follows f join public.profiles p on p.id = f.followed_id
                  where f.follower_id = p_member and p.banned_at is null and p.deleted_at is null),
    'is_following', exists(select 1 from public.follows where follower_id = auth.uid() and followed_id = p_member),
    'push', coalesce((select push from public.follows where follower_id = auth.uid() and followed_id = p_member), false),
    'follows_you', auth.uid() is not null and exists(select 1 from public.follows where follower_id = p_member and followed_id = auth.uid())
  );
$$;
revoke all on function public.get_follow_info(uuid) from public;
grant execute on function public.get_follow_info(uuid) to anon, authenticated;

create function public.follow_member(p_member uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_member is null or p_member = actor then raise exception 'You cannot follow yourself.'; end if;
  if exists(select 1 from public.profiles where id = actor and (banned_at is not null or deleted_at is not null)) then raise exception 'Your account cannot follow members.'; end if;
  if not exists(select 1 from public.profiles where id = p_member and banned_at is null and deleted_at is null)
     or public.follow_blocked(actor, p_member) then raise exception 'You cannot follow this member.'; end if;
  if not exists(select 1 from public.follows where follower_id = actor and followed_id = p_member)
     and (select count(*) from public.follows where follower_id = actor and created_at > now() - interval '1 day') >= 200 then
    raise exception 'You have followed a lot of members today. Try again tomorrow.';
  end if;
  insert into public.follows(follower_id, followed_id) values (actor, p_member) on conflict do nothing;
  return public.get_follow_info(p_member);
end;$$;
revoke all on function public.follow_member(uuid) from public, anon;
grant execute on function public.follow_member(uuid) to authenticated;

create function public.unfollow_member(p_member uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  delete from public.follows where follower_id = auth.uid() and followed_id = p_member;
  return public.get_follow_info(p_member);
end;$$;
revoke all on function public.unfollow_member(uuid) from public, anon;
grant execute on function public.unfollow_member(uuid) to authenticated;

-- The bell on a profile: only for someone you follow.
create function public.set_follow_push(p_member uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  update public.follows set push = coalesce(p_on, false) where follower_id = auth.uid() and followed_id = p_member;
  if not found then raise exception 'Follow this member first.'; end if;
  return public.get_follow_info(p_member);
end;$$;
revoke all on function public.set_follow_push(uuid, boolean) from public, anon;
grant execute on function public.set_follow_push(uuid, boolean) to authenticated;

-- The bell's "new from people you follow": one item per member, live listings from the last 7 days that went up after you last looked.
-- Kept apart from my_notifications() so the order and payment alerts there are untouched; the app adds these to the same list.
create function public.my_follow_alerts() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind', 'new_listings', 'role', 'follower', 'purchase_id', null, 'conversation_id', null, 'expires_at', null,
    'listing_id', a.listing_id, 'title', a.title, 'at', a.at, 'count', a.n,
    'seller_id', a.followed_id, 'seller_slug', a.slug,
    'message', case when a.n = 1 then a.name || ' listed a new item' else a.name || ' listed ' || a.n || ' new items' end
  ) order by a.at desc), '[]'::jsonb)
  from (
    select f.followed_id, coalesce(nullif(p.display_name, ''), 'A seller you follow') as name, p.slug, count(*) as n, max(l.went_live_at) as at,
      (array_agg(l.id order by l.went_live_at desc))[1] as listing_id,
      (array_agg(l.title order by l.went_live_at desc))[1] as title
    from public.follows f
    join public.profiles p on p.id = f.followed_id and p.banned_at is null and p.deleted_at is null
    join public.listings l on l.seller_id = f.followed_id and l.status = 'active'
      and l.went_live_at > f.seen_at and l.went_live_at > now() - interval '7 days'
    where f.follower_id = auth.uid() and not public.follow_blocked(f.follower_id, f.followed_id)
    group by f.followed_id, p.display_name, p.slug
  ) a;
$$;
revoke all on function public.my_follow_alerts() from public, anon;
grant execute on function public.my_follow_alerts() to authenticated;

-- Opening the alert (or their profile) clears it until they list again.
create function public.mark_follow_alerts_seen(p_member uuid) returns void
language sql security definer set search_path='' as $$
  update public.follows set seen_at = now() where follower_id = auth.uid() and followed_id = p_member;
$$;
revoke all on function public.mark_follow_alerts_seen(uuid) from public, anon;
grant execute on function public.mark_follow_alerts_seen(uuid) to authenticated;

-- Blocking someone ends following in both directions.
create function public.unfollow_on_block() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and followed_id = new.blocked_id) or (follower_id = new.blocked_id and followed_id = new.blocker_id);
  return null;
end;$$;
revoke all on function public.unfollow_on_block() from public, anon, authenticated;
create trigger blocks_end_follows after insert on public.blocks for each row execute function public.unfollow_on_block();

commit;
