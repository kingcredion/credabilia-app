-- The server now makes the "is this a collectible?" decision itself. Before, the app asked an AI, then told the database whether to hold the listing, and the
-- database believed it: a member could send "don't hold" for a new listing, or release their own held one through edit_listing.
--
-- Now every new listing, and every change to what a listing says or shows, is queued for the server's own check (the check-listing-fit function). The app may
-- still ask for a hold, but it can no longer lift one: only a passing server check after an edit, or an admin, does that. If the AI service is unreachable
-- nothing changes (a new listing stays up, a held one stays held), as before.
begin;

create table public.listing_fit_checks(
  listing_id uuid primary key references public.listings(id) on delete cascade,
  reason_for text not null check (reason_for in ('new','edit')),
  requested_at timestamptz not null default clock_timestamp(),
  claimed_at timestamptz,
  checked_at timestamptz,
  fit text check (fit in ('clear','unsure','unrelated')),
  fit_reason text,
  day date not null default current_date,
  requests_today integer not null default 1
);
alter table public.listing_fit_checks enable row level security;
revoke all on public.listing_fit_checks from public,anon,authenticated;

-- Queues a check and wakes the checker. It never fails the listing or the edit that asked for it. Credabilia's own (operator) items are not checked, and one
-- listing is sent to the AI at most 20 times a day.
create function public.queue_fit_check(p_listing_id uuid, p_for text) returns void
language plpgsql security definer set search_path='' as $$
declare asked integer;
begin
  begin
    if not exists(select 1 from public.listings l where l.id=p_listing_id and not exists(select 1 from public.operators o where o.user_id=l.seller_id)) then return; end if;
    insert into public.listing_fit_checks(listing_id,reason_for) values(p_listing_id,p_for)
      on conflict(listing_id) do update set
        reason_for=excluded.reason_for, requested_at=clock_timestamp(), claimed_at=null, checked_at=null, fit=null, fit_reason=null,
        requests_today=case when listing_fit_checks.day=current_date then listing_fit_checks.requests_today+1 else 1 end, day=current_date
      returning requests_today into asked;
    if asked>20 then
      -- The limit keeps AI costs bounded, but a change that goes unchecked must not go unnoticed: the admin is told, once that day.
      if asked=21 then
        perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Listing Review',
          (select jsonb_build_object('listing_id',l.id,'title',l.title,'price_cents',l.price_cents,'category',l.category,'seller_name',coalesce(p.display_name,'Collector'),
              'reason','Changed more than 20 times today, so the latest changes were not checked automatically.')
            from public.listings l join public.profiles p on p.id=l.seller_id where l.id=p_listing_id));
      end if;
      return;
    end if;
    -- pg_net sends only after this transaction commits, so the listing's photos are saved by then. No secret is needed: the checker acts only on a waiting request.
    perform net.http_post(
      url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/check-listing-fit',
      body:=jsonb_build_object('listing_id',p_listing_id),
      headers:=jsonb_build_object('Content-Type','application/json'),
      timeout_milliseconds:=60000
    );
  exception when others then null;
  end;
end;$$;
revoke all on function public.queue_fit_check(uuid,text) from public,anon,authenticated;

create function public.queue_new_listing_fit_check() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform public.queue_fit_check(new.id,'new');
  return new;
end;$$;
revoke all on function public.queue_new_listing_fit_check() from public,anon,authenticated;
create trigger queue_new_listing_fit_check after insert on public.listings for each row execute function public.queue_new_listing_fit_check();

