-- Every account is a profile: a public page at credabilia.com/<link> with a name, an optional photo and a short bio. Sellers' pages also show their listings and reviews.
--   * every account gets a link automatically (member-xxxxxx); a seller can still choose a store name later (update_store_slug)
--   * bio (300 characters) and photo (one small JPEG per member in the public `avatars` bucket)
--   * the bio keeps contact details, other platforms and payment apps out, so deals and payments stay inside Credabilia (profile_bio_problem; mirrored in src/profileRules.js)
--   * messages and item pages can point at the person's page (counterparty_slug / seller_slug)
--   * the operator can clear a photo and bio (admin_clear_profile_content), and a deleted or banned account's page is gone
begin;

alter table public.profiles add column bio text check (bio is null or char_length(bio) <= 300);
alter table public.profiles add column avatar_path text;
alter table public.profiles add column moderation_note text; -- set when the automatic check removes a photo or bio (see the next migration); cleared by the member's next save

-- Automatic links ---------------------------------------------------------------------------------------------------------------
create function public.next_member_slug() returns text
language plpgsql set search_path='' as $$
declare candidate text; tries integer:=0;
begin
  loop
    candidate:='member-'||substr(md5(random()::text||clock_timestamp()::text||tries::text),1,6);
    exit when not exists(select 1 from public.profiles where slug=candidate);
    tries:=tries+1;
    if tries>25 then raise exception 'Could not create a profile link.'; end if;
  end loop;
  return candidate;
end;$$;
revoke all on function public.next_member_slug() from public,anon,authenticated;

create function public.set_member_slug() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.slug is null then new.slug:=public.next_member_slug(); end if;
  return new;
end;$$;
create trigger profiles_set_slug before insert on public.profiles for each row execute function public.set_member_slug();

update public.profiles set slug=public.next_member_slug() where slug is null and deleted_at is null;

-- A deleted account leaves nothing public behind.
create function public.clear_deleted_profile() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then new.bio:=null; new.avatar_path:=null; end if;
  return new;
end;$$;
create trigger profiles_clear_on_delete before update of deleted_at on public.profiles for each row execute function public.clear_deleted_profile();

-- The names of the new pages can never be a member's link (the old list is patched in place, like the earlier reservations).
do $patch$
declare r record; def text; patched integer:=0;
begin
  if exists(select 1 from public.profiles where slug in ('account','profile','settings')) then raise exception 'a member already uses one of the reserved names'; end if;
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='update_store_slug' loop
    def:=pg_get_functiondef(r.oid);
    if position('''help''' in def)=0 then raise exception 'update_store_slug: the reserved list was not found'; end if;
    if position('''account''' in def)>0 then raise exception 'update_store_slug: these names are already reserved'; end if;
    def:=replace(def,'''help''','''help'',''account'',''profile'',''settings''');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'update_store_slug was not found'; end if;
end;$patch$;

-- Bio rules -----------------------------------------------------------------------------------------------------------------------
-- Returns what is wrong with a bio, or null. Contact details, social handles, other platforms and payment apps do not belong in a bio.
create function public.profile_bio_problem(p_bio text) returns text
language plpgsql immutable set search_path='' as $$
declare t text:=coalesce(p_bio,'');
begin
  if char_length(t)>300 then return 'Keep your bio to 300 characters or fewer.'; end if;
  if t ~* '(https?://|www[.])' or t ~* '[a-z0-9-]+[.](com|net|org|io|co|app|me|ly|gg|tv|us|info|biz|xyz|shop|store)([^a-z0-9]|$)'
     or t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+' or t ~* '(^|[^a-z0-9])@[a-z0-9_.]{2,}'
     or t ~ '([0-9][ .()-]*){10,}'
     or t ~* '(whatsapp|telegram|venmo|zelle|cash ?app|paypal|instagram|facebook|snapchat|tiktok|discord)' then
    return 'Keep links, emails, phone numbers, social handles and payment apps out of your bio. Credabilia keeps deals and payments inside the app.';
  end if;
  return null;
end;$$;

