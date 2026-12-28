alter table public.super_admin_access
  add column if not exists session_id text;
