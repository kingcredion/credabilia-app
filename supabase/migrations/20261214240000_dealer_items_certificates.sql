-- Certificates for managed sellers. The seller uploads everything in one go (item photos and their certificates). On our side the photos are sorted into
-- items, each with the photo of its certificate and what was read off it; the operator checks the groups and turns each into a draft listing; the seller
-- confirms the certificate on the price page (setting a price doubles as "that is the right one") or flags it as wrong.

-- The seller says about how many items they are sending, with the first upload.
drop function public.record_handled_intake_file(text,text,text,bigint);
create function public.record_handled_intake_file(p_path text, p_name text, p_mime text, p_size bigint, p_item_count text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); v_email text; v_name text; v_phone text; req public.handled_requests; folder text; n integer; op record; fresh boolean:=false;
begin
  if actor is null then raise exception 'Sign in required' using errcode='42501'; end if;
  if exists(select 1 from public.dealer_profiles where user_id=actor and active) then raise exception 'Your items are already Managed by Credabilia. Add more from your own page.'; end if;
  folder:='intake/'||actor::text||'/';
  if p_path is null or left(p_path,char_length(folder))<>folder or position('..' in p_path)>0 then raise exception 'Invalid request.'; end if;
  if not exists(select 1 from storage.objects o where o.bucket_id='dealer-uploads' and o.name=p_path) then raise exception 'That file did not arrive. Try again.'; end if;
  if p_mime is null or p_mime not in ('image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf','text/csv','text/plain',
    'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') then raise exception 'Photos, PDFs and spreadsheets only.'; end if;
  select * into req from public.handled_requests where user_id=actor and status='new';
  if not found then
    select lower(u.email) into v_email from auth.users u where u.id=actor;
    if v_email is null then raise exception 'Add an email address to your account first.'; end if;
    select p.display_name, nullif(left(btrim(coalesce(p.phone_number,'')),40),'') into v_name, v_phone from public.profiles p where p.id=actor;
    if v_name is null or v_name ~* '^(member|collector)[- ]?[0-9a-f]{4,}$' then v_name:=split_part(v_email,'@',1); end if;
    insert into public.handled_requests(user_id,name,email,phone,items,item_count) values(actor,left(v_name,100),v_email,v_phone,'',coalesce(nullif(left(btrim(p_item_count),20),''),'')) returning * into req;
    fresh:=true;
  elsif nullif(btrim(coalesce(p_item_count,'')),'') is not null then
    update public.handled_requests set item_count=left(btrim(p_item_count),20) where id=req.id;
  end if;
  select count(*) into n from public.handled_intake_files where user_id=actor;
  if n>=400 then raise exception 'That is a lot of files. We will be in touch; please wait before sending more.'; end if;
  insert into public.handled_intake_files(request_id,user_id,storage_path,file_name,mime_type,size_bytes)
    values(req.id,actor,p_path,left(coalesce(nullif(btrim(p_name),''),'file'),200),p_mime,greatest(coalesce(p_size,0),0))
    on conflict (storage_path) do nothing;
  if fresh then
    begin
      for op in select user_id from public.operators loop
        perform public.notify_push(op.user_id,'New upload: Managed by Credabilia',left(req.name,60)||' sent photos of items for us to manage. Open Admin, Dealers.','/account/admin');
      end loop;
    exception when others then null;
    end;
  end if;
  return jsonb_build_object('request_id',req.id,'files',n+1);
end;$$;
revoke all on function public.record_handled_intake_file(text,text,text,bigint,text) from public,anon;
grant execute on function public.record_handled_intake_file(text,text,text,bigint,text) to authenticated;

