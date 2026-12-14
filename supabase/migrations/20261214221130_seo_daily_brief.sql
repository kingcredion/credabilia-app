-- Insights only. Keep the Google import, the existing report and all public content independent.
begin;
create schema if not exists seo_internal;
revoke all on schema seo_internal from public, anon, authenticated;
create table seo_internal.briefs (
  data_day date primary key,
  run_day date not null unique default (now() at time zone 'UTC')::date,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running' check(status in ('running','ready','failed')),
  issue text,
  document jsonb
);
create table seo_internal.edits (
  page text not null,
  changed_on date not null default (now() at time zone 'America/Los_Angeles')::date,
  data_day date not null references seo_internal.briefs(data_day),
  source text not null check(source in ('detected','operator')),
  primary key(page, data_day)
);
revoke all on all tables in schema seo_internal from public,anon,authenticated;
alter table seo_internal.briefs enable row level security;
alter table seo_internal.edits enable row level security;

-- A single transaction claims fresh Google data before any model usage. No AI call from a browser.
create function public.seo_claim_brief() returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  newest date; totals jsonb; candidates jsonb; phrases jsonb;
begin
  if not coalesce((select status='ok' and rows_saved>0 and (ran_at at time zone 'UTC')::date=(now() at time zone 'UTC')::date
    from public.seo_sync_log order by id desc limit 1),false) then return null; end if;
  select max(day) into newest from public.seo_search_daily where page='' and query='';
  if newest is null or newest <> (select max(day) from public.seo_search_daily) then return null; end if;
  insert into seo_internal.briefs(data_day) values(newest) on conflict do nothing;
  if not found then return null; end if;

  select jsonb_object_agg(period,stats) into totals from (
    select case when day>newest-7 then 'last_7_days' else 'previous_7_days' end period,
      jsonb_build_object('clicks',sum(clicks),'impressions',sum(impressions),
        'position',round(sum(avg_position*impressions)/nullif(sum(impressions),0),1)) stats
    from public.seo_search_daily where query='' and page='' and day>newest-14 group by 1
  ) t;

  -- Search terms are only a subset of page views. Never add them to page or site totals.
  with q as materialized (
    select * from public.seo_query_window(28) where query !~ '(@|[0-9]{7})' and length(query)<=120
  ), ranked as (
    select p.*,case when p.clicks=0 and p.impressions>=20 then 0
      when exists(select from q where q.page=p.page and q.impressions>=10 and q.avg_position between 8 and 20) then 1
      else 2 end priority
    from public.seo_page_window(28) p
    where p.page ~ '^https://credabilia[.]com/([a-z0-9_-]+/)*[a-z0-9_-]*$' and p.impressions>0
      and not exists(select from seo_internal.edits e where e.page=p.page and e.changed_on>=newest-7)
    order by priority, p.impressions desc, p.page limit 6
  )
  select coalesce(jsonb_agg((to_jsonb(p)-'priority') || jsonb_build_object('queries',coalesce((
    select jsonb_agg(to_jsonb(s)) from (
      select query,clicks,impressions,avg_position from q where q.page=p.page order by impressions desc,query limit 5
    ) s),'[]'::jsonb)) order by p.priority,p.impressions desc,p.page),'[]'::jsonb) into candidates from ranked p;

  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into phrases from (
    select query,sum(clicks) clicks,sum(impressions) impressions,
      round(sum(avg_position*impressions)/nullif(sum(impressions),0),1) avg_position
    from public.seo_query_window(28) where query !~ '(@|[0-9]{7})' and length(query)<=120
    group by query order by sum(impressions) desc, query limit 12
  ) t;
  return totals || jsonb_build_object('newest_day',newest,'pages',candidates,'top_queries',phrases);
end;$$;
revoke all on function public.seo_claim_brief() from public,anon,authenticated;
grant execute on function public.seo_claim_brief() to service_role;

