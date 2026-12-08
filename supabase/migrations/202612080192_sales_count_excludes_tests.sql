-- Public sales counts (storefront and item pages) count real sales only: not test orders and not refunded ones.
-- King Credion's launch tests (the $1 / shipping / pickup / auction test items, Sept-Oct 2026) are marked as test orders.
-- Nothing is deleted: the Stripe charges and refunds behind them stay on record for bookkeeping and sales tax.
begin;

update public.purchases set test_order=true
  where not test_order and (seller_id='a9028fe8-c514-47bd-a873-ccd78251783a' or buyer_id='a9028fe8-c514-47bd-a873-ccd78251783a');

CREATE OR REPLACE FUNCTION public.browse_listings_with_certificates(p_limit integer DEFAULT 300, p_after_created_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_after_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select coalesce(jsonb_agg(item || jsonb_build_object(
  'attributes',l.attributes,'tags',l.tags,'seller_charges_enabled',coalesce(sa.charges_enabled,false),
  'seller_member_since',p.created_at,'seller_slug',p.slug,'seller_avatar_path',p.avatar_path,
  'seller_sales_count',(select count(*) from public.purchases where seller_id=l.seller_id and not test_order and escrow_status is distinct from 'refunded'),
  'seller_rating_avg',(select round(avg(rating)::numeric,2) from public.seller_ratings where seller_id=l.seller_id and hidden_at is null),
  'seller_rating_count',(select count(*) from public.seller_ratings where seller_id=l.seller_id and hidden_at is null),
  'pickup_enabled',l.pickup_enabled,
  'pickup_station',case when l.pickup_enabled then jsonb_build_object('id',ps.id,'jurisdiction',ps.jurisdiction,'city',ps.city,'state',ps.state,'country',ps.country,'notes',ps.notes) else null end,
  'seller_founding',public.founding_exempt(l.seller_id),
  'king_collection',exists(select 1 from public.operators op where op.user_id=l.seller_id)
) order by position),'[]'::jsonb)
from jsonb_array_elements(public.browse_listings_with_media(p_limit,p_after_created_at,p_after_id)) with ordinality as items(item,position)
join public.listings l on l.id=(item->>'id')::uuid
join public.profiles p on p.id=l.seller_id
left join public.stripe_accounts sa on sa.user_id=l.seller_id
left join public.pickup_stations ps on ps.id=l.pickup_station_id;
$function$;

CREATE OR REPLACE FUNCTION public.get_storefront(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select jsonb_build_object(
    'id',p.id,'display_name',p.display_name,'slug',p.slug,'member_since',p.created_at,'bio',p.bio,'avatar_path',p.avatar_path,
    'badges',public.member_badges(p.id),
    'sales_count',(select count(*) from public.purchases where seller_id=p.id and not test_order and escrow_status is distinct from 'refunded'),
    'rating_avg',(select round(avg(rating)::numeric,2) from public.seller_ratings where seller_id=p.id and hidden_at is null),
    'rating_count',(select count(*) from public.seller_ratings where seller_id=p.id and hidden_at is null),
    'reviews',public.seller_review_list(p.id,20,0),
    'listings',coalesce((select jsonb_agg(jsonb_build_object(
        'id',l.id,'title',l.title,'category',l.category,'price_cents',l.price_cents,
        'media',coalesce((select jsonb_agg(jsonb_build_object('path',m.path,'kind',m.kind) order by m.position) from public.listing_media m where m.listing_id=l.id and m.kind='item'),'[]'::jsonb)
      ) order by l.created_at desc)
      from public.listings l where l.seller_id=p.id and l.status='active'),'[]'::jsonb)
  ) from public.profiles p where p.slug=lower(btrim(p_slug)) and p.deleted_at is null and p.banned_at is null);
$function$;

commit;
