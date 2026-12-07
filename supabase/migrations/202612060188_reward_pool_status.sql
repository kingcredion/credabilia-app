begin;

-- The monthly auditor pool, live ---------------------------------------------------------------------------------------------------------------------------------------
-- run_monthly_auditor_rewards() (202609240016) pays 5% of last month's platform fees, split evenly among the most active auditors (the top 10% by audit count, ranked with
-- ntile(10)). This shows the same numbers while the month is still running, so a member can see what is in the pool and how close they are. It only reads; it returns totals
-- and the caller's own count, never other members' names or counts. The pool and the ranking below use exactly the formulas the payout uses.
create function public.reward_pool_status() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); period timestamptz:=date_trunc('month',now()); next_period timestamptz:=date_trunc('month',now())+interval '1 month';
  pool bigint; auditors integer; winners integer; cutoff integer; mine integer; my_decile integer; needed integer;
begin
  if actor is null then raise exception 'Sign in first.' using errcode='42501'; end if;

  select round(coalesce(sum(platform_fee_cents) filter (where not selling_fee_waived),0)*0.05)::bigint into pool
    from public.purchases where created_at>=period and created_at<next_period;

  with ranks as (
    select user_id, count(*) as audits, ntile(10) over (order by count(*) desc) as decile
    from public.reward_events where created_at>=period and created_at<next_period group by user_id)
  select count(*)::integer, (count(*) filter (where decile=1))::integer, coalesce(min(audits) filter (where decile=1),0)::integer,
         coalesce(max(audits) filter (where user_id=actor),0)::integer, max(decile) filter (where user_id=actor)
    into auditors, winners, cutoff, mine, my_decile from ranks;

  needed:=case when mine>0 and my_decile=1 then 0 else greatest(1, case when auditors=0 then 1 else cutoff end - mine) end;

  return jsonb_build_object('pool_cents',pool,'winners',winners,'auditors',auditors,
    'share_cents',case when winners>0 then pool/winners else 0 end,
    'ends_at',next_period,'days_left',greatest(1,ceil(extract(epoch from (next_period-now()))/86400)::integer),
    'my_audits',mine,'in_top',(mine>0 and my_decile=1),'audits_to_top',needed);
end;$$;
revoke all on function public.reward_pool_status() from public,anon;
grant execute on function public.reward_pool_status() to authenticated;

commit;
