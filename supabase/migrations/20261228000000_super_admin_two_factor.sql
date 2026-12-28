create table if not exists public.super_admin_otp_challenges (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null,
  consumed_at timestamptz,
  otp_verified_at timestamptz
);
create table if not exists public.super_admin_security (
  id boolean primary key default true check (id = true),
  password_salt text not null,
  password_hash text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.super_admin_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_at timestamptz not null,
  expires_at timestamptz not null
);
alter table public.super_admin_otp_challenges enable row level security;
alter table public.super_admin_security enable row level security;
alter table public.super_admin_access enable row level security;
revoke all on public.super_admin_otp_challenges, public.super_admin_security, public.super_admin_access from anon, authenticated;
grant all on public.super_admin_otp_challenges, public.super_admin_security, public.super_admin_access to service_role;