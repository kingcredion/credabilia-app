-- /autograph is the autograph guides (api/autograph.js), so no seller may claim "autograph" or "autographs" as a store name: the store would be unreachable,
-- or look like Credabilia's own guide. Patched in place like 202611280180_reserve_kingdom_slugs.sql; stops with an error if the list is not where expected.
begin;

do $patch$
declare r record; def text; patched integer:=0;
begin
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='update_store_slug' loop
    def:=pg_get_functiondef(r.oid);
    if position('''marketplace''' in def)=0 then raise exception 'update_store_slug: the reserved list was not found'; end if;
    if position('''autograph''' in def)>0 then raise exception 'update_store_slug: these names are already reserved'; end if;
    def:=replace(def,'''marketplace''','''marketplace'',''autograph'',''autographs''');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'update_store_slug was not found'; end if;
end;$patch$;

commit;
