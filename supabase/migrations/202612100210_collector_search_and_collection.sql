-- Two profile features.
--
-- 1. LOOKING EACH OTHER UP. search_collectors(query) finds members by display name or profile link. It returns only what a profile already shows publicly (name, link, photo,
--    rating, dealer badge), at most 8 results, and only for 2 or more characters, so it cannot be used to list everyone. A member who turns on "Don't show me in search"
--    (profiles.hide_from_search) is left out, as are banned and deleted accounts and anyone either side has blocked.
--
-- 2. MY COLLECTION on the profile. A member keeps a private shelf of what they own: a photo, a title and a short note, from something they bought on Credabilia
--    (verified) or anything they own elsewhere ("added by owner"). Every item is private until the owner turns on "Show on my profile". A shown item is only visible to
--    others once the server's content check (check-collection-item, OpenAI's free moderation) has passed it; a flagged item is hidden and the owner is told.
--    The note follows the same rules as a bio (no links, emails, phone numbers or payment apps).
begin;

-- 1. Search ------------------------------------------------------------------------------------------------------------------------
alter table public.profiles add column hide_from_search boolean not null default false;

create function public.set_hide_from_search(p_hide boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  update public.profiles set hide_from_search=coalesce(p_hide,false) where id=auth.uid();
end;$$;
revoke all on function public.set_hide_from_search(boolean) from public,anon;
grant execute on function public.set_hide_from_search(boolean) to authenticated;

create function public.search_collectors(p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q text:=btrim(coalesce(p_query,'')); pattern text; prefix text; me uuid:=auth.uid();
begin
  if char_length(q)<2 or char_length(q)>50 then return '[]'::jsonb; end if;
  pattern:='%'||replace(replace(replace(lower(q),'\','\\'),'%','\%'),'_','\_')||'%';
  prefix:=replace(replace(replace(lower(q),'\','\\'),'%','\%'),'_','\_')||'%';
  return coalesce((
    select jsonb_agg(jsonb_build_object('id',s.id,'display_name',s.display_name,'slug',s.slug,'avatar_path',s.avatar_path,'rating_avg',s.rating_avg,'rating_count',s.rating_count,
      'trusted_dealer',s.trusted_dealer) order by s.rank, s.display_name)
    from (
      select p.id,p.display_name,p.slug,p.avatar_path,
        (select round(avg(rating)::numeric,2) from public.seller_ratings where seller_id=p.id and hidden_at is null) rating_avg,
        (select count(*) from public.seller_ratings where seller_id=p.id and hidden_at is null) rating_count,
        public.is_trusted_dealer(p.id) trusted_dealer,
        case when lower(p.display_name) like prefix escape '\' or lower(p.slug) like prefix escape '\' then 0 else 1 end rank
      from public.profiles p
      where p.deleted_at is null and p.banned_at is null and p.hide_from_search=false and p.slug is not null
        and (lower(p.display_name) like pattern escape '\' or lower(p.slug) like pattern escape '\')
        and (me is null or p.id<>me)
        and (me is null or not exists(select 1 from public.blocks b where (b.blocker_id=me and b.blocked_id=p.id) or (b.blocker_id=p.id and b.blocked_id=me)))
      order by rank, p.display_name
      limit 8
    ) s), '[]'::jsonb);
end;$$;
revoke all on function public.search_collectors(text) from public;
grant execute on function public.search_collectors(text) to anon,authenticated;

-- 2. Collection --------------------------------------------------------------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('collection-photos','collection-photos',true,1572864,array['image/jpeg']) on conflict (id) do nothing;
create policy collection_photo_upload_own on storage.objects for insert to authenticated
with check(bucket_id='collection-photos' and split_part(name,'/',1)=auth.uid()::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$');
create policy collection_photo_remove_own on storage.objects for delete to authenticated
using(bucket_id='collection-photos' and split_part(name,'/',1)=auth.uid()::text);

create table public.collection_items(
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  note text check (note is null or char_length(note)<=300),
  photo_path text not null,
  purchase_id uuid references public.purchases(id) on delete set null,
  show_on_profile boolean not null default false,
  check_status text not null default 'pending' check (check_status in ('pending','ok','removed')),
  check_requested_at timestamptz,
  check_claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index collection_items_owner on public.collection_items(owner_id, created_at desc);
create unique index collection_items_one_per_purchase on public.collection_items(owner_id, purchase_id) where purchase_id is not null;
alter table public.collection_items enable row level security;
revoke all on public.collection_items from public,anon,authenticated;

-- The check is queued from the change itself, the same way profile photos are (see check-profile-content). It never fails the save that asked for it.
create function public.queue_collection_check(p_item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare owner uuid;
begin
  begin
    select owner_id into owner from public.collection_items where id=p_item;
    if owner is null then return; end if;
    -- Credabilia's own (operator) shelf is trusted.
    if exists(select 1 from public.operators o where o.user_id=owner) then
      update public.collection_items set check_status='ok' where id=p_item;
      return;
    end if;
    update public.collection_items set check_status='pending', check_requested_at=clock_timestamp(), check_claimed_at=null where id=p_item;
    perform net.http_post(
      url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/check-collection-item',
      body:=jsonb_build_object('item_id',p_item),
      headers:=jsonb_build_object('Content-Type','application/json'),
      timeout_milliseconds:=60000
    );
  exception when others then null;
  end;
end;$$;
revoke all on function public.queue_collection_check(uuid) from public,anon,authenticated;

create function public.claim_collection_check(p_item uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare asked timestamptz;
begin
  update public.collection_items set check_claimed_at=now()
    where id=p_item and check_status='pending' and check_requested_at is not null and (check_claimed_at is null or check_claimed_at<now()-interval '5 minutes')
    returning check_requested_at into asked;
  if asked is null then return null; end if;
  return (select jsonb_build_object('requested_at',asked,'title',c.title,'note',c.note,'photo_path',c.photo_path,'owner_id',c.owner_id) from public.collection_items c where c.id=p_item);
end;$$;
revoke all on function public.claim_collection_check(uuid) from public,anon,authenticated;
grant execute on function public.claim_collection_check(uuid) to service_role;

-- A flagged item is hidden for good (until the owner edits it) and its photo is removed by the checker. The admin is told.
create function public.finish_collection_check(p_item uuid, p_requested_at timestamptz, p_ok boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare owner uuid; photo text; done integer;
begin
  update public.collection_items set check_status=case when p_ok then 'ok' else 'removed' end, show_on_profile=case when p_ok then show_on_profile else false end
    where id=p_item and check_status='pending' and check_requested_at=p_requested_at
    returning owner_id, photo_path into owner, photo;
  get diagnostics done=row_count;
  if done=0 then return jsonb_build_object('stale',true); end if;
  if not p_ok then
    perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Profile Content Removed',
      jsonb_build_object('user_id',owner,'removed','collection item','reason','Removed automatically by the content check.'));
  end if;
  return jsonb_build_object('ok',p_ok,'removed_photo_path',case when p_ok then null else photo end);
end;$$;
revoke all on function public.finish_collection_check(uuid,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.finish_collection_check(uuid,timestamptz,boolean) to service_role;

create function public.add_collection_item(p_title text, p_note text, p_photo_path text, p_purchase_id uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); clean_title text:=btrim(coalesce(p_title,'')); clean_note text:=nullif(btrim(coalesce(p_note,'')),''); problem text; new_id uuid;
begin
  if me is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if char_length(clean_title)<1 or char_length(clean_title)>100 then raise exception 'Give the item a name of 1 to 100 characters.'; end if;
  problem:=public.profile_bio_problem(clean_title); if problem is not null then raise exception 'Keep links, emails, phone numbers, social handles and payment apps out of the name.'; end if;
  if clean_note is not null then
    if char_length(clean_note)>300 then raise exception 'Keep the note to 300 characters or fewer.'; end if;
    problem:=public.profile_bio_problem(clean_note); if problem is not null then raise exception '%',replace(problem,'bio','note'); end if;
  end if;
  if p_photo_path is null or p_photo_path !~ ('^'||me::text||'/[0-9a-f-]{36}[.]jpg$') then raise exception 'That photo cannot be used.'; end if;
  if p_purchase_id is not null and not exists(select 1 from public.purchases where id=p_purchase_id and buyer_id=me) then raise exception 'That is not one of your purchases.'; end if;
  if (select count(*) from public.collection_items where owner_id=me)>=100 then raise exception 'Your collection is full (100 items). Remove one to add another.'; end if;
  if (select count(*) from public.collection_items where owner_id=me and created_at>now()-interval '1 day')>=30 then raise exception 'You have added a lot today. Try again tomorrow.'; end if;
  insert into public.collection_items(owner_id,title,note,photo_path,purchase_id) values(me,clean_title,clean_note,p_photo_path,p_purchase_id) returning id into new_id;
  perform public.queue_collection_check(new_id);
  return new_id;
end;$$;
revoke all on function public.add_collection_item(text,text,text,uuid) from public,anon;
grant execute on function public.add_collection_item(text,text,text,uuid) to authenticated;

create function public.update_collection_item(p_id uuid, p_title text, p_note text, p_show boolean) returns void
language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); item public.collection_items; clean_title text:=btrim(coalesce(p_title,'')); clean_note text:=nullif(btrim(coalesce(p_note,'')),''); problem text;
begin
  if me is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select * into item from public.collection_items where id=p_id and owner_id=me;
  if not found then raise exception 'Item not found.'; end if;
  if char_length(clean_title)<1 or char_length(clean_title)>100 then raise exception 'Give the item a name of 1 to 100 characters.'; end if;
  problem:=public.profile_bio_problem(clean_title); if problem is not null then raise exception 'Keep links, emails, phone numbers, social handles and payment apps out of the name.'; end if;
  if clean_note is not null then
    if char_length(clean_note)>300 then raise exception 'Keep the note to 300 characters or fewer.'; end if;
    problem:=public.profile_bio_problem(clean_note); if problem is not null then raise exception '%',replace(problem,'bio','note'); end if;
  end if;
  update public.collection_items set title=clean_title, note=clean_note, show_on_profile=coalesce(p_show,false) where id=p_id;
  if clean_title is distinct from item.title or clean_note is distinct from item.note or item.check_status='removed' then perform public.queue_collection_check(p_id); end if;
end;$$;
revoke all on function public.update_collection_item(uuid,text,text,boolean) from public,anon;
grant execute on function public.update_collection_item(uuid,text,text,boolean) to authenticated;

create function public.remove_collection_item(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare photo text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  delete from public.collection_items where id=p_id and owner_id=auth.uid() returning photo_path into photo;
  return photo;
end;$$;
revoke all on function public.remove_collection_item(uuid) from public,anon;
grant execute on function public.remove_collection_item(uuid) to authenticated;

create function public.my_collection_items() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'note',c.note,'photo_path',c.photo_path,'show_on_profile',c.show_on_profile,'check_status',c.check_status,
    'bought_here',c.purchase_id is not null,'purchase_id',c.purchase_id,'created_at',c.created_at) order by c.created_at desc),'[]'::jsonb)
  from public.collection_items c where c.owner_id=auth.uid();
$$;
revoke all on function public.my_collection_items() from public,anon;
grant execute on function public.my_collection_items() to authenticated;

-- What anyone may see on a profile: shown items that have passed the check.
create function public.public_collection(p_owner uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'note',x.note,'photo_path',x.photo_path,'bought_here',x.bought_here) order by x.created_at desc),'[]'::jsonb)
  from (select c.id,c.title,c.note,c.photo_path,c.purchase_id is not null as bought_here,c.created_at from public.collection_items c
        where c.owner_id=p_owner and c.show_on_profile and c.check_status='ok' order by c.created_at desc limit 30) x;
$$;
revoke all on function public.public_collection(uuid) from public,anon,authenticated;

do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.get_storefront(text)'::regprocedure) into def;
  patched:=replace(def,'''badges'',public.member_badges(p.id),','''badges'',public.member_badges(p.id),''collection'',public.public_collection(p.id),');
  if patched=def then raise exception 'get_storefront did not contain the expected text'; end if;
  execute patched;
end $$;

commit;
