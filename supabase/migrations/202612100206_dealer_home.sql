-- The dealer's "My page": one read-only summary for the page behind their personal upload link. Called only by the dealer-upload edge function
-- (service role), after it has checked the link. It shows what the dealer needs to do and how things stand, and never a buyer's name, address or email.
create function public.dealer_home(p_dealer uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'waiting_prices', (select count(*) from public.listings l where l.seller_id=p_dealer and l.status='draft'),
    'new_files', (select count(*) from public.dealer_uploads u where u.dealer_id=p_dealer and u.status='new'),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('title',l.title,'listing_id',l.id,'token',a.token,'expires_at',r.expires_at) order by r.created_at)
      from public.availability_requests r join public.dealer_answer_links a on a.request_id=r.id join public.listings l on l.id=r.listing_id
      where r.seller_id=p_dealer and r.status='pending' and r.expires_at>now() and a.used_at is null), '[]'::jsonb),
    'live', coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'price_cents',x.price_cents,'status',x.status) order by x.created_at desc)
      from (select id,title,price_cents,status,created_at from public.listings where seller_id=p_dealer and status in ('active','pending') order by created_at desc limit 40) x), '[]'::jsonb),
    'sold', coalesce((select jsonb_agg(jsonb_build_object('title',y.title,'price_cents',y.price_cents,'you_receive_cents',y.price_cents-coalesce(y.platform_fee_cents,0),'sold_at',y.created_at,
        'shipped_at',y.shipped_at,'delivered_at',y.delivered_at,'tracking_number',y.tracking_number,'paid_out',y.escrow_status='released','label_token',y.label_token) order by y.created_at desc)
      from (select p.price_cents,p.platform_fee_cents,p.created_at,p.shipped_at,p.delivered_at,p.tracking_number,p.escrow_status,l.title,
              (select k.token from public.dealer_label_links k where k.purchase_id=p.id and k.expires_at>now()) label_token
            from public.purchases p join public.listings l on l.id=p.listing_id
            where p.seller_id=p_dealer and not coalesce(p.test_order,false) and p.created_at>now()-interval '90 days' order by p.created_at desc limit 20) y), '[]'::jsonb)
  );
$$;
revoke all on function public.dealer_home(uuid) from public, anon, authenticated;
grant execute on function public.dealer_home(uuid) to service_role;
