-- How many members /sell/start may say have joined: the real count. Operators, Credabilia's own and test accounts, and closed or banned accounts are not counted.
create or replace function public.start_page_members()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int from public.profiles p join auth.users u on u.id = p.id
  where p.deleted_at is null and p.banned_at is null
    and not exists (select 1 from public.operators o where o.user_id = p.id)
    and coalesce(u.email, '') !~* '@credabilia\.|test|review|example';
$$;
revoke all on function public.start_page_members() from public;
grant execute on function public.start_page_members() to anon, authenticated;
