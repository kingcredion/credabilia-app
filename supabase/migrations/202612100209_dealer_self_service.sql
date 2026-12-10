-- Dealer self-service: an emailed payout link, an agreement the dealer accepts themselves, and a signed-in dealer view (same dashboard as the personal-link page).

-- Emails the dealer their payout link (Klaviyo event "Dealer Payout Link"). The edge function has already checked the caller is an operator and the link's shape.
create function public.email_dealer_payout_link(p_dealer uuid, p_url text) returns void
language plpgsql security definer set search_path='' as $$
declare dealer public.dealer_profiles; email text;
begin
  select * into dealer from public.dealer_profiles where user_id=p_dealer and active;
  if not found then raise exception 'No active dealer with that id.'; end if;
  email:=coalesce(nullif(btrim(dealer.contact_email),''),(select u.email from auth.users u where u.id=dealer.user_id));
  if email is null then raise exception 'This dealer has no email address.'; end if;
  perform public.notify_klaviyo(email,'Dealer Payout Link',jsonb_build_object('business_name',dealer.business_name,'payout_url',p_url,'hours',48));
end;$$;
revoke all on function public.email_dealer_payout_link(uuid,text) from public,anon,authenticated;
grant execute on function public.email_dealer_payout_link(uuid,text) to service_role;

-- The agreement, accepted from the dealer's own page.
create function public.accept_dealer_agreement(p_dealer uuid) returns void
language sql security definer set search_path='' as $$
  update public.dealer_profiles set agreement_accepted_at=coalesce(agreement_accepted_at,now()) where user_id=p_dealer and active;
$$;
revoke all on function public.accept_dealer_agreement(uuid) from public,anon,authenticated;
grant execute on function public.accept_dealer_agreement(uuid) to service_role;

-- The dealer summary also says whether the agreement has been accepted.
do $$
declare def text; patched text;
begin
  select pg_get_functiondef('public.dealer_home(uuid)'::regprocedure) into def;
  patched:=replace(def,'''waiting_prices'',','''agreement_accepted'',(select agreement_accepted_at is not null from public.dealer_profiles where user_id=p_dealer),''waiting_prices'',');
  if patched=def then raise exception 'dealer_home did not contain the expected text'; end if;
  execute patched;
end $$;

-- Signed-in dealer: their own summary (null for everyone else), accept the agreement, make a price link, or switch to a regular seller account.
create function public.my_dealer_home() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare d public.dealer_profiles;
begin
  if auth.uid() is null then return null; end if;
  select * into d from public.dealer_profiles where user_id=auth.uid() and active;
  if not found then return null; end if;
  return public.dealer_home(d.user_id) || jsonb_build_object('business_name',d.business_name,'fee_bps',d.fee_bps,
    'payouts_ready',exists(select 1 from public.stripe_accounts where user_id=d.user_id and charges_enabled));
end;$$;
revoke all on function public.my_dealer_home() from public,anon;
grant execute on function public.my_dealer_home() to authenticated;

create function public.my_accept_dealer_agreement() returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  perform public.accept_dealer_agreement(auth.uid());
end;$$;
revoke all on function public.my_accept_dealer_agreement() from public,anon;
grant execute on function public.my_accept_dealer_agreement() to authenticated;

create function public.my_dealer_price_link(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_trusted_dealer(auth.uid()) then raise exception 'Only a Trusted dealer can do this.' using errcode='42501'; end if;
  if p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid request.'; end if;
  return public.issue_dealer_price_link(auth.uid(), p_token_hash, 7);
end;$$;
revoke all on function public.my_dealer_price_link(text) from public,anon;
grant execute on function public.my_dealer_price_link(text) to authenticated;

-- Leaving the dealer program: the account becomes an ordinary seller account (normal fee, no brokered sales). Existing listings stay as they are.
create function public.my_dealer_leave() returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_trusted_dealer(auth.uid()) then raise exception 'Only a Trusted dealer can do this.' using errcode='42501'; end if;
  update public.dealer_profiles set active=false where user_id=auth.uid();
  update public.dealer_upload_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=auth.uid();
  update public.dealer_payout_links set revoked_at=coalesce(revoked_at,now()) where dealer_id=auth.uid();
end;$$;
revoke all on function public.my_dealer_leave() from public,anon;
grant execute on function public.my_dealer_leave() to authenticated;
