-- Trend watching for the SEO autopilot. Three things can say a name or an item is rising: our own Google search data, a note added by
-- Claude, and Astra's daily look at the collecting news (supabase/functions/seo-trends). A trend never puts words or prices on a page.
-- It only changes what gets attention first: a guide in the news is reviewed first, a name without a guide moves to the front of the
-- waiting list, and a rising search for a kind of item ("signed mickey mantle baseball card") may choose the question a guide opens with,
-- answered as always from that guide's own sales.
begin;

-- One spelling for matching names: "Pelé" and "pele", "Shaquille O'Neal" and "shaquille oneal".
create function seo_internal.trend_key(p text) returns text
language sql immutable set search_path='' as $$
  select btrim(regexp_replace(lower(translate(coalesce(p,''),
    'áàâäãåéèêëíìîïóòôöõúùûüñçÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇ’''','aaaaaaeeeeiiiiooooouuuuncaaaaaaeeeeiiiiooooouuuunc')),'[^a-z0-9]+',' ','g'));
$$;

create table seo_internal.trends (
  id bigint generated always as identity primary key,
  seen_on date not null default (now() at time zone 'UTC')::date,
  source text not null check(source in ('search','claude','astra')),
  name text not null check(length(name) between 2 and 80 and name !~ '[<>@]'),
  key text not null check(length(key)>=2),
  note text check(note is null or (length(note)<=300 and note !~ '[<>]')),
  -- Where the name stood when it was noted: it has a guide, it is waiting for one, one was tried and had too few sales, or it is new to us.
  place text not null check(place in ('guide','queue','skipped','unlisted')),
  page text check(page is null or page ~ '^/autograph/[a-z0-9]+(-[a-z0-9]+)*$'),
  unique(key,seen_on,source)
);
create table seo_internal.trend_runs (day date primary key, ran_at timestamptz not null default now(), kept int, issue text);
create table seo_internal.autopilot_passed (
  page text not null, query text not null, passed_on date not null default (now() at time zone 'UTC')::date, primary key(page,query));
revoke all on seo_internal.trends, seo_internal.trend_runs, seo_internal.autopilot_passed from public, anon, authenticated;
alter table seo_internal.trends enable row level security;
alter table seo_internal.trend_runs enable row level security;
alter table seo_internal.autopilot_passed enable row level security;
-- The next batch of guides takes trending names first: order by trend_on desc nulls last, interest_rank.
alter table public.signer_queue add column trend_on date, add column trend_note text;

-- Note one trending name. Returns where it stands, 'duplicate' when already noted today, or 'invalid'.
create function seo_internal.trend_add(p_source text, p_name text, p_note text) returns text
language plpgsql set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; v_name text:=btrim(regexp_replace(coalesce(p_name,''),'\s+',' ','g'));
  k text:=seo_internal.trend_key(v_name); q public.signer_queue; v_page text; v_place text:='unlisted';
  v_note text:=nullif(left(btrim(regexp_replace(coalesce(p_note,''),'[<>[:cntrl:]]+',' ','g')),300),'');
begin
  if length(v_name) not between 2 and 80 or v_name ~ '[<>@]' or k !~ '[a-z]{2}' then return 'invalid'; end if;
  select * into q from public.signer_queue s where seo_internal.trend_key(s.name)=k order by (s.status='live') desc, s.interest_rank limit 1;
  if found then
    v_name:=q.name;
    if q.status='live' and q.slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' then v_place:='guide'; v_page:='/autograph/'||q.slug;
    elsif q.status in ('queued','drafted') then v_place:='queue';
    else v_place:='skipped'; end if;
  end if;
  insert into seo_internal.trends(seen_on,source,name,key,note,place,page) values(today,p_source,v_name,k,v_note,v_place,v_page) on conflict do nothing;
  if not found then return 'duplicate'; end if;
  if v_place='queue' then
    update public.signer_queue set trend_on=today,trend_note=left(coalesce(v_note,'Trending'),200),updated_at=now() where name=q.name;
  end if;
  return v_place;
