begin;

-- Official rules, section 2: Credabilia owners, employees, operators and their households cannot enter a giveaway. Operators were already refused, but the owner's other
-- account is not an operator (and must not become one just to be refused, which would hand it admin rights), so it got in and collected tickets. This list covers those accounts.
create table public.giveaway_blocked_accounts(
  user_id uuid primary key references public.profiles(id) on delete cascade,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.giveaway_blocked_accounts enable row level security;
revoke all on public.giveaway_blocked_accounts from public, anon, authenticated;

create or replace function public.giveaway_user_ok(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where p.id=p_user and p.banned_at is null and p.deleted_at is null and u.email is not null and u.email not ilike 'appreview@%'
      and not exists(select 1 from public.operators o where o.user_id=p.id)
      and not exists(select 1 from public.giveaway_blocked_accounts b where b.user_id=p.id));
$$;

-- Today the only such account is the one whose placeholder items sort last (202610160150).
insert into public.giveaway_blocked_accounts(user_id,note)
  select s.seller_id,'Sponsor''s own account' from public.placeholder_sellers s join public.profiles p on p.id=s.seller_id
  on conflict do nothing;

commit;
