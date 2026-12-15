-- The Collectors tab also lists members who have set up a profile (a photo or a bio) and have nothing for sale yet, so someone can build a following
-- first. Photos and bios are checked automatically when saved, and a removed one no longer counts. Members who did none of this are still not listed.
create or replace function public.browse_collectors() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
  return coalesce((
    select jsonb_agg(to_jsonb(s) order by (s.avatar_path is not null) desc, s.followers desc, s.items desc, s.display_name)
    from (
      select p.id,p.display_name,p.slug,p.avatar_path,p.bio,l.items,c.shown,n.followers,r.rating_avg,r.rating_count,
        public.is_trusted_dealer(p.id) trusted_dealer, f.follower_id is not null is_following, coalesce(f.push,false) push
      from public.profiles p
        cross join lateral (select count(*) items from public.listings where seller_id=p.id and status='active') l
        cross join lateral (select count(*) shown from public.collection_items where owner_id=p.id and show_on_profile and check_status='ok') c
        cross join lateral (select count(*) followers from public.follows x join public.profiles y on y.id=x.follower_id where x.followed_id=p.id and y.banned_at is null and y.deleted_at is null) n
        cross join lateral (select round(avg(rating)::numeric,2) rating_avg, count(*) rating_count from public.seller_ratings where seller_id=p.id and hidden_at is null) r
        left join public.follows f on f.follower_id=me and f.followed_id=p.id
      where p.deleted_at is null and p.banned_at is null and p.hide_from_search=false and p.slug is not null
        and (l.items>0 or c.shown>0 or p.avatar_path is not null or btrim(coalesce(p.bio,''))<>'')
        and (me is null or p.id<>me)
        and (me is null or not exists(select 1 from public.blocks b where (b.blocker_id=me and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=me)))
      order by (p.avatar_path is not null) desc, n.followers desc, l.items desc, p.display_name
      limit 60
    ) s), '[]'::jsonb);
end;$$;
revoke all on function public.browse_collectors() from public;
grant execute on function public.browse_collectors() to anon,authenticated;