end;$$;

-- Our own search data: a waiting name that people already type into Google and find us for. Only names of two words or more are matched
-- this way: a one-word name ("Prince") also sits inside other people's ("Prince Fielder"), so those are left to Claude and the news search.
create function seo_internal.trends_scan(p_newest date) returns void
language plpgsql set search_path='' as $$
declare r record;
begin
  for r in
    with q as (
      select ' '||seo_internal.trend_key(d.query)||' ' k, sum(d.impressions) shown from public.seo_search_daily d
      where d.query<>'' and d.day>p_newest-14 and length(d.query)<=120 group by 1)
    select s.name from public.signer_queue s
    where s.status in ('queued','drafted') and seo_internal.trend_key(s.name) ~ '^[a-z0-9]{2,} [a-z0-9 ]*[a-z0-9]{2,}$'
      and (select coalesce(sum(q.shown),0) from q where q.k like '% '||seo_internal.trend_key(s.name)||' %')>=5
    order by s.interest_rank limit 10
  loop
    perform seo_internal.trend_add('search',r.name,'People searched Google for this name and found us, and there is no guide for it yet');
  end loop;
end;$$;

-- Rising searches that name a kind of item, one per guide the autopilot may change today. The site's rules decide whether the guide's own
-- sales can answer it (src/seoOverrides.js); ones it turned down in the last month are not offered again.
create function seo_internal.autopilot_trend_candidates(p_newest date, p_today date) returns table(page text, query text, shown bigint)
language sql stable set search_path='' as $$
  select x.page, x.query, x.shown from (
    select distinct on (g.page) g.page, g.query, g.shown from (
      select substr(d.page,length('https://credabilia.com')+1) page, d.query, sum(d.impressions) shown
      from public.seo_search_daily d
      where d.query<>'' and d.day>p_newest-14 and d.page ~ '^https://credabilia[.]com/autograph/[a-z0-9]+(-[a-z0-9]+)*$'
        and length(d.query)<=120 and d.query !~ '(@|[0-9]{7})'
        and d.query ~* '\m(cards?|rookie|jerseys?|shirts?|kits?|gloves?|helmets?|baseballs?|ball|basketballs?|footballs?|bats?|pucks?|photos?|photographs?|pictures?|guitars?|albums?|records?|vinyl|posters?)\M'
      group by 1,2 having sum(d.impressions)>=8) g
    where seo_internal.autopilot_busy(g.page,p_today) is null
      and not exists(select from public.seo_page_overrides o where o.page=g.page and o.focus is not null)
      and not exists(select from seo_internal.autopilot_passed s where s.page=g.page and s.query=g.query and s.passed_on>p_today-30)
    order by g.page, g.shown desc, g.query) x
  order by x.shown desc, x.page limit 8;
$$;
revoke all on function seo_internal.trend_key(text), seo_internal.trend_add(text,text,text), seo_internal.trends_scan(date),
  seo_internal.autopilot_trend_candidates(date,date) from public, anon, authenticated;

-- How Claude (or anyone with the service key) notes a trend it found, for example on Google Trends: select public.seo_add_trend('Name','why');
create function public.seo_add_trend(p_name text, p_note text default null) returns text
language sql security definer set search_path='' as $$ select seo_internal.trend_add('claude',p_name,p_note); $$;

-- Astra's daily look at the collecting news: one run a day, and the names it already gave us so it brings new ones.
create function public.seo_trends_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date;
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('enabled',false); end if;
  insert into seo_internal.trend_runs(day) values(today) on conflict do nothing;
  if not found then return jsonb_build_object('enabled',true,'done',true); end if;
  return jsonb_build_object('enabled',true,'day',today,
    'known',(select coalesce(jsonb_agg(distinct t.name),'[]'::jsonb) from seo_internal.trends t where t.seen_on>today-10 and t.source<>'search'));
