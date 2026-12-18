-- The SEO autopilot. Each day it takes the review's suggestions for autograph guides, asks the site's own rules (src/seoOverrides.js, at
-- /api/seo-check) what it may change, stores the accepted wording here, and later compares each changed guide with the guides it left alone:
-- a clear gain is kept for good, a clear loss is put back, anything else stays and may be tried again from another angle.
-- The stored wording never carries a number: prices on a page always come from the guide's own sales. Limits live here, where the autopilot
-- cannot change them: three guides a day, one change per guide at a time, and every change keeps what it replaced so it can be undone.
begin;

create table public.seo_page_overrides (
  page text primary key check(page ~ '^/autograph/[a-z0-9]+(-[a-z0-9]+)*$'),
  title text check(title is null or (length(title) between 15 and 65 and title !~ '[0-9$£€<>@]')),
  description text check(description is null or (length(description) between 60 and 165 and description !~ '[0-9$£€<>@]')),
  focus text check(focus is null or focus ~ '^[a-z]{3,12}$'),
  change_id bigint not null,
  updated_at timestamptz not null default now(),
  check(coalesce(title,description,focus) is not null)
);
alter table public.seo_page_overrides enable row level security;
create policy "Guide wording is public" on public.seo_page_overrides for select to anon, authenticated using (true);
revoke all on public.seo_page_overrides from public, anon, authenticated;
grant select on public.seo_page_overrides to anon, authenticated, service_role;

create table seo_internal.autopilot (
  one boolean primary key default true check(one),
  enabled boolean not null default true,
  changed_at timestamptz
);
insert into seo_internal.autopilot default values;
create table seo_internal.autopilot_changes (
  id bigint generated always as identity primary key,
  page text not null,
  data_day date not null,
  applied_on date not null default (now() at time zone 'UTC')::date,
  before jsonb,
  after jsonb not null,
  style text not null check(style in ('question','item','plain')),
  status text not null default 'live' check(status in ('live','kept','flat','reverted','undone')),
  decided_on date,
  verdict jsonb
);
create unique index autopilot_one_live_change on seo_internal.autopilot_changes(page) where status='live';
create index autopilot_changes_page on seo_internal.autopilot_changes(page,id desc);
create table seo_internal.autopilot_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  kind text not null check(kind in ('changed','held','kept','flat','reverted','undone','on','off')),
  page text,
  detail text
);
create table seo_internal.autopilot_runs (data_day date primary key, ran_at timestamptz not null default now());
revoke all on all tables in schema seo_internal from public, anon, authenticated;
alter table seo_internal.autopilot enable row level security;
alter table seo_internal.autopilot_changes enable row level security;
alter table seo_internal.autopilot_log enable row level security;
alter table seo_internal.autopilot_runs enable row level security;
alter table seo_internal.edits drop constraint edits_source_check;
alter table seo_internal.edits add constraint edits_source_check check(source in ('detected','operator','autopilot'));

-- Why a guide cannot be changed today, or null when it can.
create function seo_internal.autopilot_busy(p_page text, p_day date) returns text
language sql stable set search_path='' as $$
  select case
    when exists(select from seo_internal.autopilot_changes where page=p_page and status='live') then 'its last change is still being measured'
    when exists(select from seo_internal.autopilot_changes where page=p_page and status='kept') then 'its last change worked, so it is left alone'
    when exists(select from seo_internal.autopilot_changes where page=p_page and status in ('reverted','undone') and decided_on>p_day-14) then 'a change was put back recently'
    when exists(select from seo_internal.edits where page='https://credabilia.com'||p_page and source<>'autopilot' and changed_on>p_day-17) then 'it was edited by hand recently'
  end;
$$;

-- Search results for one guide over some days, or (when p_changed is given) for every other guide that nobody changed around that date.
create function seo_internal.autopilot_stats(p_from date, p_to date, p_page text, p_changed date) returns jsonb
language sql stable set search_path='' as $$
  select jsonb_build_object('clicks',coalesce(sum(d.clicks),0),'impressions',coalesce(sum(d.impressions),0),
    'position',round(sum(d.avg_position*d.impressions)/nullif(sum(d.impressions),0),1))
  from public.seo_search_daily d
  where d.query='' and d.day between p_from and p_to
    and case when p_changed is null then d.page=p_page
      else d.page like 'https://credabilia.com/autograph/%' and d.page<>p_page
        and not exists(select from seo_internal.autopilot_changes a where 'https://credabilia.com'||a.page=d.page and a.applied_on between p_changed-16 and p_changed+16)
        and not exists(select from seo_internal.edits e where e.page=d.page and e.changed_on between p_changed-16 and p_changed+16) end;
$$;

