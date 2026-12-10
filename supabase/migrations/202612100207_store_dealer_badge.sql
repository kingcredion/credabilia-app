-- A Trusted dealer's public store page can show the Trusted dealer badge: get_storefront now says whether the store's owner is a dealer.
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.get_storefront(text)'::regprocedure) into def;
  patched:=replace(def,'''slug'',p.slug,','''slug'',p.slug,''trusted_dealer'',public.is_trusted_dealer(p.id),');
  if patched=def then raise exception 'get_storefront did not contain the expected text'; end if;
  execute patched;
end $$;