end;$$;

create function public.seo_trends_finish(p_run jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; t jsonb; n int:=0;
begin
  if not exists(select from seo_internal.trend_runs where day=today and kept is null and issue is null) then return jsonb_build_object('saved',0); end if;
  if (select enabled from seo_internal.autopilot) and jsonb_typeof(p_run->'trends')='array' then
    for t in select * from jsonb_array_elements(p_run->'trends') limit 8 loop
      if seo_internal.trend_add('astra',t->>'name',t->>'reason') in ('guide','queue','skipped','unlisted') then n:=n+1; end if;
    end loop;
  end if;
  update seo_internal.trend_runs set kept=n,issue=nullif(left(coalesce(p_run->>'issue',''),40),'') where day=today;
  return jsonb_build_object('saved',n);
end;$$;
revoke all on function public.seo_add_trend(text,text), public.seo_trends_claim(), public.seo_trends_finish(jsonb) from public, anon, authenticated;
grant execute on function public.seo_add_trend(text,text), public.seo_trends_claim(), public.seo_trends_finish(jsonb) to service_role;

-- The daily run, now also offering rising searches.
create or replace function public.seo_autopilot_claim() returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date; doc jsonb; a jsonb; v_page text; why text;
  due jsonb; actions jsonb:='[]'::jsonb; skipped jsonb:='[]'::jsonb; rising jsonb:='[]'::jsonb;
begin
  if not (select enabled from seo_internal.autopilot) then return jsonb_build_object('enabled',false); end if;
  select max(day) into newest from public.seo_search_daily where page='' and query='';
  if newest is not null then perform seo_internal.trends_scan(newest); end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'page',c.page,
    'guide',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,null),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+16,'https://credabilia.com'||c.page,null)),
    'others',jsonb_build_object(
      'before',seo_internal.autopilot_stats(c.applied_on-14,c.applied_on-1,'https://credabilia.com'||c.page,c.applied_on),
      'after',seo_internal.autopilot_stats(c.applied_on+3,c.applied_on+16,'https://credabilia.com'||c.page,c.applied_on))) order by c.id),'[]'::jsonb)
    into due from seo_internal.autopilot_changes c where c.status='live' and newest>=c.applied_on+16;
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

create or replace function public.seo_autopilot_finish(p_run jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare today date:=(now() at time zone 'UTC')::date; newest date:=(p_run->>'data_day')::date; v jsonb; c jsonb; ch seo_internal.autopilot_changes;
  cur public.seo_page_overrides; v_page text; why text; t text; d text; f text; new_id bigint; n int; pages text[]:='{}';
  reviewed boolean;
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

  if newest is not null and exists(select from seo_internal.briefs where data_day=newest and status in ('ready','failed'))
     and not exists(select from seo_internal.autopilot_runs where data_day=newest) then
    insert into seo_internal.autopilot_runs(data_day) values(newest);
    select count(*) into n from seo_internal.autopilot_changes where applied_on=today;
    for c in select * from jsonb_array_elements(coalesce(p_run->'changes','[]'::jsonb)) loop
      v_page:=c->>'page';
      -- Only a guide that the day's review actually suggested, or one with a rising search. A rising search may only choose the opening question.
      continue when v_page is null;
      reviewed:=exists(select from seo_internal.briefs b cross join lateral jsonb_array_elements(b.document->'actions') s
        where b.data_day=newest and b.status='ready' and s->>'page'='https://credabilia.com'||v_page);
      continue when not reviewed and not exists(select from seo_internal.autopilot_trend_candidates(newest,today) k where k.page=v_page);
      if not reviewed then c:=c-'title'-'description'; end if;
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
      if why is not null and reviewed then insert into seo_internal.autopilot_log(kind,page,detail) values('held',v_page,why); end if;
    end loop;
    for c in select * from jsonb_array_elements(coalesce(p_run->'held','[]'::jsonb)) limit 12 loop
      insert into seo_internal.autopilot_log(kind,page,detail) values('held',left(c->>'page',200),left(c->>'reason',300));
    end loop;
    -- Rising searches the site's rules turned down: not asked again for a month.
    for c in select * from jsonb_array_elements(coalesce(p_run->'passed','[]'::jsonb)) limit 12 loop
      continue when c->>'page' !~ '^/autograph/[a-z0-9]+(-[a-z0-9]+)*$' or coalesce(length(c->>'query'),0) not between 1 and 120;
      insert into seo_internal.autopilot_passed(page,query) values(c->>'page',c->>'query') on conflict(page,query) do update set passed_on=excluded.passed_on;
    end loop;
  end if;
  return jsonb_build_object('pages',to_jsonb(pages));
end;$$;

create or replace function public.seo_autopilot_styles() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_object_agg(style,counts),'{}'::jsonb) from (
    select style,jsonb_build_object('kept',count(*) filter (where status='kept'),'flat',count(*) filter (where status='flat'),
      'reverted',count(*) filter (where status='reverted')) counts
    from seo_internal.autopilot_changes where status in ('kept','flat','reverted')
      -- Only changes that gave the guide a new title say anything about title styles.
      and after->>'title' is not null and (before is null or after->>'title' is distinct from before->>'title') group by style) s;
