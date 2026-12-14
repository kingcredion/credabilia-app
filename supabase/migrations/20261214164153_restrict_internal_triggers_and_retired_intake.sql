-- One atomic operation. Close only the retired application form, leaving the
-- invitation, membership and fee-waiver functions and all seller data intact.
do $permissions$
declare
  target regprocedure;
  backend_had_access boolean;
begin
  if exists (select from public.founding_campaign where id = 1 and started_at is not null
    and expires_at > now() and claimed_count < spot_limit and closed_reason is null) then
    raise exception 'Founding applications are open. Stop and review.';
  end if;

  foreach target in array array[
    'public.founding_open_info()'::regprocedure,
    'public.submit_founding_request(text,text,text,text,text,text,text,text)'::regprocedure,
    'public.lock_auction_fields()'::regprocedure,
    'public.block_requests_to_unpaid_sellers()'::regprocedure,
    'public.notify_payout_setup_needed()'::regprocedure,
    'public.unlock_seller_listings()'::regprocedure
  ] loop
    -- The four automatic tasks must remain attached and enabled.
    if not exists (
      select from pg_proc p where p.oid = target and p.prosecdef and (
        (p.proname in ('founding_open_info', 'submit_founding_request') and p.prorettype = 'jsonb'::regtype)
        or (p.prorettype = 'trigger'::regtype and exists (
          select from pg_trigger t where t.tgfoid = p.oid and t.tgenabled in ('O', 'A')
        ))
      )
    ) then
      raise exception 'Function or trigger definition changed for %', target;
    end if;

    -- The triggers inherited EXECUTE through PUBLIC. Preserve the backend's
    -- effective access without granting any new access to the retired form.
    backend_had_access := has_function_privilege('service_role', target, 'EXECUTE');
    execute format('revoke execute on function %s from public, anon, authenticated', target);
    if backend_had_access and not has_function_privilege('service_role', target, 'EXECUTE') then
      execute format('grant execute on function %s to service_role', target);
    end if;
    if has_function_privilege('anon', target, 'EXECUTE')
       or has_function_privilege('authenticated', target, 'EXECUTE')
       or has_function_privilege('service_role', target, 'EXECUTE') is distinct from backend_had_access then
      raise exception 'Unexpected effective permissions for %', target;
    end if;
  end loop;
end
$permissions$;
