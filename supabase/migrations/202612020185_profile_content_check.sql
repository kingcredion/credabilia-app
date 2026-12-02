-- A photo or bio that a member adds to their public profile is checked by the server's own content check (the check-profile-content function, OpenAI's free
-- moderation service) a few seconds after it is saved. If it is flagged, the photo or bio is removed, the member is told on their Edit profile page
-- (profiles.moderation_note), and the admin gets an alert. The app can neither skip the check nor see its answer, because the database queues it from the
-- change itself (the same way listings are checked: see check-listing-fit). If the checking service is unreachable nothing changes.
begin;

create table public.profile_content_checks(
  user_id uuid primary key references public.profiles(id) on delete cascade,
  requested_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  checked_at timestamptz,
  day date not null default current_date,
  requests_today integer not null default 1
);
alter table public.profile_content_checks enable row level security;
revoke all on public.profile_content_checks from public,anon,authenticated;

-- Queues a check and wakes the checker. It never fails the save that asked for it. Credabilia's own (operator) profiles are not checked, and one member is sent
-- to the checker at most 15 times a day (the admin is told, once, if someone goes past that, since those changes are then not checked automatically).
create function public.queue_profile_check(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
declare asked integer;
begin
  begin
    if exists(select 1 from public.operators o where o.user_id=p_user) then return; end if;
    insert into public.profile_content_checks(user_id) values(p_user)
      on conflict(user_id) do update set
        requested_at=clock_timestamp(), claimed_at=null, checked_at=null,
        requests_today=case when profile_content_checks.day=current_date then profile_content_checks.requests_today+1 else 1 end, day=current_date
      returning requests_today into asked;
    if asked>15 then
      if asked=16 then
        perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Profile Content Removed',
          jsonb_build_object('user_id',p_user,'removed','none','reason','Changed their photo or bio more than 15 times today, so the latest changes were not checked automatically.'));
      end if;
      return;
    end if;
    -- pg_net sends after this transaction commits. No secret is needed: the checker only acts on a waiting request.
    perform net.http_post(
      url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/check-profile-content',
      body:=jsonb_build_object('user_id',p_user),
      headers:=jsonb_build_object('Content-Type','application/json'),
      timeout_milliseconds:=60000
    );
  exception when others then null;
  end;
end;$$;
revoke all on function public.queue_profile_check(uuid) from public,anon,authenticated;

create function public.queue_profile_check_trigger() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform public.queue_profile_check(new.id);
  return new;
end;$$;
revoke all on function public.queue_profile_check_trigger() from public,anon,authenticated;
-- Only when a photo or bio was added or changed (removing one needs no check).
create trigger queue_profile_check after update of bio, avatar_path on public.profiles for each row
  when ((new.bio is not null and new.bio is distinct from old.bio) or (new.avatar_path is not null and new.avatar_path is distinct from old.avatar_path))
  execute function public.queue_profile_check_trigger();

-- The checker takes a waiting request (once; again only if it did not finish within 5 minutes) and gets what it needs.
create function public.claim_profile_check(p_user uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare asked timestamptz;
begin
  update public.profile_content_checks set claimed_at=now()
    where user_id=p_user and checked_at is null and requests_today<=15 and (claimed_at is null or claimed_at<now()-interval '5 minutes')
    returning requested_at into asked;
  if asked is null then return null; end if;
  return (select jsonb_build_object('requested_at',asked,'bio',p.bio,'avatar_path',p.avatar_path,'display_name',p.display_name) from public.profiles p where p.id=p_user);
end;$$;
revoke all on function public.claim_profile_check(uuid) from public,anon,authenticated;
grant execute on function public.claim_profile_check(uuid) to service_role;

-- Records the answer. An answer for an older request (the member has changed it again since) is ignored. A flagged photo or bio is removed here, in the database.
create function public.finish_profile_check(p_user uuid, p_requested_at timestamptz, p_bio_ok boolean, p_photo_ok boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare done integer; removed text[]:=array[]::text[]; old_photo text; note text:='';
begin
  update public.profile_content_checks set checked_at=now()
    where user_id=p_user and requested_at=p_requested_at and checked_at is null;
  get diagnostics done=row_count;
  if done=0 then return jsonb_build_object('stale',true); end if;
  select avatar_path into old_photo from public.profiles where id=p_user;
  if not p_photo_ok and old_photo is not null then
    update public.profiles set avatar_path=null where id=p_user;
    removed:=array_append(removed,'photo'); note:=note||'Your profile photo was removed because it did not meet our community guidelines. You can add a different one. ';
  end if;
  if not p_bio_ok then
    update public.profiles set bio=null where id=p_user and bio is not null;
    if found then removed:=array_append(removed,'bio'); note:=note||'Your bio was removed because it did not meet our community guidelines. You can write a new one. '; end if;
  end if;
  if cardinality(removed)>0 then
    update public.profiles set moderation_note=btrim(note) where id=p_user;
    perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Profile Content Removed',
      jsonb_build_object('user_id',p_user,'removed',array_to_string(removed,' and '),'reason','Removed automatically by the content check.'));
  end if;
  return jsonb_build_object('removed',removed,'removed_photo_path',case when 'photo'=any(removed) then old_photo else null end);
end;$$;
revoke all on function public.finish_profile_check(uuid,timestamptz,boolean,boolean) from public,anon,authenticated;
grant execute on function public.finish_profile_check(uuid,timestamptz,boolean,boolean) to service_role;

commit;
