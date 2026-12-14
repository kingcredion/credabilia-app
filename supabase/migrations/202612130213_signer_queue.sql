begin;

-- The autograph guide to-do list: who we want a guide for, how much public interest there is, and how far each one has got. Staff only; nothing public reads it.
create table public.signer_queue (
  name text primary key check (length(name) between 2 and 120),
  category text not null,
  interest_rank integer,
  views_60d integer,
  status text not null default 'queued' check (status in ('queued','researching','drafted','live','skipped')),
  slug text,
  note text,
  updated_at timestamptz not null default now()
);
create index signer_queue_next on public.signer_queue (status, interest_rank);
alter table public.signer_queue enable row level security;
revoke all on public.signer_queue from public, anon, authenticated;
grant select on public.signer_queue to authenticated;
create policy signer_queue_staff_read on public.signer_queue for select to authenticated using (public.is_operator());

commit;