create function seo_internal.autopilot_restore(p_page text, p_before jsonb) returns void
language plpgsql set search_path='' as $$
begin
  if p_before is null then delete from public.seo_page_overrides where page=p_page;
  else
    insert into public.seo_page_overrides(page,title,description,focus,change_id)
      values(p_page,p_before->>'title',p_before->>'description',p_before->>'focus',(p_before->>'change_id')::bigint)
    on conflict(page) do update set title=excluded.title,description=excluded.description,focus=excluded.focus,change_id=excluded.change_id,updated_at=now();
  end if;
end;$$;
revoke all on function seo_internal.autopilot_busy(text,date), seo_internal.autopilot_stats(date,date,text,date), seo_internal.autopilot_restore(text,jsonb) from public, anon, authenticated;

-- What today's run has to work with: changes old enough to judge (14 days before the change against days 3 to 16 after it, beside the
-- untouched guides over the same days) and the day's suggestions for guides that may be changed.
create function public.seo_autopilot_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date; doc jsonb; a jsonb; v_page text; why text;
  due jsonb; actions jsonb:='[]'::jsonb; skipped jsonb:='[]'::jsonb;
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('enabled',false); end if;
  select max(day) into newest from public.seo_search_daily where page='' and query='';
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'page',c.page,
    'guide',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,null),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+16,'https://credabilia.com'||c.page,null)),
    'others',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,c.applied_on),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+16,'https://credabilia.com'||c.page,c.applied_on))) order by c.id),'[]'::jsonb)
    into due from seo_internal.autopilot_changes c where c.status='live' and newest>=c.applied_on+16;
  select document into doc from seo_internal.briefs where status='ready' and data_day=newest;
  if doc is not null and not exists(select from seo_internal.autopilot_runs where data_day=newest) then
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
  end if;
  return jsonb_build_object('enabled',true,'data_day',newest,'due',due,'actions',actions,'skipped',skipped);
end;$$;

-- Records the run. Every limit is checked again here, whatever the caller sends.
create function public.seo_autopilot_finish(p_run jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date:=(p_run->>'data_day')::date; v jsonb; c jsonb; ch seo_internal.autopilot_changes;
  cur public.seo_page_overrides; v_page text; why text; t text; d text; f text; new_id bigint; n int; pages text[]:='{}';
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('pages','[]'::jsonb); end if;
  perform pg_advisory_xact_lock(hashtext('seo_autopilot'));
  for v in select * from jsonb_array_elements(coalesce(p_run->'verdicts','[]'::jsonb)) loop
    select * into ch from seo_internal.autopilot_changes where id=(v->>'id')::bigint and status='live' and applied_on+16<=today for update;
    continue when not found or coalesce(v->>'status','') not in ('kept','flat','reverted');
    update seo_internal.autopilot_changes set status=v->>'status',decided_on=today,verdict=v->'verdict' where id=ch.id;
    if v->>'status'='reverted' then
      perform seo_internal.autopilot_restore(ch.page,ch.before);
      pages:=pages||ch.page;
    end if;
    insert into seo_internal.autopilot_log(kind,page,detail) values(v->>'status',ch.page,left(v->'verdict'->>'why',300));
  end loop;

  if newest is not null and exists(select from seo_internal.briefs where data_day=newest and status='ready')
     and not exists(select from seo_internal.autopilot_runs where data_day=newest) then
    insert into seo_internal.autopilot_runs(data_day) values(newest);
    select count(*) into n from seo_internal.autopilot_changes where applied_on=today;
    for c in select * from jsonb_array_elements(coalesce(p_run->'changes','[]'::jsonb)) loop
      v_page:=c->>'page';
      -- Only a guide that the day's review actually suggested.
      continue when v_page is null or not exists(select from seo_internal.briefs b cross join lateral jsonb_array_elements(b.document->'actions') s
        where b.data_day=newest and s->>'page'='https://credabilia.com'||v_page);
      why:=case when n>=3 then 'three guides were already changed today' else seo_internal.autopilot_busy(v_page,today) end;
      select * into cur from public.seo_page_overrides where page=v_page;
      t:=coalesce(nullif(c->>'title',''),cur.title); d:=coalesce(nullif(c->>'description',''),cur.description); f:=coalesce(nullif(c->>'focus',''),cur.focus);
      if why is null and (t,d,f) is not distinct from (cur.title,cur.description,cur.focus) then why:='nothing new to change'; end if;
      if why is null and nullif(c->>'title','') is not null and exists(select from seo_internal.autopilot_changes where page=v_page and after->>'title'=c->>'title') then
        why:='that title was tried before'; end if;
      if why is null then
        begin
          insert into seo_internal.autopilot_changes(page,data_day,before,after,style)
            values(v_page,newest,case when cur.page is null then null else jsonb_build_object('title',cur.title,'description',cur.description,'focus',cur.focus,'change_id',cur.change_id) end,
              jsonb_build_object('title',t,'description',d,'focus',f),coalesce(nullif(c->>'style',''),'plain')) returning id into new_id;
          insert into public.seo_page_overrides(page,title,description,focus,change_id) values(v_page,t,d,f,new_id)
            on conflict(page) do update set title=excluded.title,description=excluded.description,focus=excluded.focus,change_id=excluded.change_id,updated_at=now();
          insert into seo_internal.edits(page,data_day,source) values('https://credabilia.com'||v_page,newest,'autopilot') on conflict do nothing;
          insert into seo_internal.autopilot_log(kind,page,detail) values('changed',v_page,left(nullif(c->>'note',''),300));
          pages:=pages||v_page; n:=n+1;
        exception when check_violation or unique_violation then why:='the wording broke a stored limit';
        end;
      end if;
      if why is not null then insert into seo_internal.autopilot_log(kind,page,detail) values('held',v_page,why); end if;
    end loop;
    for c in select * from jsonb_array_elements(coalesce(p_run->'held','[]'::jsonb)) limit 12 loop
      insert into seo_internal.autopilot_log(kind,page,detail) values('held',left(c->>'page',200),left(c->>'reason',300));
    end loop;
  end if;
  return jsonb_build_object('pages',to_jsonb(pages));
end;$$;

-- How each style of title has done so far, for the daily review to lean on.
create function public.seo_autopilot_styles() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(style,counts),'{}'::jsonb) from (
    select style,jsonb_build_object('kept',count(*) filter (where status='kept'),'flat',count(*) filter (where status='flat'),
      'reverted',count(*) filter (where status='reverted')) counts
    from seo_internal.autopilot_changes where status in ('kept','flat','reverted') group by style) s;
