-- Admin review: an extra trust signal beside the evidence and community scores. A Credabilia admin checks a listing's photos and details; buyers then see
-- "Reviewed by Credabilia" with the checks. It blocks nothing: listing, buying and seller payouts work the same with or without it, it adds no points to the
-- score, and it is not authentication. Changing the listing's photos or details removes it. An admin can instead ask the seller for a change.
begin;

create table public.listing_admin_reviews(
  listing_id uuid primary key references public.listings(id) on delete cascade,
  outcome text not null check (outcome in ('reviewed','changes')),
  checks jsonb not null default '{}',
  note text,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz not null default now()
);
alter table public.listing_admin_reviews enable row level security;
revoke all on public.listing_admin_reviews from public,anon,authenticated;

-- What was reviewed has changed, so the review (or the request for a change) no longer describes the listing. Watching the tables covers every way of editing.
-- Price, shipping and status changes keep it. So does the automatic background removal, which only re-saves a photo that is already there.
create function public.reset_listing_review() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='listings' then delete from public.listing_admin_reviews where listing_id=new.id;
  elsif tg_op='INSERT' then delete from public.listing_admin_reviews where listing_id=new.listing_id;
  else delete from public.listing_admin_reviews where listing_id=old.listing_id;
  end if;
  return null;
end;$$;
revoke all on function public.reset_listing_review() from public,anon,authenticated;
create trigger reset_listing_review_on_details after update on public.listings for each row
  when ((old.title,old.description,old.category,old.evidence,old.certificate_issuer,old.certificate_number,old.certificate_company,old.attributes)
    is distinct from (new.title,new.description,new.category,new.evidence,new.certificate_issuer,new.certificate_number,new.certificate_company,new.attributes))
  execute function public.reset_listing_review();
create trigger reset_listing_review_on_photos after insert or delete on public.listing_media for each row execute function public.reset_listing_review();

-- What a listing page shows. Everyone sees "reviewed" or "not reviewed yet"; only the seller (and admins) see a request for a change.
create function public.get_listing_review(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare item public.listings; review public.listing_admin_reviews; mine boolean; own boolean;
begin
  select * into item from public.listings where id=p_id;
  if not found then return null; end if;
  mine:=auth.uid() is not null and (item.seller_id=auth.uid() or public.is_operator());
  if item.status not in ('active','pending','sold') and not mine then return null; end if;
  own:=exists(select 1 from public.operators where user_id=item.seller_id);
  select * into review from public.listing_admin_reviews where listing_id=p_id;
  if review.outcome='reviewed' then return jsonb_build_object('status','reviewed','reviewed_at',review.decided_at,'checks',review.checks,'own_item',own); end if;
  if review.outcome='changes' and mine then return jsonb_build_object('status','changes','note',review.note,'requested_at',review.decided_at,'own_item',own); end if;
  return jsonb_build_object('status','none','own_item',own);
end;$$;
revoke all on function public.get_listing_review(uuid) from public;
grant execute on function public.get_listing_review(uuid) to anon,authenticated;

-- The admin's list: every live listing with its review state. Other members' items come first, the most expensive at the top.
create function public.admin_listing_review_queue() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Not authorized' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(row_data order by own_item, price_cents desc, created_at desc) from (
    select l.price_cents, l.created_at, exists(select 1 from public.operators o where o.user_id=l.seller_id) as own_item,
      jsonb_build_object('id',l.id,'title',l.title,'description',l.description,'category',l.category,'price_cents',l.price_cents,'evidence',l.evidence,'attributes',l.attributes,
        'seller_name',p.display_name,'own_item',exists(select 1 from public.operators o where o.user_id=l.seller_id),
        'certificate_issuer',l.certificate_issuer,'certificate_number',l.certificate_number,'certificate_company',l.certificate_company,'certificate_checked_at',l.certificate_checked_at,
        'signature_ai_label',l.signature_ai_label,'signature_ai_note',l.signature_ai_note,'updated_at',l.updated_at,
        'review',case when r.listing_id is null then 'none' else r.outcome end,'review_note',r.note,'decided_at',r.decided_at,
        'media',coalesce((select jsonb_agg(jsonb_build_object('path',m.path,'kind',m.kind) order by m.position) from public.listing_media m where m.listing_id=l.id),'[]'::jsonb)) as row_data
    from public.listings l join public.profiles p on p.id=l.seller_id left join public.listing_admin_reviews r on r.listing_id=l.id
    where l.status='active' and not public.is_app_review_account(l.seller_id)
  ) q),'[]'::jsonb);
end;$$;
revoke all on function public.admin_listing_review_queue() from public,anon;
grant execute on function public.admin_listing_review_queue() to authenticated;

