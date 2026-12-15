-- Managed by Credabilia sellers (the 15% program, each one approved by an operator) are paid as soon as tracking says delivered, instead of
-- waiting 2 to 7 more days. Above $1,000 a shipped order still waits 3 days, or less if the buyer accepts the item sooner. Everything that
-- stops a payout today still stops it: an open refund request, a review hold on the order, a seller under review, a banned seller.
-- The tier name stays the seller's real history ('new', 'established', 'trusted'): the checkout risk score reads it, and joining the program
-- must not make a brand-new seller look experienced.
create or replace function public.seller_payout_tier(p_seller uuid, p_price_cents bigint, p_pickup boolean default false)
returns jsonb language plpgsql stable security definer set search_path to '' as $function$
declare prof public.profiles; clean_sales integer; rated integer; avg_rating numeric; tier text; hours integer; early boolean; managed boolean;
begin
  select * into prof from public.profiles where id=p_seller;
  if not found or prof.banned_at is not null or prof.payout_review then
    return jsonb_build_object('tier','flagged','hold_hours',null,'early_release',false,'managed',false);
  end if;
  select count(*) into clean_sales from public.purchases p
    where p.seller_id=p_seller and p.escrow_status='released'
      and not exists(select 1 from public.refund_requests r where r.purchase_id=p.id and r.status<>'denied');
  select count(*), avg(rating) into rated, avg_rating from public.seller_ratings where seller_id=p_seller;
  if clean_sales>=10 and rated>=3 and avg_rating>=4.5 then
    tier:='trusted'; hours:=case when p_price_cents>=50000 then 72 else 48 end; early:=true;
  elsif clean_sales>=3 then
    tier:='established'; hours:=72; early:=true;
  else
    tier:='new'; hours:=case when p_price_cents<10000 then 72 when p_price_cents<=50000 then 120 else 168 end; early:=false;
  end if;
  managed:=public.is_trusted_dealer(p_seller);
  if managed then
    early:=true;
    hours:=case when p_price_cents>100000 then 72 else 0 end;
  end if;
  if p_pickup and early then hours:=0; end if;
  return jsonb_build_object('tier',tier,'hold_hours',hours,'early_release',early,'managed',managed);
end;$function$;
revoke all on function public.seller_payout_tier(uuid,bigint,boolean) from public, anon, authenticated, service_role;

-- The checkout page tells the buyer when this seller is paid, so the server says which kind of order it is.
create or replace function public.checkout_stripe_tags(p_checkout_session_id uuid)
returns jsonb language sql stable security definer set search_path to '' as $function$
  select jsonb_build_object(
    'order_ref',r.checkout_session_id,'listing_id',r.listing_id,'seller_id',r.seller_id,'buyer_id',r.buyer_id,
    'risk_level',r.level,'risk_flags',array_to_string(r.flags,','),'certificate_state',r.certificate_state,
    'disclosure_version',coalesce(r.disclosure_version,'none'),'disclosure_acknowledged',(r.disclosure_acknowledged_at is not null)::text,
    'signature_required',r.signature_required::text,'seller_tier',t.tier->>'tier',
    'paid_on_delivery',(coalesce((t.tier->>'managed')::boolean,false) and (t.tier->>'hold_hours')::integer=0)::text)
  from public.checkout_risk r join public.checkout_sessions s on s.id=r.checkout_session_id
    cross join lateral (select public.seller_payout_tier(r.seller_id,s.price_cents,false) as tier) t
  where r.checkout_session_id=p_checkout_session_id;
$function$;
revoke all on function public.checkout_stripe_tags(uuid) from public, anon, authenticated;
grant execute on function public.checkout_stripe_tags(uuid) to service_role;