-- One row per item we found in a dealer's uploads: its photos, the photo of its certificate, and what was read off the certificate.
create table public.dealer_items (
  id uuid primary key default gen_random_uuid(),
  dealer_id uuid not null references public.dealer_profiles(user_id) on delete cascade,
  title text,
  description text,
  category text check (category is null or category in ('Sports','Comics','Art','Entertainment','History')),
  signer text,
  issuer text,
  certificate_number text,
  certificate_company text,
  photo_ids uuid[] not null default '{}',
  certificate_id uuid references public.dealer_uploads(id) on delete set null,
  status text not null default 'new' check (status in ('new','drafted','skipped')),
  listing_id uuid references public.listings(id) on delete set null,
  flagged_at timestamptz,
  flag_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index dealer_items_dealer on public.dealer_items(dealer_id, status, created_at);
alter table public.dealer_items enable row level security;
revoke all on public.dealer_items from public,anon,authenticated;

-- What the sorter looks at: the dealer's new image uploads that are in no item yet, in the order they were taken.
create function public.admin_dealer_items_for_sort(p_dealer uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'file_name',u.file_name,'storage_path',u.storage_path) order by u.created_at, u.file_name),'[]'::jsonb)
  from public.dealer_uploads u where u.dealer_id=p_dealer and u.mime_type like 'image/%' and u.status='new'
    and not exists(select 1 from public.dealer_items i where i.dealer_id=p_dealer and i.status<>'skipped' and (u.id=any(i.photo_ids) or u.id=i.certificate_id));
$$;
revoke all on function public.admin_dealer_items_for_sort(uuid) from public,anon,authenticated;
grant execute on function public.admin_dealer_items_for_sort(uuid) to service_role;

-- The sorter (dealer-admin, service role) saves the groups it found. Only this dealer's own image uploads can be named; anything else is dropped.
create function public.save_dealer_items(p_dealer uuid, p_items jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare entry jsonb; photos uuid[]; cert uuid; saved integer:=0;
begin
  if not exists(select 1 from public.dealer_profiles where user_id=p_dealer) then raise exception 'No dealer with that id.'; end if;
  if jsonb_typeof(p_items)<>'array' then raise exception 'Invalid request.'; end if;
  for entry in select * from jsonb_array_elements(p_items) loop
    select coalesce(array_agg(u.id order by ord),'{}') into photos
      from jsonb_array_elements_text(coalesce(entry->'photo_ids','[]'::jsonb)) with ordinality as t(id,ord)
      join public.dealer_uploads u on u.id::text=t.id and u.dealer_id=p_dealer and u.mime_type like 'image/%';
    cert:=null;
    if entry->>'certificate_id' is not null then
      select u.id into cert from public.dealer_uploads u where u.id::text=entry->>'certificate_id' and u.dealer_id=p_dealer and u.mime_type like 'image/%';
    end if;
    if cardinality(photos)=0 and cert is null then continue; end if;
    insert into public.dealer_items(dealer_id,title,description,category,signer,issuer,certificate_number,certificate_company,photo_ids,certificate_id)
      values(p_dealer,nullif(left(btrim(coalesce(entry->>'title','')),120),''),nullif(left(btrim(coalesce(entry->>'description','')),4000),''),
        case when entry->>'category' in ('Sports','Comics','Art','Entertainment','History') then entry->>'category' end,
        nullif(left(btrim(coalesce(entry->>'signer','')),100),''),nullif(left(btrim(coalesce(entry->>'issuer','')),40),''),
        nullif(left(btrim(coalesce(entry->>'certificate_number','')),80),''),nullif(left(btrim(coalesce(entry->>'certificate_company','')),100),''),photos,cert);
    saved:=saved+1;
  end loop;
  return jsonb_build_object('saved',saved);
end;$$;
revoke all on function public.save_dealer_items(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_dealer_items(uuid,jsonb) to service_role;

-- The operator's view: the items waiting, drafted or skipped, each with its photos, plus the image uploads that are in no item yet.
create function public.admin_dealer_items(p_dealer uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  return jsonb_build_object(
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'description',i.description,'category',i.category,'signer',i.signer,
        'issuer',i.issuer,'certificate_number',i.certificate_number,'certificate_company',i.certificate_company,'status',i.status,'listing_id',i.listing_id,
        'flagged_at',i.flagged_at,'flag_note',i.flag_note,'created_at',i.created_at,
        'photos',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'file_name',u.file_name,'storage_path',u.storage_path,'cleaned_path',u.cleaned_path,'mime_type',u.mime_type) order by t.ord)
          from unnest(i.photo_ids) with ordinality as t(id,ord) join public.dealer_uploads u on u.id=t.id),'[]'::jsonb),
        'certificate',(select jsonb_build_object('id',u.id,'file_name',u.file_name,'storage_path',u.storage_path,'mime_type',u.mime_type) from public.dealer_uploads u where u.id=i.certificate_id))
      order by (i.status='new') desc, i.flagged_at desc nulls last, i.created_at) from public.dealer_items i where i.dealer_id=p_dealer),'[]'::jsonb),
    'unassigned',coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'file_name',u.file_name,'storage_path',u.storage_path,'cleaned_path',u.cleaned_path,'mime_type',u.mime_type) order by u.created_at, u.file_name)
      from public.dealer_uploads u where u.dealer_id=p_dealer and u.mime_type like 'image/%' and u.status='new'
        and not exists(select 1 from public.dealer_items i where i.dealer_id=p_dealer and i.status<>'skipped' and (u.id=any(i.photo_ids) or u.id=i.certificate_id))),'[]'::jsonb));