-- p_seen is the listing's updated_at as the admin saw it, so nobody can approve a version they did not look at.
create function public.admin_mark_listing_reviewed(p_id uuid, p_checks jsonb, p_seen timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare item public.listings; has_certificate boolean; has_signature boolean; wanted jsonb;
begin
  if not public.is_operator() then raise exception 'Not authorized' using errcode='42501'; end if;
  select * into item from public.listings where id=p_id for update;
  if not found or item.status<>'active' then raise exception 'Only a live listing can be reviewed.'; end if;
  if item.updated_at is distinct from p_seen then raise exception 'This listing changed while you were looking. Reload and check it again.'; end if;
  has_certificate:=item.certificate_issuer is not null;
  has_signature:=exists(select 1 from public.listing_media where listing_id=p_id and kind='signature');
  -- Every check that applies must pass; one that cannot apply is recorded as such. A problem means asking for a change, not a review.
  wanted:=jsonb_build_object('photos_match','pass','photos_clear','pass',
    'certificate_matches',case when has_certificate then 'pass' else 'na' end,'signature_matches',case when has_signature then 'pass' else 'na' end);
  if p_checks is distinct from wanted then raise exception 'Tick every check that applies. If something is wrong, ask the seller for a change instead.'; end if;
  insert into public.listing_admin_reviews(listing_id,outcome,checks,note,decided_by,decided_at) values(p_id,'reviewed',wanted,null,auth.uid(),now())
    on conflict(listing_id) do update set outcome='reviewed',checks=excluded.checks,note=null,decided_by=excluded.decided_by,decided_at=now();
  if item.seller_id<>auth.uid() then
    perform public.notify_push(item.seller_id,'Reviewed by Credabilia','"'||left(item.title,80)||'" now shows an admin review.','/?item='||p_id);
  end if;
end;$$;
revoke all on function public.admin_mark_listing_reviewed(uuid,jsonb,timestamptz) from public,anon;
grant execute on function public.admin_mark_listing_reviewed(uuid,jsonb,timestamptz) to authenticated;

create function public.admin_request_listing_changes(p_id uuid, p_note text, p_seen timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare item public.listings; clean text:=btrim(coalesce(p_note,''));
begin
  if not public.is_operator() then raise exception 'Not authorized' using errcode='42501'; end if;
  if length(clean)<5 or length(clean)>500 then raise exception 'Say what to change, in 5 to 500 characters.'; end if;
  select * into item from public.listings where id=p_id for update;
  if not found or item.status<>'active' then raise exception 'Only a live listing can be reviewed.'; end if;
  if item.updated_at is distinct from p_seen then raise exception 'This listing changed while you were looking. Reload and check it again.'; end if;
  insert into public.listing_admin_reviews(listing_id,outcome,checks,note,decided_by,decided_at) values(p_id,'changes','{}',clean,auth.uid(),now())
    on conflict(listing_id) do update set outcome='changes',checks='{}',note=excluded.note,decided_by=excluded.decided_by,decided_at=now();
  if item.seller_id<>auth.uid() then
    perform public.notify_push(item.seller_id,'Credabilia asked for a change','"'||left(item.title,60)||'": '||left(clean,120),'/?item='||p_id);
  end if;
end;$$;
revoke all on function public.admin_request_listing_changes(uuid,text,timestamptz) from public,anon;
grant execute on function public.admin_request_listing_changes(uuid,text,timestamptz) to authenticated;

-- Takes back a review or a request made by mistake.
create function public.admin_clear_listing_review(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Not authorized' using errcode='42501'; end if;
  delete from public.listing_admin_reviews where listing_id=p_id;
end;$$;
revoke all on function public.admin_clear_listing_review(uuid) from public,anon;
grant execute on function public.admin_clear_listing_review(uuid) to authenticated;

-- The bell: a seller with a change request sees it until they edit the listing (which removes the request) or the listing is no longer up.
do $patch$
declare r record; def text; patched integer:=0;
  tail constant text:='\)\s*x;';
begin
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='my_notifications' loop
    def:=pg_get_functiondef(r.oid);
    if (select count(*) from regexp_matches(def,tail,'g'))<>1 then raise exception 'my_notifications: the end of the list was not found'; end if;
    if position('listing_admin_reviews' in def)>0 then raise exception 'my_notifications: already shows change requests'; end if;
    def:=regexp_replace(def,tail,
$branch$
    union all

    select 'listing_changes', 'seller', null::uuid, l.id, l.title,
      'Credabilia asked for a change to "'||l.title||'"', ar.decided_at, null::uuid, null::timestamptz
    from public.listing_admin_reviews ar join public.listings l on l.id=ar.listing_id
    where l.seller_id=auth.uid() and ar.outcome='changes' and l.status='active'
  ) x;$branch$);
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'my_notifications was not found'; end if;
end;$patch$;

commit;
