-- Three more known issuers, researched 2026-12-17 (profiles in src/certificates.js):
--   Mounted Memories (74) and NFL Auction (75): no public lookup, so each is handled like MeiGray/Frameworth: a flat rating counted in full, never cut to 75%, and left off
--   the operator's "check certificates with the issuer" list (there is no record to check a number against).
--   Global Authentics (60): it has a public Cert Check page, so it is handled like PSA or JSA: a seller-entered number counts at 75% until an operator checks it, and it
--   stays on the operator's check list.
-- Ratings are Credabilia's own product settings. Same pattern as 202610280167_game_used_issuers.sql.
begin;

alter table public.listings drop constraint certificate_details_valid;

-- A listing that named one of these exactly as "Other" moves to the real issuer. Exact names only: "NFL hologram" or the old Global Authentication Inc. are not moved.
update public.listings set certificate_issuer='mounted', certificate_company=null
  where certificate_issuer='other' and lower(btrim(certificate_company)) in ('mounted memories','mounted memories inc','mounted memories inc.','fanatics mounted memories');
update public.listings set certificate_issuer='global', certificate_company=null
  where certificate_issuer='other' and lower(btrim(certificate_company)) in ('global authentics','global authentics llc','globalauthentics');
update public.listings set certificate_issuer='nflauction', certificate_company=null
  where certificate_issuer='other' and lower(btrim(certificate_company)) in ('nfl auction','nflauction','nfl auction loa','nflauction.nfl.com');

alter table public.listings add constraint certificate_details_valid check (
  (certificate_issuer is null and certificate_number is null and certificate_company is null)
  or (certificate_issuer='fiterman' and certificate_number is null and certificate_company is null)
  or (certificate_issuer is not null and certificate_number is not null
    and certificate_issuer in ('psa','jsa','bas','sgc','cgc','uda','fanatics','steiner','tristar','mlb','frameworth','tag','sia','meigray','mears','resolution','mounted','global','nflauction','other')
    and certificate_number ~ '^[A-Za-z0-9][A-Za-z0-9 ._/-]{0,79}$'
    and ((certificate_issuer='other' and certificate_company is not null and char_length(btrim(certificate_company)) between 2 and 100)
      or (certificate_issuer<>'other' and certificate_company is null)))
);

create or replace function public.certificate_rating(p_issuer text) returns integer
language sql immutable set search_path='' as $$
  select case p_issuer when 'psa' then 95 when 'jsa' then 92 when 'bas' then 93 when 'sgc' then 90 when 'cgc' then 91 when 'uda' then 88
    when 'fanatics' then 87 when 'steiner' then 85 when 'tristar' then 84 when 'mlb' then 89
    when 'tag' then 75 when 'sia' then 70 when 'meigray' then 70 when 'mears' then 72 when 'resolution' then 72
    when 'mounted' then 74 when 'nflauction' then 75 when 'global' then 60
    when 'frameworth' then 65 when 'fiterman' then 55 else 50 end;
$$;

create or replace function public.certificate_credit(p_issuer text, p_number text, p_checked_at timestamptz) returns integer
language sql immutable set search_path='' as $$
  select case when p_issuer is null then 25
    when p_issuer='fiterman' then public.certificate_rating('fiterman')
    when p_number is null then 25
    when p_issuer in ('frameworth','tag','sia','meigray','mears','resolution','mounted','nflauction') then public.certificate_rating(p_issuer)
    when p_checked_at is not null then public.certificate_rating(p_issuer)
    else round(public.certificate_rating(p_issuer)*0.75)::integer end;
$$;

-- At checkout, Mounted Memories and NFL Auction are "no record to look up", like Frameworth. Global Authentics stays "seller reported, not yet checked".
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.checkout_risk_profile(uuid,uuid)'::regprocedure) into def;
  patched:=replace(def,'l.certificate_issuer in (''fiterman'',''frameworth'',''tag'',''sia'',''meigray'',''mears'',''resolution'')','l.certificate_issuer in (''fiterman'',''frameworth'',''tag'',''sia'',''meigray'',''mears'',''resolution'',''mounted'',''nflauction'')');
  if patched=def then raise exception 'checkout_risk_profile did not contain the expected issuer list'; end if;
  execute patched;
end;
$patch$;

-- The operator's check list leaves out the two with nothing to check against.
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.admin_list_certificates_to_check()'::regprocedure) into def;
  patched:=replace(def,'l.certificate_issuer not in (''frameworth'',''tag'',''sia'',''meigray'',''mears'',''resolution'')','l.certificate_issuer not in (''frameworth'',''tag'',''sia'',''meigray'',''mears'',''resolution'',''mounted'',''nflauction'')');
  if patched=def then raise exception 'admin_list_certificates_to_check did not contain the expected issuer list'; end if;
  execute patched;
end;
$patch$;

-- A dealer draft can name the new issuers instead of turning them into "Other".
do $patch$
declare def text; patched text;
begin
  select pg_get_functiondef('public.admin_create_dealer_draft(uuid,text,text,text,text,text,text,jsonb)'::regprocedure) into def;
  patched:=replace(def,'''mears'',''resolution'',''other'')','''mears'',''resolution'',''mounted'',''global'',''nflauction'',''other'')');
  if patched=def then raise exception 'admin_create_dealer_draft did not contain the expected issuer list'; end if;
  execute patched;
end;
$patch$;

commit;
