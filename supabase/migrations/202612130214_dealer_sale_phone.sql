begin;

-- The dealer order card offers "Text label to dealer" when there is a number: the dealer's contact phone, or else the one on their account.
do $$
declare def text:=pg_get_functiondef('public.admin_dealer_sales()'::regprocedure); patched text;
begin
  patched:=replace(def,$a$'contact_phone',d.contact_phone,$a$,$b$'contact_phone',coalesce(nullif(btrim(d.contact_phone),''),(select nullif(btrim(phone_number),'') from public.profiles where id=d.user_id)),$b$);
  if patched=def then raise exception 'admin_dealer_sales: the phone line was not found'; end if;
  execute patched;
end $$;

commit;
