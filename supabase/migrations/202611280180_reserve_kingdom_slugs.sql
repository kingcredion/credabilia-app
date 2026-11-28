-- /kingdom is the Memorabilia Kingdom stories and /kingcredion (an old address people still find in search) now goes to the /king store, so no seller may claim either as a
-- store name: the store would be unreachable, or look like Credabilia's own. The reserved list is patched in place, like the marketplace and Founding 100 migrations, so every
-- other reserved name stays exactly as it is. It stops with an error if the list is not where it is expected.
begin;

do $patch$
declare r record; def text; patched integer:=0;
begin
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='update_store_slug' loop
    def:=pg_get_functiondef(r.oid);
    if position('''marketplace''' in def)=0 then raise exception 'update_store_slug: the reserved list was not found'; end if;
    if position('''kingcredion''' in def)>0 then raise exception 'update_store_slug: these names are already reserved'; end if;
    def:=replace(def,'''marketplace''','''marketplace'',''kingdom'',''kingcredion''');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'update_store_slug was not found'; end if;
end;$patch$;

commit;
