alter table public.super_admin_otp_challenges
  add column if not exists attempts integer not null default 0;
