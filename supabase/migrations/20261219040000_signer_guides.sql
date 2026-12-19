-- The autograph guides, moved out of the site's code. Each guide is written in the repository (content/signer-guides/<slug>.json) and copied here once an hour;
-- the guide pages, the sitemap, the Kingdom stories and the support bot read this table. To take a guide down, set withdrawn_at: the copy never clears it.
create table public.signer_guides (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 90),
  position integer not null,
  guide jsonb not null check (jsonb_typeof(guide) = 'object' and guide->>'slug' = slug and length(guide->>'name') > 0 and length(guide->>'teaser') > 0
    and length(guide->>'who') > 0 and jsonb_typeof(guide->'match') = 'array' and jsonb_array_length(guide->'match') > 0 and jsonb_typeof(guide->'sales') = 'array'
    and jsonb_array_length(guide->'sales') > 0 and jsonb_typeof(guide->'ranges') = 'array' and jsonb_typeof(guide->'rarity') = 'array'
    and jsonb_typeof(guide->'factors') = 'array' and jsonb_typeof(guide->'checks') = 'array'),
  updated_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
alter table public.signer_guides enable row level security;
revoke all on public.signer_guides from anon, authenticated;
grant select on public.signer_guides to anon, authenticated;
grant all on public.signer_guides to service_role;
create policy "Published guides are public" on public.signer_guides for select to anon, authenticated using (withdrawn_at is null);

-- Requests sent to the site whose answers have not been read yet.
create table public.signer_guide_requests (request_id bigint primary key, requested_at timestamptz not null default now());
alter table public.signer_guide_requests enable row level security;
revoke all on public.signer_guide_requests from anon, authenticated;

-- Stores a list of guides. A guide that does not meet the table's rules is left out and the stored copy stays; an unchanged one is not touched.
create function public.store_signer_guides(p_guides jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare g jsonb; stored integer := 0; refused jsonb := '[]'; changed integer;
begin
  if jsonb_typeof(p_guides) is distinct from 'array' then raise exception 'A list of guides is needed.'; end if;
  for g in select value from jsonb_array_elements(p_guides) loop
    begin
      insert into public.signer_guides as old (slug, position, guide) values (g->>'slug', (g->>'position')::integer, g - 'position')
      on conflict (slug) do update set position = excluded.position, guide = excluded.guide, updated_at = now()
        where old.guide is distinct from excluded.guide or old.position is distinct from excluded.position;
      get diagnostics changed = row_count; stored := stored + changed;
    exception when others then refused := refused || jsonb_build_object('slug', g->>'slug', 'reason', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('stored', stored, 'refused', refused);
end $$;

-- One step of the copy: read the answers to the last step's requests, then ask the site again. 40 guides a page (api/guide-source.js), with room for new ones.
create function public.sync_signer_guides() returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; outcome jsonb; stored integer := 0; refused jsonb := '[]'; failed integer := 0;
begin
  for r in select q.request_id, a.id, a.status_code, a.content from public.signer_guide_requests q left join net._http_response a on a.id = q.request_id loop
    if r.id is null then continue; end if;
    begin
      if r.status_code is distinct from 200 then raise exception 'status %', r.status_code; end if;
      outcome := public.store_signer_guides(r.content::jsonb->'guides');
      stored := stored + (outcome->>'stored')::integer; refused := refused || (outcome->'refused');
    exception when others then failed := failed + 1;
    end;
    delete from public.signer_guide_requests where request_id = r.request_id;
  end loop;
  delete from public.signer_guide_requests where requested_at < now() - interval '6 hours';
  insert into public.signer_guide_requests (request_id)
    select net.http_get(url := 'https://credabilia.com/api/guide-source?page=' || n, timeout_milliseconds := 20000)
    from generate_series(1, (select ceil(count(*) / 40.0)::integer + 2 from public.signer_guides)) n;
  if refused <> '[]' or failed > 0 then raise warning 'signer guides: % page(s) failed, refused %', failed, refused; end if;
  return jsonb_build_object('stored', stored, 'refused', refused, 'failed', failed);
end $$;

revoke all on function public.store_signer_guides(jsonb), public.sync_signer_guides() from public, anon, authenticated;
grant execute on function public.store_signer_guides(jsonb), public.sync_signer_guides() to service_role;

select cron.schedule('sync-signer-guides', '23 * * * *', 'select public.sync_signer_guides()');