create function public.seo_finish_brief(p_day date,p_document jsonb,p_issue text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if p_issue is null and (p_document is null or jsonb_typeof(p_document->'actions') is distinct from 'array'
    or jsonb_typeof(p_document->'articles') is distinct from 'array' or jsonb_typeof(p_document->'evidence') is distinct from 'array'
    or coalesce(p_document->>'model','')='' or octet_length(p_document::text)>150000) then
    raise exception 'Invalid SEO brief';
  end if;
  update seo_internal.briefs set completed_at=now(), status=case when p_issue is null then 'ready' else 'failed' end,
    issue=left(p_issue,40),document=case when p_issue is null then p_document end
    where data_day=p_day and status='running';
  if not found then return false; end if;
  if p_issue is null then
    -- Record a match only if the old public text was different from the suggestion.
    -- Exact matches on revisited pages are observations, not deployment timestamps.
    insert into seo_internal.edits(page,data_day,source)
    select distinct on (prior->>'page') prior->>'page', b.data_day, 'detected'
    from seo_internal.briefs b
    cross join lateral jsonb_array_elements(b.document->'actions') prior
    cross join lateral jsonb_array_elements(b.document->'evidence') old_page
    cross join lateral jsonb_array_elements(p_document->'evidence') new_page
    where b.status='ready' and b.data_day between p_day-14 and p_day-1
      and prior->>'page'=old_page->>'page' and prior->>'page'=new_page->>'page'
      and ((old_page->>'title'<>prior->>'title' and prior->>'title'=new_page->>'title' and length(prior->>'title')>0)
        or (old_page->>'description'<>prior->>'description' and prior->>'description'=new_page->>'description' and length(prior->>'description')>0))
      and not exists(select from seo_internal.edits e where e.page=prior->>'page' and e.changed_on>=p_day-14)
    order by prior->>'page', b.data_day desc on conflict do nothing;
  end if;
  return true;
end;$$;
revoke all on function public.seo_finish_brief(date,jsonb,text) from public,anon,authenticated;
grant execute on function public.seo_finish_brief(date,jsonb,text) to service_role;

-- An operator can also record a content or internal-link edit that changed the proposed wording.
create function public.admin_track_seo_edit(p_day date,p_page text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  if not exists(select from seo_internal.briefs b cross join lateral jsonb_array_elements(b.document->'actions') a
    where b.status='ready' and b.data_day=p_day and a->>'page'=p_page) then raise exception 'Unknown recommendation'; end if;
  insert into seo_internal.edits(page,data_day,source) values(p_page,p_day,'operator') on conflict do nothing;
end;$$;
revoke all on function public.admin_track_seo_edit(date,text) from public,anon;
grant execute on function public.admin_track_seo_edit(date,text) to authenticated;

-- Compare the seven complete search days before and after an edit, excluding the day of the change.
-- Missing site days mean the window is incomplete. Never present that as a loss of traffic.
create function public.admin_seo_brief() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare latest jsonb; saved jsonb; comparisons jsonb;
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  select to_jsonb(r) into latest from (
    select data_day,started_at,completed_at,issue,
      case when status='running' and started_at<now()-interval '10 minutes' then 'interrupted' else status end as status
    from seo_internal.briefs order by data_day desc limit 1
  ) r;
  select document || jsonb_build_object('data_day',data_day,'generated_at',completed_at) into saved
    from seo_internal.briefs where status='ready' order by data_day desc limit 1;

  with tracked as (
    select * from seo_internal.edits order by changed_on desc,page limit 12
  ), periods as (
    select e.*, w.label, w.first_day, w.first_day+6 last_day
    from tracked e cross join lateral (values ('before',e.changed_on-7),('after',e.changed_on+1)) w(label,first_day)
  ), stats as (
    select p.*,jsonb_build_object('start',first_day,'end',last_day,'days',count(s.day),
      'impressions',case when count(s.day)=7 then coalesce(sum(d.impressions),0) end,
      'clicks',case when count(s.day)=7 then coalesce(sum(d.clicks),0) end,
      'position',case when count(s.day)=7 then round(sum(d.avg_position*d.impressions)/nullif(sum(d.impressions),0),1) end) as period
    from periods p
    left join public.seo_search_daily s on s.day between p.first_day and p.last_day and s.page='' and s.query=''
    left join public.seo_search_daily d on d.day=s.day and d.query='' and d.page=p.page
    group by p.page,p.changed_on,p.data_day,p.source,p.label,p.first_day,p.last_day
  )
  select coalesce(jsonb_agg(to_jsonb(x) order by changed_on desc,page),'[]'::jsonb) into comparisons from (
    select page,changed_on,data_day,source,jsonb_object_agg(label,period) windows from stats group by page,changed_on,data_day,source
  ) x;
  return jsonb_build_object('latest',latest,'saved',saved,'tracked',comparisons);
end;$$;
revoke all on function public.admin_seo_brief() from public,anon;
grant execute on function public.admin_seo_brief() to authenticated;

-- Run after the 08:15 UTC Google import. No changes to its credentials, code or schedule.
select cron.schedule('seo-daily-brief','35 8 * * *',$job$
  select net.http_post(url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/seo-daily-brief',
    headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key')),
    body:='{}'::jsonb,timeout_milliseconds:=100000);
$job$);
commit;
