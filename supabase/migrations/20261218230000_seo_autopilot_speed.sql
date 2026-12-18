-- The autopilot's first step took 12 seconds on real data and the database stops a request at 8, so the daily run could not start.
begin;

-- Finds names waiting for a guide inside our own Google searches. Each search is cut into runs of two to six words and looked up among the
-- names, so the work grows with the number of searches, not searches times names.
create or replace function seo_internal.trends_scan(p_newest date) returns void
language plpgsql set search_path='' as $$
declare r record;
begin
  for r in
    with q as materialized (
      select k, string_to_array(k,' ') w, sum(shown) shown from (
        select seo_internal.trend_key(d.query) k, d.impressions shown from public.seo_search_daily d
        where d.query<>'' and d.day>p_newest-14 and length(d.query)<=120) x
      group by k
    ), runs as materialized (
      select distinct q.k, q.shown, array_to_string(q.w[s:s+l-1],' ') run
      from q cross join generate_series(2,6) l cross join lateral generate_series(1,cardinality(q.w)-l+1) s
    ), names as materialized (
      select s.name, s.interest_rank, seo_internal.trend_key(s.name) k from public.signer_queue s where s.status in ('queued','drafted')
    )
    select n.name from names n join runs on runs.run=n.k
    where n.k ~ '^[a-z0-9]{2,} [a-z0-9 ]*[a-z0-9]{2,}$'
    group by n.name,n.interest_rank having sum(runs.shown)>=5
    order by n.interest_rank limit 10
  loop
    perform seo_internal.trend_add('search',r.name,'People searched Google for this name and found us, and there is no guide for it yet');
  end loop;
end;$$;

create or replace function public.seo_autopilot_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date; doc jsonb; a jsonb; v_page text; why text;
  due jsonb; actions jsonb:='[]'::jsonb; skipped jsonb:='[]'::jsonb; rising jsonb:='[]'::jsonb;
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('enabled',false); end if;
  select max(day) into newest from public.seo_search_daily where page='' and query='';
  if newest is not null then perform seo_internal.trends_scan(newest); end if;
  -- Results are read 16 days after a change, then at 30 and 44 days for a guide with too few searches to tell. The fixed steps matter:
  -- looking every day until something seems clear would call luck a win. A few spare days each time cover a late Google sync.
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'page',c.page,'look',c.look,
    'guide',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,null),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+c.look,'https://credabilia.com'||c.page,null)),
    'others',jsonb_build_object(
      'before',seo_internal.autopilot_others(c.applied_on-14,c.applied_on-1,c.applied_on,c.look,c.page),
      'after',seo_internal.autopilot_others(c.applied_on+3,c.applied_on+c.look,c.applied_on,c.look,c.page))) order by c.id),'[]'::jsonb)
    into due from (select x.id,x.page,x.applied_on,case when newest>=x.applied_on+44 then 44 when newest>=x.applied_on+30 then 30 else 16 end look
      from seo_internal.autopilot_changes x where x.status='live'
        and (newest-x.applied_on between 16 and 20 or newest-x.applied_on between 30 and 34 or newest-x.applied_on>=44)) c;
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

-- Room to finish on a busy day. Only the daily database jobs can call these.
alter function public.seo_autopilot_claim() set statement_timeout='60s';
alter function public.seo_autopilot_finish(jsonb) set statement_timeout='60s';
alter function public.seo_claim_brief() set statement_timeout='60s';
commit;
