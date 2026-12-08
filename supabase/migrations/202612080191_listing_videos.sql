begin;

-- Listing videos (one per listing, up to 30 seconds). The phone uploads straight to Mux, which shrinks the video (to 1080p at most) and streams it; this table
-- only remembers which Mux video belongs to which listing and whether it is ready. The listing-video edge function is the only thing that writes here.
create table public.listing_videos(
  listing_id uuid primary key references public.listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  upload_id text not null unique,
  asset_id text unique,
  playback_id text,
  status text not null default 'uploading' check (status in ('uploading', 'processing', 'ready', 'errored', 'rejected')),
  duration_seconds numeric,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index listing_videos_seller on public.listing_videos(seller_id);
alter table public.listing_videos enable row level security;
revoke all on public.listing_videos from public, anon, authenticated;

-- Each upload a seller starts, for the daily limit. Kept separate because replacing a video reuses the listing's row.
create table public.listing_video_attempts(
  id bigint generated always as identity primary key,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  listing_id uuid not null,
  created_at timestamptz not null default now()
);
create index listing_video_attempts_seller on public.listing_video_attempts(seller_id, created_at);
alter table public.listing_video_attempts enable row level security;
revoke all on public.listing_video_attempts from public, anon, authenticated;

-- Mux videos that are no longer used (replaced, removed, or their listing deleted). The edge function deletes them from Mux the next time it runs.
create table public.mux_asset_trash(
  asset_id text primary key,
  queued_at timestamptz not null default now()
);
alter table public.mux_asset_trash enable row level security;
revoke all on public.mux_asset_trash from public, anon, authenticated;

create function public.trash_listing_video_asset() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op = 'DELETE' then
    if old.asset_id is not null then insert into public.mux_asset_trash(asset_id) values (old.asset_id) on conflict do nothing; end if;
  elsif old.asset_id is not null and new.asset_id is distinct from old.asset_id then
    insert into public.mux_asset_trash(asset_id) values (old.asset_id) on conflict do nothing;
  end if;
  return null;
end;$$;
revoke all on function public.trash_listing_video_asset() from public, anon, authenticated;
create trigger listing_videos_trash after update or delete on public.listing_videos for each row execute function public.trash_listing_video_asset();

-- Why this member cannot add a video to this listing right now, or null if they can.
create function public.listing_video_problem(p_actor uuid, p_listing uuid) returns text
language sql stable security definer set search_path='' as $$
  select case
    when p_actor is null then 'Sign in required.'
    when exists(select 1 from public.profiles where id = p_actor and (banned_at is not null or deleted_at is not null)) then 'Your account cannot add videos.'
    when not exists(select 1 from public.listings where id = p_listing and seller_id = p_actor) then 'Listing not found.'
    when not exists(select 1 from public.listings where id = p_listing and status in ('draft', 'active', 'needs_review')) then 'Videos can only be added while the listing is up.'
    when (select count(*) from public.listing_video_attempts where seller_id = p_actor and created_at > now() - interval '1 day') >= 10 then 'You have added a lot of videos today. Try again tomorrow.'
  end;
$$;
revoke all on function public.listing_video_problem(uuid, uuid) from public, anon, authenticated;
grant execute on function public.listing_video_problem(uuid, uuid) to service_role;

-- A new upload replaces whatever video the listing had (the old one goes to the trash).
create function public.listing_video_start(p_actor uuid, p_listing uuid, p_upload_id text) returns void
language plpgsql security definer set search_path='' as $$
declare problem text := public.listing_video_problem(p_actor, p_listing);
begin
  if problem is not null then raise exception '%', problem; end if;
  insert into public.listing_video_attempts(seller_id, listing_id) values (p_actor, p_listing);
  insert into public.listing_videos(listing_id, seller_id, upload_id) values (p_listing, p_actor, p_upload_id)
  on conflict (listing_id) do update set upload_id = excluded.upload_id, asset_id = null, playback_id = null, status = 'uploading',
    duration_seconds = null, error = null, created_at = now(), updated_at = now();
end;$$;
revoke all on function public.listing_video_start(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.listing_video_start(uuid, uuid, text) to service_role;

-- What Mux reports (by the upload, or by the video once it exists). Returns false when no listing has this video any more, so the caller deletes it.
create function public.listing_video_update(p_upload_id text, p_asset_id text, p_status text, p_playback_id text, p_duration numeric, p_error text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_status not in ('processing', 'ready', 'errored', 'rejected') then raise exception 'Unknown video status.'; end if;
  update public.listing_videos set
    asset_id = coalesce(p_asset_id, asset_id),
    status = p_status,
    playback_id = case when p_status = 'ready' then p_playback_id else null end,
    duration_seconds = coalesce(p_duration, duration_seconds),
    error = case when p_status in ('errored', 'rejected') then left(p_error, 200) else null end,
    updated_at = now()
  where (p_upload_id is not null and upload_id = p_upload_id) or (p_upload_id is null and p_asset_id is not null and asset_id = p_asset_id);
  return found;
end;$$;
revoke all on function public.listing_video_update(text, text, text, text, numeric, text) from public, anon, authenticated;
grant execute on function public.listing_video_update(text, text, text, text, numeric, text) to service_role;

-- The seller (or an operator) sees the video's state, including while it uploads or if it failed.
create function public.listing_video_for(p_actor uuid, p_listing uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select to_jsonb(v) - 'seller_id' from public.listing_videos v
  where v.listing_id = p_listing and (v.seller_id = p_actor or exists(select 1 from public.operators where user_id = p_actor));
$$;
revoke all on function public.listing_video_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.listing_video_for(uuid, uuid) to service_role;

-- Removing a video: the seller, or an operator (moderation). The Mux copy goes to the trash.
create function public.listing_video_remove(p_actor uuid, p_listing uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  delete from public.listing_videos v where v.listing_id = p_listing
    and (v.seller_id = p_actor or exists(select 1 from public.operators where user_id = p_actor));
  return found;
end;$$;
revoke all on function public.listing_video_remove(uuid, uuid) from public, anon, authenticated;
grant execute on function public.listing_video_remove(uuid, uuid) to service_role;

-- Up to p_limit trashed Mux videos to delete now. Taken off the list as they are handed out; one the caller cannot delete is put back.
create function public.claim_mux_trash(p_limit integer) returns text[]
language sql security definer set search_path='' as $$
  with taken as (delete from public.mux_asset_trash where asset_id in (select asset_id from public.mux_asset_trash order by queued_at limit greatest(1, least(p_limit, 20))) returning asset_id)
  select coalesce(array_agg(asset_id), '{}') from taken;
$$;
revoke all on function public.claim_mux_trash(integer) from public, anon, authenticated;
grant execute on function public.claim_mux_trash(integer) to service_role;

create function public.requeue_mux_trash(p_asset_id text) returns void
language sql security definer set search_path='' as $$
  insert into public.mux_asset_trash(asset_id) values (p_asset_id) on conflict do nothing;
$$;
revoke all on function public.requeue_mux_trash(text) from public, anon, authenticated;
grant execute on function public.requeue_mux_trash(text) to service_role;

-- For anyone browsing: the ready videos of listings buyers can see. Only the Mux playback id goes out (it is public by design: anyone with it can play).
create function public.listing_videos(p_ids uuid[]) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('listing_id', v.listing_id, 'playback_id', v.playback_id, 'duration', v.duration_seconds)), '[]'::jsonb)
  from public.listing_videos v join public.listings l on l.id = v.listing_id
  where v.listing_id = any(p_ids[1:300]) and v.status = 'ready' and v.playback_id is not null
    and (l.status in ('active', 'pending', 'sold') or l.seller_id = auth.uid());
$$;
revoke all on function public.listing_videos(uuid[]) from public;
grant execute on function public.listing_videos(uuid[]) to anon, authenticated;

commit;
