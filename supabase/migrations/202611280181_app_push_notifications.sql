-- Push notifications for the iPhone and Android apps, plus the three order alerts that were missing (sold, shipped, delivered).
-- Until now only web browsers could register (push_subscriptions). The apps register an Apple or Firebase device token here instead, and send-push sends to both.
begin;

create table public.push_devices(
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null check (platform in ('ios','android')),
  token text not null unique check (length(token) between 32 and 4096 and token ~ '^[A-Za-z0-9_:.-]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_devices_user on public.push_devices(user_id);
-- No direct access, like push_subscriptions: the app goes through the two functions below, and only send-push (service role) reads the tokens.
alter table public.push_devices enable row level security;
revoke all on public.push_devices from public,anon,authenticated;
-- send-push runs as the service role, which gets no table access by itself in this project. It was never given any on push_subscriptions, so web
-- notifications could not have been delivered. It reads who to send to, and deletes the ones that are gone; nothing more.
grant select, delete on public.push_devices to service_role;
grant select, delete on public.push_subscriptions to service_role;

create function public.save_push_device(p_platform text, p_token text) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if p_platform is null or p_platform not in ('ios','android') or p_token is null or length(p_token) not between 32 and 4096 or p_token !~ '^[A-Za-z0-9_:.-]+$' then raise exception 'Invalid device.'; end if;
  if exists(select 1 from public.profiles where id=actor and deleted_at is not null) then raise exception 'This account has been deleted.'; end if;
  -- A phone belongs to whoever is signed in on it now, so a token that was another member's moves to this one.
  insert into public.push_devices(user_id,platform,token) values(actor,p_platform,p_token)
    on conflict(token) do update set user_id=excluded.user_id, platform=excluded.platform, updated_at=now();
  -- Reinstalls leave old tokens behind: keep the ten newest (send-push also removes the ones Apple or Google say are gone).
  delete from public.push_devices where user_id=actor and id not in (select id from public.push_devices where user_id=actor order by updated_at desc, id limit 10);
end;$$;
revoke all on function public.save_push_device(text,text) from public,anon;
grant execute on function public.save_push_device(text,text) to authenticated;

create function public.remove_push_device(p_token text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode='42501'; end if;
  delete from public.push_devices where token=p_token and user_id=auth.uid();
end;$$;
revoke all on function public.remove_push_device(text) from public,anon;
grant execute on function public.remove_push_device(text) to authenticated;

-- The same as before, except a member with only an app (no web browser) now counts too.
create or replace function public.notify_push(p_user_id uuid, p_title text, p_body text, p_url text) returns void
language plpgsql security definer set search_path='' as $$
declare secret text;
begin
  if not exists(select 1 from public.push_subscriptions where user_id=p_user_id)
    and not exists(select 1 from public.push_devices where user_id=p_user_id) then return; end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='push_trigger_secret';
  if secret is null then return; end if;
  perform net.http_post(
    url:='https://zedgmuovulbyclprokub.supabase.co/functions/v1/send-push',
    body:=jsonb_build_object('user_id',p_user_id,'title',p_title,'body',p_body,'url',p_url),
    headers:=jsonb_build_object('Content-Type','application/json','x-push-secret',secret),
    timeout_milliseconds:=5000
  );
exception when others then null;
end;$$;
revoke all on function public.notify_push(uuid,text,text,text) from public,anon,authenticated;

-- Deleting an account keeps the (anonymised) profile row, so its phones and browsers have to be removed by hand.
create function public.forget_push_on_account_delete() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.push_devices where user_id=new.id;
  delete from public.push_subscriptions where user_id=new.id;
  return new;
end;$$;
revoke all on function public.forget_push_on_account_delete() from public,anon,authenticated;
create trigger forget_push_on_account_delete after update of deleted_at on public.profiles
  for each row when (old.deleted_at is null and new.deleted_at is not null) execute function public.forget_push_on_account_delete();

-- Sold, shipped and delivered. These watch the order itself, so the checkout and shipping functions are not touched, and an alert that fails
-- is dropped: it can never undo a payment, a shipment or a delivery.
create function public.push_order_alerts() returns trigger
language plpgsql security definer set search_path='' as $$
declare item_title text; item_link text;
begin
  begin
    select title into item_title from public.listings where id=new.listing_id;
    item_title:=left(coalesce(item_title,'your item'),80);
    item_link:='/?item='||new.listing_id;
    if tg_op='INSERT' then
      perform public.notify_push(new.seller_id, 'You sold "'||item_title||'"',
        case when new.fulfillment_method='pickup' then 'Open Credabilia to arrange the pickup.' else 'Open Credabilia to ship it.' end,
        case when new.fulfillment_method='pickup' and new.conversation_id is not null then '/?conversation='||new.conversation_id else item_link end);
    else
      if old.shipped_at is null and new.shipped_at is not null and new.delivered_at is null then
        perform public.notify_push(new.buyer_id, '"'||item_title||'" has shipped', 'Open Credabilia to follow the delivery.', item_link);
      end if;
      if old.delivered_at is null and new.delivered_at is not null and new.fulfillment_method='ship' then
        perform public.notify_push(new.buyer_id, '"'||item_title||'" was delivered', 'Open Credabilia to check your item.', item_link);
      end if;
    end if;
  exception when others then null;
  end;
  return new;
end;$$;
revoke all on function public.push_order_alerts() from public,anon,authenticated;
create trigger push_order_sold after insert on public.purchases for each row execute function public.push_order_alerts();
create trigger push_order_progress after update of shipped_at, delivered_at on public.purchases for each row execute function public.push_order_alerts();

commit;
