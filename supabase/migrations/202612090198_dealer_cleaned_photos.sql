-- A dealer's photo with the background removed (done by an operator through the dealer-admin function), kept next to the original upload.
-- The cleaned picture is stored in the listing-media bucket under the dealer's own folder, exactly like a seller's own cutout, so it can be used as a listing's main photo.
alter table public.dealer_uploads add column cleaned_path text;

create function public.record_dealer_cleanup(p_upload uuid, p_path text) returns void
language plpgsql security definer set search_path='' as $$
declare dealer uuid;
begin
  select dealer_id into dealer from public.dealer_uploads where id=p_upload;
  if dealer is null then raise exception 'No such upload.'; end if;
  if p_path !~ ('^'||dealer::text||'/[0-9a-f-]{36}[.]png$') then raise exception 'That is not a cleaned-photo path for this dealer.'; end if;
  update public.dealer_uploads set cleaned_path=p_path where id=p_upload;
end;$$;
revoke all on function public.record_dealer_cleanup(uuid,text) from public,anon,authenticated;
grant execute on function public.record_dealer_cleanup(uuid,text) to service_role;

create or replace function public.admin_dealer_uploads(p_dealer uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'file_name',u.file_name,'mime_type',u.mime_type,'size_bytes',u.size_bytes,
    'status',u.status,'created_at',u.created_at,'storage_path',u.storage_path,'cleaned_path',u.cleaned_path) order by u.created_at desc)
    from public.dealer_uploads u where u.dealer_id=p_dealer),'[]'::jsonb);
end;$$;
