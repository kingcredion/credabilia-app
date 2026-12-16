-- The SEO tab can finish or skip a suggestion, tell new suggestions from old ones, and ask for a fresh check.
begin;
create schema if not exists seo_internal; -- already there in production; test databases skip the file that scheduled the daily brief
create table seo_internal.closed (
  kind text not null check(kind in ('page','article')),
  target text not null,
  status text not null check(status in ('done','skipped')),
  data_day date not null,
  closed_on date not null default (now() at time zone 'America/Los_Angeles')::date,
  primary key(kind, target)
);
create table seo_internal.refreshes (
  step text primary key check(step in ('sync','review')),
  requested_at timestamptz not null default now()
);
revoke all on seo_internal.closed, seo_internal.refreshes from public,anon,authenticated;
alter table seo_internal.closed enable row level security;
alter table seo_internal.refreshes enable row level security;

-- Finished or skipped ideas stay out of the next review. A skipped page may come back after four weeks.
create or replace function public.seo_claim_brief() returns jsonb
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
    select * from public.seo_query_window(28) w where query !~ '(@|[0-9]{7})' and length(query)<=120
      and not exists(select from seo_internal.closed c where c.kind='article' and c.target=w.query)
  ), ranked as (
    select p.*,case when p.clicks=0 and p.impressions>=20 then 0
      when exists(select from q where q.page=p.page and q.impressions>=10 and q.avg_position between 8 and 20) then 1
      else 2 end priority
    from public.seo_page_window(28) p
    where p.page ~ '^https://credabilia[.]com/([a-z0-9_-]+/)*[a-z0-9_-]*$' and p.impressions>0
      and not exists(select from seo_internal.edits e where e.page=p.page and e.changed_on>=newest-7)
      and not exists(select from seo_internal.closed c where c.kind='page' and c.target=p.page and c.closed_on>=newest-28)
    order by priority, p.impressions desc, p.page limit 6
  )
  select coalesce(jsonb_agg((to_jsonb(p)-'priority') || jsonb_build_object('queries',coalesce((
    select jsonb_agg(to_jsonb(s)) from (
      select query,clicks,impressions,avg_position from q where q.page=p.page order by impressions desc,query limit 5
    ) s),'[]'::jsonb)) order by p.priority,p.impressions desc,p.page),'[]'::jsonb) into candidates from ranked p;

  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into phrases from (
    select query,sum(clicks) clicks,sum(impressions) impressions,
      round(sum(avg_position*impressions)/nullif(sum(impressions),0),1) avg_position
    from public.seo_query_window(28) w where query !~ '(@|[0-9]{7})' and length(query)<=120
      and not exists(select from seo_internal.closed c where c.kind='article' and c.target=w.query)
    group by query order by sum(impressions) desc, query limit 12
  ) t;
  return totals || jsonb_build_object('newest_day',newest,'pages',candidates,'top_queries',phrases);
end;$$;

create or replace function public.admin_seo_brief() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare latest jsonb; saved jsonb; comparisons jsonb; first_seen jsonb; closed jsonb;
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
  -- When each suggestion first appeared, so the screen can tell new ones from repeats.
  select coalesce(jsonb_object_agg(target,seen),'{}'::jsonb) into first_seen from (
    select s.target, min(b.completed_at) seen from seo_internal.briefs b
    cross join lateral (
      select a->>'page' target from jsonb_array_elements(b.document->'actions') a
      union all select a->>'query' from jsonb_array_elements(b.document->'articles') a) s
    where b.status='ready' and b.data_day>=(saved->>'data_day')::date-28 group by s.target
  ) f;
  select coalesce(jsonb_agg(jsonb_build_object('kind',c.kind,'target',c.target,'status',c.status,'closed_on',c.closed_on)),'[]'::jsonb)
    into closed from seo_internal.closed c;
  return jsonb_build_object('latest',latest,'saved',saved,'tracked',comparisons,'first_seen',first_seen,'closed',closed);
end;$$;

-- Pages that were edited keep using admin_track_seo_edit, which also measures before and after.
create function public.admin_close_seo_suggestion(p_day date, p_kind text, p_target text, p_status text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  if p_status is null then
    delete from seo_internal.closed where kind=p_kind and target=p_target;
    return;
  end if;
  if not exists(select from seo_internal.briefs b
    cross join lateral jsonb_array_elements(b.document->(case p_kind when 'page' then 'actions' when 'article' then 'articles' end)) a
    where b.status='ready' and b.data_day=p_day and a->>(case p_kind when 'page' then 'page' else 'query' end)=p_target) then
    raise exception 'Unknown recommendation';
  end if;
  insert into seo_internal.closed(kind,target,status,data_day) values(p_kind,p_target,p_status,p_day)
    on conflict(kind,target) do update set status=excluded.status,data_day=excluded.data_day,closed_on=excluded.closed_on;
end;$$;

-- The Refresh button starts the same two jobs as the nightly schedule. It cannot choose pages, models or dates,
-- and seo_claim_brief still allows one AI review per day of Google data and one per calendar day.
create function public.admin_seo_refresh(p_step text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare newest date; asked timestamptz; last_ok timestamptz; today date:=(now() at time zone 'UTC')::date;
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  if p_step is null or p_step not in ('sync','review') then raise exception 'Unknown step'; end if;
  perform pg_advisory_xact_lock(hashtext('admin_seo_refresh'));
  select requested_at into asked from seo_internal.refreshes where step=p_step;

  if p_step='sync' then
    select ran_at into last_ok from (select ran_at,status from public.seo_sync_log order by id desc limit 1) s
      where status='ok' and ran_at>now()-interval '10 minutes';
    if last_ok is not null then return jsonb_build_object('state','recent','since',last_ok); end if;
    if asked>now()-interval '2 minutes' then return jsonb_build_object('state','started','since',asked); end if;
  else
    select max(day) into newest from public.seo_search_daily where page='' and query='';
    if newest is null then return jsonb_build_object('state','no_data'); end if;
    if exists(select from seo_internal.briefs where data_day=newest and status='ready') then return jsonb_build_object('state','current','data_day',newest); end if;
    if exists(select from seo_internal.briefs where status='running' and started_at>now()-interval '10 minutes')
      or asked>now()-interval '2 minutes' then return jsonb_build_object('state','started','data_day',newest); end if;
    -- A review that failed or stopped halfway may be tried again.
    delete from seo_internal.briefs where status<>'ready' and (data_day=newest or run_day=today);
    if exists(select from seo_internal.briefs where run_day=today) then return jsonb_build_object('state','tomorrow','data_day',newest); end if;
  end if;

  insert into seo_internal.refreshes(step,requested_at) values(p_step,now()) on conflict(step) do update set requested_at=excluded.requested_at;
  perform net.http_post(
    url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/'||case p_step when 'sync' then 'seo-search-console-sync' else 'seo-daily-brief' end,
    headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key')),
    body:='{}'::jsonb,timeout_milliseconds:=100000);
  return jsonb_build_object('state','started','since',now(),'data_day',newest);
end;$$;

revoke all on function public.admin_close_seo_suggestion(date,text,text,text), public.admin_seo_refresh(text) from public,anon;
grant execute on function public.admin_close_seo_suggestion(date,text,text,text), public.admin_seo_refresh(text) to authenticated;
commit;
