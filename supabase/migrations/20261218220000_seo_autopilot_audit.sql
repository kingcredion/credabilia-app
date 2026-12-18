-- Fixes from the audit of the SEO autopilot, before its first verdicts.
begin;

-- The guides a changed guide is compared with: ones nobody touched around the change AND that Google already showed before it. Without that
-- second rule every newly launched guide counts as growth of the comparison group, and a healthy guide looks as if it fell behind.
create function seo_internal.autopilot_others(p_from date, p_to date, p_changed date, p_look int, p_page text) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('clicks',coalesce(sum(d.clicks),0),'impressions',coalesce(sum(d.impressions),0),
    'position',round(sum(d.avg_position*d.impressions)/nullif(sum(d.impressions),0),1))
  from public.seo_search_daily d
  where d.query='' and d.day between p_from and p_to and d.page like 'https://credabilia.com/autograph/%' and d.page<>'https://credabilia.com'||p_page
    and exists(select from public.seo_search_daily b where b.page=d.page and b.query='' and b.impressions>0 and b.day between p_changed-14 and p_changed-1)
    and not exists(select from seo_internal.autopilot_changes a where 'https://credabilia.com'||a.page=d.page and a.applied_on between p_changed-16 and p_changed+p_look)
    and not exists(select from seo_internal.edits e where e.page=d.page and e.changed_on between p_changed-16 and p_changed+p_look);
$$;
revoke all on function seo_internal.autopilot_others(date,date,date,int,text) from public, anon, authenticated;

create or replace function public.seo_autopilot_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date; doc jsonb; a jsonb; v_page text; why text;
  due jsonb; actions jsonb:='[]'::jsonb; skipped jsonb:='[]'::jsonb; rising jsonb:='[]'::jsonb;
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('enabled',false); end if;
  select max(day) into newest from public.seo_search_daily where page='' and query='';
  if newest is not null then perform seo_internal.trends_scan(newest); end if;
  -- Results are read 16 days after a change, then at 30 and 44 days for a guide with too few searches to tell. The fixed steps matter:
  -- looking every day until something seems clear would call luck a win.
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'page',c.page,'look',c.look,
    'guide',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,null),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+c.look,'https://credabilia.com'||c.page,null)),
    'others',jsonb_build_object(
      'before',seo_internal.autopilot_others(c.applied_on-14,c.applied_on-1,c.applied_on,c.look,c.page),
      'after',seo_internal.autopilot_others(c.applied_on+3,c.applied_on+c.look,c.applied_on,c.look,c.page))) order by c.id),'[]'::jsonb)
    into due from (select x.id,x.page,x.applied_on,case when newest>=x.applied_on+44 then 44 when newest>=x.applied_on+30 then 30 else 16 end look
      from seo_internal.autopilot_changes x where x.status='live' and newest>=x.applied_on+16) c;
  select document into doc from seo_internal.briefs where status='ready' and data_day=newest;
  -- The morning review comes first. On a day it could not be written, the day's rising searches go ahead without it.
  if newest is not null and exists(select from seo_internal.briefs where data_day=newest and status in ('ready','failed'))
     and not exists(select from seo_internal.autopilot_runs where data_day=newest) then
    for a in select * from jsonb_array_elements(coalesce(doc->'actions','[]'::jsonb)) loop
      v_page:=substring(a->>'page' from '^https://credabilia[.]com(/autograph/[a-z0-9]+(?:-[a-z0-9]+)*)$');
      if v_page is null then
        skipped:=skipped||jsonb_build_object('page',left(a->>'page',200),'reason','only autograph guides are changed automatically');
        continue;
      end if;
      why:=seo_internal.autopilot_busy(v_page,today);
      if why is not null then skipped:=skipped||jsonb_build_object('page',v_page,'reason',why); continue; end if;
      actions:=actions||jsonb_build_object('page',v_page,'title',a->>'title','description',a->>'description','query',a->>'query','content',a->>'content');
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('page',c.page,'query',c.query) order by c.shown desc,c.page),'[]'::jsonb) into rising
      from seo_internal.autopilot_trend_candidates(newest,today) c
      where not exists(select from jsonb_array_elements(actions) x where x->>'page'=c.page);
  end if;
  return jsonb_build_object('enabled',true,'data_day',newest,'due',due,'actions',actions,'skipped',skipped,'trends',rising);
end;$$;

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
    select p.*,case
      when p.clicks=0 and p.impressions>=20 then 0
      when exists(select from q where q.page=p.page and q.impressions>=10 and q.avg_position between 8 and 20) then 1
      else 2 end priority
    from public.seo_page_window(28) p
    where p.page ~ '^https://credabilia[.]com/([a-z0-9_-]+/)*[a-z0-9_-]*$' and p.impressions>0
      and not exists(select from seo_internal.edits e where e.page=p.page and e.changed_on>=newest-7)
      and not exists(select from seo_internal.closed c where c.kind='page' and c.target=p.page and c.closed_on>=newest-28)
      -- Pages the autopilot is measuring, has kept, or is resting are not offered again, so the review spends its picks where a change can happen.
      and (p.page !~ '^https://credabilia[.]com/autograph/' or seo_internal.autopilot_busy(substr(p.page,length('https://credabilia.com')+1),newest) is null)
  ), placed as (
    select r.*,exists(select from seo_internal.trends t where 'https://credabilia.com'||t.page=r.page and t.source<>'search' and t.seen_on>newest-10) news from ranked r
  ), picked as (
    -- Guides whose subject is in the news are looked at first, but take at most two of the six places: the rest go to the pages with the most to gain.
    select x.* from (select l.*,case when l.news and row_number() over (partition by l.news order by l.impressions desc,l.page)<=2 then -1 else l.priority end place from placed l) x
    order by x.place,x.impressions desc,x.page limit 6
  )
  select coalesce(jsonb_agg((to_jsonb(p)-'priority'-'news'-'place') || jsonb_build_object('queries',coalesce((
    select jsonb_agg(to_jsonb(s)) from (
      select query,clicks,impressions,avg_position from q where q.page=p.page order by impressions desc,query limit 5
    ) s),'[]'::jsonb)) order by p.place,p.impressions desc,p.page),'[]'::jsonb) into candidates from picked p;

  select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) into phrases from (
    select query,sum(clicks) clicks,sum(impressions) impressions,
      round(sum(avg_position*impressions)/nullif(sum(impressions),0),1) avg_position
    from public.seo_query_window(28) w where query !~ '(@|[0-9]{7})' and length(query)<=120
      and not exists(select from seo_internal.closed c where c.kind='article' and c.target=w.query)
    group by query order by sum(impressions) desc, query limit 12
  ) t;
  -- How earlier title styles did on this site, so the review can lean on what worked.
  return totals || jsonb_build_object('newest_day',newest,'pages',candidates,'top_queries',phrases,'title_styles',public.seo_autopilot_styles());
end;$$;
commit;