-- The checker takes a waiting request (once; again only if it did not finish within 5 minutes) and gets what it needs to judge the listing.
create function public.claim_fit_check(p_listing_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare asked timestamptz;
begin
  update public.listing_fit_checks set claimed_at=now()
    where listing_id=p_listing_id and checked_at is null and requests_today<=20 and (claimed_at is null or claimed_at<now()-interval '5 minutes')
    returning requested_at into asked;
  if asked is null then return null; end if;
  return (select jsonb_build_object('requested_at',asked,'title',l.title,'description',l.description,'evidence',l.evidence,'category',l.category,'attributes',l.attributes,
      'photo_path',(select m.path from public.listing_media m where m.listing_id=l.id and m.kind='item' order by m.position limit 1))
    from public.listings l where l.id=p_listing_id);
end;$$;
revoke all on function public.claim_fit_check(uuid) from public,anon,authenticated;
grant execute on function public.claim_fit_check(uuid) to service_role;

-- Records the server's answer and acts on it. An answer about an older version of the listing (the seller edited while it was being checked) is ignored.
create function public.finish_fit_check(p_listing_id uuid, p_requested_at timestamptz, p_fit text, p_reason text) returns text
language plpgsql security definer set search_path='' as $$
declare asked_for text; item public.listings; why text; seller text; outcome text:='kept';
begin
  if p_fit is null or p_fit not in ('clear','unsure','unrelated') then raise exception 'Invalid result.'; end if;
  update public.listing_fit_checks set checked_at=now(), fit=p_fit, fit_reason=nullif(left(btrim(coalesce(p_reason,'')),300),'')
    where listing_id=p_listing_id and requested_at=p_requested_at and checked_at is null
    returning reason_for, fit_reason into asked_for, why;
  if asked_for is null then return 'stale'; end if;
  select * into item from public.listings where id=p_listing_id for update;
  if not found then return 'stale'; end if;

  if p_fit<>'clear' and item.status='active' then
    why:=coalesce(why,'It didn''t clearly look like a collectible.');
    -- An auction people have already bid on is never pulled automatically; the admin is told instead.
    if item.bid_count=0 then
      update public.listings set status='needs_review', needs_review_reason=why where id=p_listing_id;
      outcome:='held';
      perform public.notify_push(item.seller_id,'Your listing needs a quick review','"'||left(item.title,80)||'" is hidden from buyers until it is reviewed.','/?item='||p_listing_id);
    else outcome:='flagged'; end if;
    select display_name into seller from public.profiles where id=item.seller_id;
    begin
      perform public.notify_klaviyo('kingcredion@credabilia.com','Admin Alert: Listing Review',
        jsonb_build_object('listing_id',item.id,'title',item.title,'price_cents',item.price_cents,'category',item.category,'seller_name',coalesce(seller,'Collector'),
          'reason',case when outcome='flagged' then 'Auction with bids, still live: ' else '' end||why));
    exception when others then null;
    end;
  elsif p_fit='clear' and item.status='needs_review' and asked_for='edit' then
    update public.listings set status='active', needs_review_reason=null where id=p_listing_id;
    outcome:='released';
  end if;
  return outcome;
end;$$;
revoke all on function public.finish_fit_check(uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.finish_fit_check(uuid,timestamptz,text,text) to service_role;

-- edit_listing is patched in place (as the reserved-name changes are), so the rest of it stays exactly as it is. The app can still ask for a hold; it can no
-- longer set a listing back to active. A change to what the listing says or shows, or any save of a held one, is checked again by the server.
do $patch$
declare r record; def text; patched integer:=0;
  trusted constant text:='status=case\s+when\s+p_needs_review\s+is\s+null\s+then\s+status\s+when\s+p_needs_review\s+then\s+''needs_review''\s+else\s+''active''\s+end,\s*needs_review_reason=case\s+when\s+p_needs_review\s+is\s+null\s+then\s+needs_review_reason\s+else\s+nullif\(btrim\(coalesce\(p_needs_review_reason,''''\)\),''''\)\s+end,';
  ending constant text:='\s*end;\s*\$function\$\s*$';
begin
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='edit_listing' loop
    def:=pg_get_functiondef(r.oid);
    if def !~ trusted or def !~ ending then raise exception 'edit_listing: the lines to replace were not found'; end if;
    def:=regexp_replace(def,trusted,
      'status=case when p_needs_review is true then ''needs_review'' else status end,'||chr(10)||
      '   needs_review_reason=case when p_needs_review is true then coalesce(nullif(btrim(coalesce(p_needs_review_reason,'''')),''''),needs_review_reason) else needs_review_reason end,');
    def:=regexp_replace(def,ending,chr(10)||' if substantive or item.status=''needs_review'' then perform public.queue_fit_check(p_id,''edit''); end if;'||chr(10)||'end;$function$');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'edit_listing was not found'; end if;
end;$patch$;

commit;
