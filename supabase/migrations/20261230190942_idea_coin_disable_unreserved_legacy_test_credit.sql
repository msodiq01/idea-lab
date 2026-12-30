create or replace function public.idea_coin_grant_test_credit(
  p_admin_user_id uuid,
  p_target_user_id uuid,
  p_amount_ic bigint,
  p_reason text,
  p_idempotency_key text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'ok', false,
    'code', 'LEGACY_TEST_CREDIT_DISABLED',
    'message', 'Unreserved legacy test credits are disabled. Use the Super Admin reserve workflow.'
  );
$$;

revoke all on function public.idea_coin_grant_test_credit(uuid,uuid,bigint,text,text)
  from public, anon, authenticated;
grant execute on function public.idea_coin_grant_test_credit(uuid,uuid,bigint,text,text)
  to service_role;
