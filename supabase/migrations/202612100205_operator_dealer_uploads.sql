-- The operator can add photos and files to a dealer's account from Admin > Dealers (for a local dealer whose items you post yourself).
-- Same table and same folder bucket the dealer's own upload link uses, so Files, cleanup, drafting and price links all work unchanged.
-- link_id stays empty (no dealer link was involved). Called only by the dealer-admin edge function, after it has checked the caller is an operator.
create function public.record_operator_dealer_upload(p_dealer uuid, p_path text, p_name text, p_mime text, p_size bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare new_id uuid;
begin
  if not exists(select 1 from public.dealer_profiles where user_id=p_dealer) then raise exception 'No dealer with that id.'; end if;
  insert into public.dealer_uploads(dealer_id,link_id,storage_path,file_name,mime_type,size_bytes)
    values(p_dealer,null,p_path,left(p_name,200),p_mime,p_size) returning id into new_id;
  return jsonb_build_object('id',new_id);
end;$$;
revoke all on function public.record_operator_dealer_upload(uuid,text,text,text,bigint) from public, anon, authenticated;
grant execute on function public.record_operator_dealer_upload(uuid,text,text,text,bigint) to service_role;
