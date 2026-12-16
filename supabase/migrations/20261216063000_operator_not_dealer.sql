-- The operator (admin) account can never also be a managed dealer: it would take a 15% cut of its own sales and lock it out of answering its own buyers.
create or replace function public.block_operator_dealer()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if new.active and exists(select 1 from public.operators where user_id=new.user_id) then
    raise exception 'This is the Credabilia admin account, so it cannot be a dealer. Use the dealer''s own email address.';
  end if;
  return new;
end;$function$;

revoke all on function public.block_operator_dealer() from public, anon, authenticated;

drop trigger if exists block_operator_dealer on public.dealer_profiles;
create trigger block_operator_dealer before insert or update on public.dealer_profiles
  for each row execute function public.block_operator_dealer();