$$;

-- The operator's view, now with the trends being watched and how the last news search went.
create or replace function public.admin_seo_autopilot() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not coalesce(public.is_operator(),false) then raise exception 'Not authorized' using errcode='42501'; end if;
  return jsonb_build_object('enabled',(select enabled from seo_internal.autopilot),
    'changes',(select coalesce(jsonb_agg(to_jsonb(x) order by x.id desc),'[]'::jsonb) from (
      select c.id,c.page,c.status,c.applied_on,c.decided_on,c.before,c.after,c.verdict->>'why' why,
        -- What prompted it, when the run recorded that (a rising search, or the parts of a suggestion the rules left out).
        (select l.detail from seo_internal.autopilot_log l where l.kind='changed' and l.page=c.page and (l.at at time zone 'UTC')::date=c.applied_on order by l.id desc limit 1) note,
        exists(select from public.seo_page_overrides o where o.page=c.page and o.change_id=c.id) shown
      from seo_internal.autopilot_changes c order by c.id desc limit 40) x),
    'log',(select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc),'[]'::jsonb) from (
      select id,at,kind,page,detail from seo_internal.autopilot_log order by id desc limit 60) l),
    'trends',(select coalesce(jsonb_agg(to_jsonb(x) order by x.seen_on desc,x.name),'[]'::jsonb) from (
      select * from (select distinct on (t.key) t.id,t.name,t.source,t.note,t.seen_on,t.place,t.page from seo_internal.trends t
        where t.seen_on>(now() at time zone 'UTC')::date-21 order by t.key,t.seen_on desc,t.id desc) latest order by seen_on desc,name limit 30) x),
    'news',(select jsonb_build_object('day',r.day,'found',r.kept,'issue',r.issue) from seo_internal.trend_runs r order by r.day desc limit 1));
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
      -- A guide whose subject is in the news is looked at first.
      when exists(select from seo_internal.trends t where 'https://credabilia.com'||t.page=p.page and t.source<>'search' and t.seen_on>newest-10) then -1
      when p.clicks=0 and p.impressions>=20 then 0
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

-- Before the morning review, so a guide in the news is looked at the same day.
select cron.schedule('seo-trends','25 8 * * *',$job$
  select net.http_post(url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/seo-trends',
    headers:=jsonb_build_object('Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='service_role_key'),'Content-Type','application/json'),
    body:='{}'::jsonb,timeout_milliseconds:=140000);
$job$);
commit;
