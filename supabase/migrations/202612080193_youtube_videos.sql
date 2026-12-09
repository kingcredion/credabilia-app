-- Videos from the King Credion YouTube channel (@Credabilia), saved hourly from its public feed by the youtube-sync function, so a Memorabilia Kingdom story shows its
-- matching video and /kingdom/videos lists the channel. Anyone can read a video that is not hidden (they are public YouTube videos); only the server writes.
-- story_slug is the Kingdom story the video belongs to, set once by youtube-sync and never overwritten by it, so it can be corrected here by hand.
begin;

create table public.youtube_videos(
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  title text not null check (char_length(title) between 1 and 200),
  description text not null default '' check (char_length(description) <= 5000),
  published_at timestamptz not null,
  is_short boolean not null default false,
  views integer,
  story_slug text check (story_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  match_source text check (match_source in ('auto','link','manual')),
  hidden boolean not null default false,
  first_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index youtube_videos_story on public.youtube_videos(story_slug) where story_slug is not null;
create index youtube_videos_newest on public.youtube_videos(published_at desc);
alter table public.youtube_videos enable row level security;
revoke all on public.youtube_videos from public, anon, authenticated;
grant select(video_id, title, description, published_at, is_short, story_slug) on public.youtube_videos to anon, authenticated;
create policy youtube_videos_public_read on public.youtube_videos for select to anon, authenticated using (not hidden);
grant select, insert, update on public.youtube_videos to service_role;

-- One row: when the sync last ran, last worked, and what went wrong if it did not. Server only.
create table public.youtube_sync_status(
  id boolean primary key default true check (id),
  last_run_at timestamptz, last_ok_at timestamptz, last_error text,
  found integer, added integer, matched integer
);
alter table public.youtube_sync_status enable row level security;
revoke all on public.youtube_sync_status from public, anon, authenticated;
grant select, insert, update on public.youtube_sync_status to service_role;

commit;