$$;
revoke all on function public.seo_autopilot_claim(), public.seo_autopilot_finish(jsonb), public.seo_autopilot_styles() from public, anon, authenticated;
grant execute on function public.seo_autopilot_claim(), public.seo_autopilot_finish(jsonb), public.seo_autopilot_styles() to service_role;

-- The operator's view: the switch, what changed, what was held back and why.
create function public.admin_seo_autopilot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  return jsonb_build_object('enabled',(select enabled from seo_internal.autopilot),
    'changes',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) from (
      select c.id,c.page,c.status,c.applied_on,c.decided_on,c.before,c.after,c.verdict->>'why' why,
        exists(select from public.seo_page_overrides o where o.page=c.page and o.change_id=c.id) shown
      from seo_internal.autopilot_changes c order by c.id desc limit 40) x),
    'log',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc),'[]'::jsonb) from (
      select id,at,kind,page,detail from seo_internal.autopilot_log order by id desc limit 60) l));
end;$$;

create function public.admin_seo_autopilot_switch(p_on boolean) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  if p_on is null then raise exception 'Choose on or off'; end if;
  update seo_internal.autopilot set enabled=p_on,changed_at=now() where enabled is distinct from p_on;
  if found then insert into seo_internal.autopilot_log(kind) values(case when p_on then 'on' else 'off' end); end if;
  return p_on;
end;$$;

-- Undo puts back exactly what the change replaced. Only the change a guide is showing now can be undone.
create function public.admin_seo_autopilot_undo(p_id bigint) returns void
language plpgsql security definer set search_path='' as $$
declare ch seo_internal.autopilot_changes;
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(hashtext('seo_autopilot'));
  select * into ch from seo_internal.autopilot_changes where id=p_id and status in ('live','kept','flat') for update;
  if not found or not exists(select from public.seo_page_overrides o where o.page=ch.page and o.change_id=ch.id) then
    raise exception 'That change is no longer showing';
  end if;
  perform seo_internal.autopilot_restore(ch.page,ch.before);
  update seo_internal.autopilot_changes set status='undone',decided_on=(now() at time zone 'UTC')::date where id=ch.id;
  insert into seo_internal.autopilot_log(kind,page) values('undone',ch.page);
end;$$;
revoke all on function public.admin_seo_autopilot(), public.admin_seo_autopilot_switch(boolean), public.admin_seo_autopilot_undo(bigint) from public, anon;
grant execute on function public.admin_seo_autopilot(), public.admin_seo_autopilot_switch(boolean), public.admin_seo_autopilot_undo(bigint) to authenticated;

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
      -- Pages the autopilot is measuring, has kept, or is resting are not offered again, so the review spends its picks where a change can happen.
      and (p.page !~ '^https://credabilia[.]com/autograph/' or seo_internal.autopilot_busy(substr(p.page,length('https://credabilia.com')+1),newest) is null)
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
  -- How earlier title styles did on this site, so the review can lean on what worked.
  return totals || jsonb_build_object('newest_day',newest,'pages',candidates,'top_queries',phrases,'title_styles',public.seo_autopilot_styles());
end;$$;

-- Twice a morning, after the review: the second run only matters when the first found the review unfinished.
select cron.schedule('seo-autopilot','55 8,14 * * *',$job$
  select net.http_post(url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/seo-autopilot',
    headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key'),'Content-Type','application/json'),
    body:='{}'::jsonb,timeout_milliseconds:=100000);
$job$);
commit;
