-- When a Trusted dealer's item is paid for, the operator has to buy the label. So that it is not missed, the operator gets, on top of the
-- "Admin Alert: New Order" email that already goes out:
--  * a phone push (the app) and a text, the moment the order is placed, and
--  * an item in the bell ("1 dealer order waiting for a label") that stays until the label is bought.
-- The dealer's own "You sold ..." push is unchanged (a dealer has no app, so it goes nowhere).

create or replace function public.alert_operator_dealer_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare item_title text; dealer_name text; operator record; money text;
begin
  begin
    if new.fulfillment_method<>'ship' or coalesce(new.test_order,false) or not public.is_trusted_dealer(new.seller_id) then return null; end if;
    select left(title,80) into item_title from public.listings where id=new.listing_id;
    select business_name into dealer_name from public.dealer_profiles where user_id=new.seller_id;
    money:='$'||to_char(new.price_cents::numeric/100,'FM999,999,990.00');
    for operator in select user_id from public.operators loop
      perform public.notify_push(operator.user_id, 'Dealer order: buy the label', '"'||coalesce(item_title,'An item')||'" sold for '||money||'. Open Admin, Dealers to buy the label.', '/account/admin');
      perform public.notify_sms(operator.user_id, 'Credabilia: Dealer order. "'||coalesce(item_title,'An item')||'" sold for '||money||coalesce(' ('||dealer_name||')','')||'. Buy the label: https://credabilia.com/account/admin Reply STOP to opt out.');
    end loop;
  exception when others then null;
  end;
  return null;
end;$$;
revoke all on function public.alert_operator_dealer_order() from public, anon, authenticated;

drop trigger if exists alert_operator_dealer_order on public.purchases;
create trigger alert_operator_dealer_order after insert on public.purchases for each row execute function public.alert_operator_dealer_order();

-- The bell item. Kept apart from my_notifications() (like my_follow_alerts) so the order and payment alerts there are untouched; the app adds it to the list.
create or replace function public.my_dealer_alerts() returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'kind','admin_dealer_orders','role','operator','purchase_id',null,'listing_id',null,'title',null,'conversation_id',null,'expires_at',null,
    'at',a.at,'count',a.n,
    'message',a.n||' dealer order'||case when a.n=1 then '' else 's' end||' waiting for a label'
  )),'[]'::jsonb)
  from (
    select count(*) n, max(p.created_at) at
    from public.purchases p join public.dealer_profiles d on d.user_id=p.seller_id
    where public.is_operator() and p.fulfillment_method='ship' and p.escrow_status='held' and p.shipped_at is null and not coalesce(p.test_order,false)
    having count(*)>0
  ) a;
$$;
revoke all on function public.my_dealer_alerts() from public, anon;
grant execute on function public.my_dealer_alerts() to authenticated;
