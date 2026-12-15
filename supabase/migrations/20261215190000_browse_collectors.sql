-- The Collectors tab on Discover: people to follow. It lists only members who are already public on their own choice, because they have an item for
-- sale or show part of their collection on their profile. Nobody else is listed (search_collectors still finds them by name), so this cannot be
-- used to read out the whole member list. "Don't show me in search", blocks, bans and deleted accounts are respected, as in search.
create function public.browse_collectors() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  return coalesce((
    select jsonb_agg(to_jsonb(s) order by s.items desc, s.rating_count desc, s.display_name)
    from (
      select p.id,p.display_name,p.slug,p.avatar_path,p.bio,l.items,c.shown,r.rating_avg,r.rating_count,
        public.is_trusted_dealer(p.id) trusted_dealer, f.follower_id is not null is_following, coalesce(f.push,false) push
      from public.profiles p
        cross join lateral (select count(*) items from public.listings where seller_id=p.id and status='active') l
        cross join lateral (select count(*) shown from public.collection_items where owner_id=p.id and show_on_profile and check_status='ok') c
        cross join lateral (select round(avg(rating)::numeric,2) rating_avg, count(*) rating_count from public.seller_ratings where seller_id=p.id and hidden_at is null) r
        left join public.follows f on f.follower_id=me and f.followed_id=p.id
      where p.deleted_at is null and p.banned_at is null and p.hide_from_search=false and p.slug is not null
        and (l.items>0 or c.shown>0)
        and (me is null or p.id<>me)
        and (me is null or not exists(select 1 from public.blocks b where (b.blocker_id=me and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=me)))
      order by l.items desc, r.rating_count desc, p.display_name
      limit 60
    ) s), '[]'::jsonb);
end;$$;
revoke all on function public.browse_collectors() from public;
grant execute on function public.browse_collectors() to anon,authenticated;