create function public.update_profile_details(p_display_name text, p_bio text) returns void
language plpgsql security definer set search_path='' as $$
declare clean_name text:=btrim(coalesce(p_display_name,'')); clean_bio text:=nullif(btrim(coalesce(p_bio,'')),''); problem text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if char_length(clean_name)<1 or char_length(clean_name)>100 then raise exception 'Use a display name between 1 and 100 characters.'; end if;
  problem:=public.profile_bio_problem(clean_bio);
  if problem is not null then raise exception '%',problem; end if;
  update public.profiles set display_name=clean_name, bio=clean_bio, moderation_note=null where id=auth.uid();
end;$$;
revoke all on function public.update_profile_details(text,text) from public,anon;
grant execute on function public.update_profile_details(text,text) to authenticated;

-- Photos --------------------------------------------------------------------------------------------------------------------------
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('avatars','avatars',true,1048576,array['image/jpeg']) on conflict (id) do nothing;
create policy avatar_upload_own on storage.objects for insert to authenticated
with check(bucket_id='avatars' and split_part(name,'/',1)=auth.uid()::text and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}[.]jpg$');
create policy avatar_remove_own on storage.objects for delete to authenticated
using(bucket_id='avatars' and split_part(name,'/',1)=auth.uid()::text);

create function public.set_profile_avatar(p_path text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_path is null or p_path !~ ('^'||auth.uid()::text||'/[0-9a-f-]{36}[.]jpg$') then raise exception 'That photo cannot be used.'; end if;
  update public.profiles set avatar_path=p_path, moderation_note=null where id=auth.uid();
end;$$;
revoke all on function public.set_profile_avatar(text) from public,anon;
grant execute on function public.set_profile_avatar(text) to authenticated;

create function public.clear_profile_avatar() returns text
language plpgsql security definer set search_path='' as $$
declare old text;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  select avatar_path into old from public.profiles where id=auth.uid();
  update public.profiles set avatar_path=null where id=auth.uid();
  return old;
end;$$;
revoke all on function public.clear_profile_avatar() from public,anon;
grant execute on function public.clear_profile_avatar() to authenticated;

-- The operator can take a photo and bio down (the person can add new ones; a repeat is a ban).
create function public.admin_clear_profile_content(p_user_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Not authorized' using errcode='42501'; end if;
  update public.profiles set bio=null, avatar_path=null where id=p_user_id;
  if not found then raise exception 'Profile not found.'; end if;
end;$$;
revoke all on function public.admin_clear_profile_content(uuid) from public,anon;
grant execute on function public.admin_clear_profile_content(uuid) to authenticated;

-- The public page ----------------------------------------------------------------------------------------------------------------
create or replace function public.get_storefront(p_slug text) returns jsonb
language sql stable security definer set search_path='' as $$
  select (select jsonb_build_object(
    'id',p.id,'display_name',p.display_name,'slug',p.slug,'member_since',p.created_at,'bio',p.bio,'avatar_path',p.avatar_path,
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

-- Messages and item pages can point at the person's page --------------------------------------------------------------
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.list_conversations()'::regprocedure) into def;
  patched:=replace(def,'''counterparty_name'',case when c.buyer_id=auth.uid() then seller.display_name else buyer.display_name end,',
    '''counterparty_name'',case when c.buyer_id=auth.uid() then seller.display_name else buyer.display_name end,'
    ||'''counterparty_slug'',case when c.buyer_id=auth.uid() then seller.slug else buyer.slug end,'
    ||'''counterparty_avatar_path'',case when c.buyer_id=auth.uid() then seller.avatar_path else buyer.avatar_path end,');
  if patched=def then raise exception 'list_conversations did not contain the expected counterparty line'; end if;
  execute patched;
end;
$patch$;

do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.browse_listings_with_certificates(integer,timestamp with time zone,uuid)'::regprocedure) into def;
  patched:=replace(def,'''seller_member_since'',p.created_at,','''seller_member_since'',p.created_at,''seller_slug'',p.slug,''seller_avatar_path'',p.avatar_path,');
  if patched=def then raise exception 'browse_listings_with_certificates did not contain the expected seller line'; end if;
  execute patched;
end;
$patch$;

commit;
