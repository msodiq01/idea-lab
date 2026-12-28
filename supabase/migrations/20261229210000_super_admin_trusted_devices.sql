create table if not exists public.super_admin_trusted_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists super_admin_trusted_devices_user_active_idx
  on public.super_admin_trusted_devices(user_id, expires_at)
  where revoked_at is null;
alter table public.super_admin_trusted_devices enable row level security;
revoke all on public.super_admin_trusted_devices from anon, authenticated;
grant all on public.super_admin_trusted_devices to service_role;