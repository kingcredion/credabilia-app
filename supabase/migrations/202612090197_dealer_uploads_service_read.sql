-- The dealer-admin function opens a dealer's file only after checking it is a recorded upload, so the server role needs to read that table.
-- (The original migration revoked table access from everyone except through functions, which also removed this.)
grant select on public.dealer_uploads to service_role;
