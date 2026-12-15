-- "Managed by Credabilia", upload first. A signed-in seller sends photos straight away: no form to fill in. The first file opens their request,
-- an operator sees the photos and approves, the files become the new managed account's uploads (same bucket, same paths), and the seller is told.
-- Nothing on the account changes before approval. The old typed request still works for anyone who has it open.

alter table public.handled_requests alter column items drop not null, alter column items set default '';
alter table public.handled_requests alter column item_count drop not null, alter column item_count set default '';

create table public.handled_intake_files (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.handled_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id),
  storage_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default now()
);
create index handled_intake_files_request on public.handled_intake_files(request_id, created_at);
alter table public.handled_intake_files enable row level security;
revoke all on public.handled_intake_files from public,anon,authenticated;

-- The seller uploads into their own intake folder of the private dealer bucket. Upload only: nothing can be read back, replaced or deleted through storage.
create policy handled_intake_upload on storage.objects for insert to authenticated
with check(bucket_id='dealer-uploads' and name like 'intake/'||auth.uid()::text||'/%' and name not like '%..%');

-- Records one file the seller just uploaded. The first file opens their request (and tells the operators once).
create function public.record_handled_intake_file(p_path text, p_name text, p_mime text, p_size bigint) returns jsonb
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
    -- Automatic names (member-1a2b3c, Collector 1a2b) are not names; the email's first part is better than nothing.
    if v_name is null or v_name ~* '^(member|collector)[- ]?[0-9a-f]{4,}$' then v_name:=split_part(v_email,'@',1); end if;
    insert into public.handled_requests(user_id,name,email,phone,items,item_count) values(actor,left(v_name,100),v_email,v_phone,'','') returning * into req;
    fresh:=true;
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
revoke all on function public.record_handled_intake_file(text,text,text,bigint) from public,anon;
grant execute on function public.record_handled_intake_file(text,text,text,bigint) to authenticated;

-- The seller's own view: the request that is waiting (or the latest answered one) and how many files it has.
create function public.my_handled_request() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor uuid:=auth.uid(); req public.handled_requests;
begin
  if actor is null then return null; end if;
  select * into req from public.handled_requests where user_id=actor order by (status='new') desc, created_at desc limit 1;
  if not found then return null; end if;
  return jsonb_build_object('status',req.status,'created_at',req.created_at,'handled_at',req.handled_at,'item_count',req.item_count,
    'files',(select count(*) from public.handled_intake_files f where f.request_id=req.id));
end;$$;
revoke all on function public.my_handled_request() from public,anon;
grant execute on function public.my_handled_request() to authenticated;

-- The operator's list carries the files, so the photos can be looked at before saying yes.
create or replace function public.admin_handled_requests() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(to_jsonb(r)||jsonb_build_object('files',coalesce((select jsonb_agg(jsonb_build_object('id',f.id,'file_name',f.file_name,
      'mime_type',f.mime_type,'size_bytes',f.size_bytes,'storage_path',f.storage_path,'created_at',f.created_at) order by f.created_at)
      from public.handled_intake_files f where f.request_id=r.id),'[]'::jsonb)) order by r.created_at)
    from public.handled_requests r where r.status='new'),'[]'::jsonb);
end;$$;

-- Approving adopts the files into the managed account (the account is made first, by the dealer-admin function) and tells the seller what happens next.
create or replace function public.admin_close_handled_request(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path='' as $$
declare req public.handled_requests;
begin
  if not public.is_operator() then raise exception 'Only an operator can do this.' using errcode='42501'; end if;
  if p_status not in ('approved','declined') then raise exception 'Invalid request.'; end if;
  select * into req from public.handled_requests where id=p_id and status='new';
  if not found then return; end if;
  if p_status='approved' then
    if not exists(select 1 from public.dealer_profiles where user_id=req.user_id and active) then raise exception 'Make the managed account first.'; end if;
    insert into public.dealer_uploads(dealer_id,link_id,storage_path,file_name,mime_type,size_bytes)
      select req.user_id,null,f.storage_path,f.file_name,f.mime_type,f.size_bytes from public.handled_intake_files f where f.request_id=req.id
      on conflict (storage_path) do nothing;
  end if;
  update public.handled_requests set status=p_status, handled_at=now() where id=p_id;
  begin
    if p_status='approved' then
      perform public.notify_push(req.user_id,'Your items are Managed by Credabilia','We are going over your photos and writing the listings. You will get a link to set your prices.','/');
      perform public.notify_klaviyo(req.email,'Managed Approved',jsonb_build_object('name',req.name,'files',(select count(*) from public.handled_intake_files f where f.request_id=req.id)));
    else
      perform public.notify_push(req.user_id,'About your Managed by Credabilia request','We cannot take these on right now. You can still list them yourself on Credabilia.','/sell');
    end if;
  exception when others then null;
  end;
end;$$;

-- Emails and pushes the dealer their price link (Klaviyo event "Dealer Price Link"). The edge function has already checked the caller is an operator and the link's shape.
create function public.email_dealer_price_link(p_dealer uuid, p_url text) returns void
language plpgsql security definer set search_path='' as $$
declare dealer public.dealer_profiles; email text;
begin
  select * into dealer from public.dealer_profiles where user_id=p_dealer and active;
  if not found then raise exception 'No active dealer with that id.'; end if;
  email:=coalesce(nullif(btrim(dealer.contact_email),''),(select u.email from auth.users u where u.id=dealer.user_id));
  if email is null then raise exception 'This dealer has no email address.'; end if;
  perform public.notify_klaviyo(email,'Dealer Price Link',jsonb_build_object('business_name',dealer.business_name,'price_url',p_url,'days',7));
  perform public.notify_push(dealer.user_id,'Your listings are ready: set your prices','Choose what each item sells for. It goes live as soon as you do.',regexp_replace(p_url,'^https?://[^/]+',''));
end;$$;
revoke all on function public.email_dealer_price_link(uuid,text) from public,anon,authenticated;
grant execute on function public.email_dealer_price_link(uuid,text) to service_role;
