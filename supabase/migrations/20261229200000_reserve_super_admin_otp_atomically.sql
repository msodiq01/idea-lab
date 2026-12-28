create or replace function public.reserve_super_admin_otp(p_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_created_at timestamptz;
begin
  if p_user_id is null then
    return false;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));

  select created_at
    into v_created_at
    from public.super_admin_otp_challenges
   where user_id = p_user_id
   for update;

  if found and v_created_at > now() - interval '60 seconds' then
    return false;
  end if;

  insert into public.super_admin_otp_challenges
    (user_id, created_at, consumed_at, otp_verified_at, attempts)
  values
    (p_user_id, now(), null, null, 0)
  on conflict (user_id) do update
    set created_at = excluded.created_at,
        consumed_at = null,
        otp_verified_at = null,
        attempts = 0;

  return true;
end;
$$;

revoke all on function public.reserve_super_admin_otp(uuid) from public;
revoke all on function public.reserve_super_admin_otp(uuid) from anon;
revoke all on function public.reserve_super_admin_otp(uuid) from authenticated;
grant execute on function public.reserve_super_admin_otp(uuid) to service_role;