end;$$;
revoke all on function public.admin_dealer_items(uuid) from public,anon;
grant execute on function public.admin_dealer_items(uuid) to authenticated;

-- The operator corrects a group: wording, certificate details, which photos, which one is the certificate; or skips it; or clears the seller's flag.
create function public.admin_update_dealer_item(p_item uuid, p_patch jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare item public.dealer_items; photos uuid[]; cert uuid;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  select * into item from public.dealer_items where id=p_item;
  if not found then raise exception 'No such item.'; end if;
  photos:=item.photo_ids; cert:=item.certificate_id;
  if p_patch ? 'photo_ids' then
    select coalesce(array_agg(u.id order by ord),'{}') into photos
      from jsonb_array_elements_text(coalesce(p_patch->'photo_ids','[]'::jsonb)) with ordinality as t(id,ord)
      join public.dealer_uploads u on u.id::text=t.id and u.dealer_id=item.dealer_id and u.mime_type like 'image/%';
  end if;
  if p_patch ? 'certificate_id' then
    cert:=null;
    if p_patch->>'certificate_id' is not null then
      select u.id into cert from public.dealer_uploads u where u.id::text=p_patch->>'certificate_id' and u.dealer_id=item.dealer_id and u.mime_type like 'image/%';
    end if;
    photos:=array_remove(photos,cert);
  end if;
  update public.dealer_items set
    title=case when p_patch ? 'title' then nullif(left(btrim(coalesce(p_patch->>'title','')),120),'') else title end,
    description=case when p_patch ? 'description' then nullif(left(btrim(coalesce(p_patch->>'description','')),4000),'') else description end,
    category=case when p_patch ? 'category' then (case when p_patch->>'category' in ('Sports','Comics','Art','Entertainment','History') then p_patch->>'category' end) else category end,
    signer=case when p_patch ? 'signer' then nullif(left(btrim(coalesce(p_patch->>'signer','')),100),'') else signer end,
    issuer=case when p_patch ? 'issuer' then nullif(left(btrim(coalesce(p_patch->>'issuer','')),40),'') else issuer end,
    certificate_number=case when p_patch ? 'certificate_number' then nullif(left(btrim(coalesce(p_patch->>'certificate_number','')),80),'') else certificate_number end,
    certificate_company=case when p_patch ? 'certificate_company' then nullif(left(btrim(coalesce(p_patch->>'certificate_company','')),100),'') else certificate_company end,
    photo_ids=photos, certificate_id=cert,
    status=case when p_patch->>'status' in ('new','skipped') and status<>'drafted' then p_patch->>'status' else status end,
    flagged_at=case when coalesce((p_patch->>'clear_flag')::boolean,false) then null else flagged_at end,
    flag_note=case when coalesce((p_patch->>'clear_flag')::boolean,false) then null else flag_note end,
    updated_at=now()
  where id=p_item;
end;$$;
revoke all on function public.admin_update_dealer_item(uuid,jsonb) from public,anon;
grant execute on function public.admin_update_dealer_item(uuid,jsonb) to authenticated;

-- The operator starts a group by hand from photos the sorter left over.
create function public.admin_add_dealer_item(p_dealer uuid, p_photo_ids jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare photos uuid[]; new_id uuid;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  select coalesce(array_agg(u.id order by ord),'{}') into photos
    from jsonb_array_elements_text(coalesce(p_photo_ids,'[]'::jsonb)) with ordinality as t(id,ord)
    join public.dealer_uploads u on u.id::text=t.id and u.dealer_id=p_dealer and u.mime_type like 'image/%';
  if cardinality(photos)=0 then raise exception 'Choose at least one photo.'; end if;
  insert into public.dealer_items(dealer_id,photo_ids) values(p_dealer,photos) returning id into new_id;
  return new_id;
end;$$;
revoke all on function public.admin_add_dealer_item(uuid,jsonb) from public,anon;
grant execute on function public.admin_add_dealer_item(uuid,jsonb) to authenticated;

-- Turns a checked group into the dealer's draft listing. Called by dealer-admin (service role) once the photos are in listing-media. The listing waits
-- at the lowest price until the dealer sets theirs from the price link. The certificate details follow the same rule as every other listing.
create function public.admin_create_dealer_draft(p_item uuid, p_title text, p_description text, p_category text, p_issuer text, p_number text, p_company text, p_media jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare item public.dealer_items; new_id uuid; m jsonb; pos integer:=0; v_issuer text; v_number text; v_company text; touched uuid[];
begin
  select * into item from public.dealer_items where id=p_item;
  if not found then raise exception 'No such item.'; end if;
  if item.status='drafted' and item.listing_id is not null and exists(select 1 from public.listings where id=item.listing_id and status<>'archived') then raise exception 'This item already has a listing.'; end if;
  if jsonb_typeof(p_media)<>'array' or jsonb_array_length(p_media)=0 then raise exception 'Add at least one photo.'; end if;
  v_issuer:=nullif(lower(btrim(coalesce(p_issuer,''))),''); v_number:=nullif(btrim(coalesce(p_number,'')),''); v_company:=nullif(btrim(coalesce(p_company,'')),'');
  if v_issuer is null or v_issuer='none' then v_issuer:=null; v_number:=null; v_company:=null;
  elsif v_issuer='fiterman' then v_number:=null; v_company:=null;
  elsif v_issuer not in ('psa','jsa','bas','sgc','cgc','uda','fanatics','steiner','tristar','mlb','frameworth','tag','sia','meigray','mears','resolution','other') then
    v_company:=coalesce(v_company,p_issuer); v_issuer:='other';
  end if;
  if v_issuer is not null and v_issuer<>'fiterman' and v_number is null then raise exception 'Enter the certificate number, or choose no certificate.'; end if;
  if v_issuer='other' and (v_company is null or char_length(v_company)<2) then raise exception 'Enter the company that issued the certificate.'; end if;
  if v_issuer is not null and v_issuer<>'other' then v_company:=null; end if;
  insert into public.listings(seller_id,title,description,category,price_cents,status,certificate_issuer,certificate_number,certificate_company)
    values(item.dealer_id,btrim(p_title),btrim(p_description),p_category,100,'draft',v_issuer,v_number,v_company) returning id into new_id;
  for m in select * from jsonb_array_elements(p_media) loop
    if (m->>'path') is null or left(m->>'path',char_length(item.dealer_id::text)+1)<>item.dealer_id::text||'/' then raise exception 'A photo is not in this dealer''s folder.'; end if;
    if pos>8 then exit; end if;
    insert into public.listing_media(path,listing_id,kind,position) values(m->>'path',new_id,case when m->>'kind'='certificate' then 'certificate' else 'item' end,pos);
    pos:=pos+1;
  end loop;
  touched:=item.photo_ids||coalesce(array[item.certificate_id],'{}');
  update public.dealer_uploads set status='imported' where id=any(touched) and status='new';
  update public.dealer_items set status='drafted', listing_id=new_id, flagged_at=null, flag_note=null, updated_at=now() where id=p_item;
  return jsonb_build_object('listing_id',new_id);
end;$$;
revoke all on function public.admin_create_dealer_draft(uuid,text,text,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.admin_create_dealer_draft(uuid,text,text,text,text,text,text,jsonb) to service_role;

-- The price page shows the certificate with each item, and leaves out an item the seller has flagged until the operator has fixed it.
create or replace function public.use_dealer_price_link(p_token_hash text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links; dealer public.dealer_profiles;
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then return null; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then return null; end if;
  update public.dealer_price_links set last_used_at=now() where id=link.id;
  return jsonb_build_object('dealer_id',dealer.user_id,'business_name',dealer.business_name,'fee_bps',dealer.fee_bps,
    'payouts_ready',exists(select 1 from public.stripe_accounts where user_id=dealer.user_id and charges_enabled),
    'ship_from',(select shipping_address from public.profiles where id=dealer.user_id),
    'phone',dealer.contact_phone,
    'items',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'title',l.title,'description',l.description,
        'suggested_cents',case when l.price_cents>100 then l.price_cents end,
        'photo_path',(select m.path from public.listing_media m where m.listing_id=l.id and m.kind='item' order by m.position limit 1),
        'certificate_path',(select m.path from public.listing_media m where m.listing_id=l.id and m.kind='certificate' order by m.position limit 1),
        'certificate_issuer',l.certificate_issuer,'certificate_number',l.certificate_number,'certificate_company',l.certificate_company) order by l.created_at)
      from public.listings l where l.seller_id=dealer.user_id and l.status='draft'
        and not exists(select 1 from public.dealer_items i where i.listing_id=l.id and i.flagged_at is not null)),'[]'::jsonb));
end;$$;

-- "Not the right certificate": the item goes back to the operator with the seller's note, and the operators are told.
create function public.dealer_flag_item(p_token_hash text, p_listing uuid, p_note text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare link public.dealer_price_links; dealer public.dealer_profiles; op record; n text:=nullif(left(btrim(coalesce(p_note,'')),500),'');
begin
  select * into link from public.dealer_price_links where token_hash=p_token_hash and revoked_at is null and expires_at>now();
  if not found then raise exception 'This link has expired. Ask us for a new one.'; end if;
  select * into dealer from public.dealer_profiles where user_id=link.dealer_id and active;
  if not found then raise exception 'This link has expired. Ask us for a new one.'; end if;
  if not exists(select 1 from public.listings where id=p_listing and seller_id=link.dealer_id and status='draft') then raise exception 'That item is no longer waiting for a price.'; end if;
  update public.dealer_items set flagged_at=now(), flag_note=n, updated_at=now() where listing_id=p_listing and dealer_id=link.dealer_id;
  if not found then
    insert into public.dealer_items(dealer_id,title,status,listing_id,flagged_at,flag_note)
      select seller_id,title,'drafted',id,now(),n from public.listings where id=p_listing;
  end if;
  begin
    for op in select user_id from public.operators loop
      perform public.notify_push(op.user_id,'Wrong certificate: '||left(dealer.business_name,40),coalesce(n,'The seller says the certificate on one of their drafts is not the right one.'),'/account/admin');
    end loop;
  exception when others then null;
  end;
  return jsonb_build_object('ok',true);
end;$$;
revoke all on function public.dealer_flag_item(text,uuid,text) from public,anon,authenticated;
grant execute on function public.dealer_flag_item(text,uuid,text) to service_role;
