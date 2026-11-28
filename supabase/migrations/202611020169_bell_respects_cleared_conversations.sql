-- Stuck "New message" notifications. Clear (the X on a conversation in Messages) hides a conversation from the member's own inbox and records seller_cleared_at /
-- buyer_cleared_at, but the bell only looked at *_last_read_at. A member who cleared a conversation that still had an unread message was left with a bell item for a
-- conversation they could no longer open, and nothing could ever remove it.
--
-- The bell now follows the same rule as the inbox (list_conversations): a message the member cleared is not waiting for them, and a newer message brings the conversation
-- (and its bell item) back on its own. Everything else in my_notifications() is left exactly as it is: the two message branches are patched in place, the same way the
-- reserved-name migrations patch their list, and the migration stops with an error if either branch is not where it is expected.
begin;

do $patch$
declare r record; def text; patched integer:=0;
  seller_old constant text:='where c.seller_id=auth.uid() and last_from_buyer.at is not null and last_from_buyer.at>coalesce(c.seller_last_read_at,''-infinity''::timestamptz)';
  buyer_old constant text:='where c.buyer_id=auth.uid() and last_from_seller.at is not null and last_from_seller.at>coalesce(c.buyer_last_read_at,''-infinity''::timestamptz)';
begin
  for r in select p.oid from pg_proc p join pg_namespace s on s.oid=p.pronamespace where s.nspname='public' and p.proname='my_notifications' loop
    def:=pg_get_functiondef(r.oid);
    if position(seller_old in def)=0 or position(buyer_old in def)=0 then raise exception 'my_notifications: the message branches were not found'; end if;
    if position('seller_cleared_at' in def)>0 then raise exception 'my_notifications: already respects cleared conversations'; end if;
    def:=replace(def,seller_old,seller_old||' and last_from_buyer.at>coalesce(c.seller_cleared_at,''-infinity''::timestamptz)');
    def:=replace(def,buyer_old,buyer_old||' and last_from_seller.at>coalesce(c.buyer_cleared_at,''-infinity''::timestamptz)');
    execute def; patched:=patched+1;
  end loop;
  if patched=0 then raise exception 'my_notifications was not found'; end if;
end;$patch$;

commit;
