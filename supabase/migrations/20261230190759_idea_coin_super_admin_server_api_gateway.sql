create or replace function public.idea_coin_super_admin_distribute_test_ic(
  p_actor_user_id uuid,
  p_session_id text,
  p_target_wallet_id text,
  p_amount_ic bigint,
  p_distribution_type text,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select wallet_private.super_admin_distribute_test_ic(
    p_actor_user_id,p_session_id,p_target_wallet_id,p_amount_ic,
    p_distribution_type,p_reason,p_idempotency_key
  );
$$;

create or replace function public.idea_coin_super_admin_dashboard(
  p_actor_user_id uuid,
  p_session_id text,
  p_search text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserve wallet_private.reserve_accounts%rowtype;
  v_wallets jsonb;
begin
  if p_actor_user_id is null or p_session_id is null
     or not exists (
       select 1 from public.user_roles ur
       where ur.user_id=p_actor_user_id and ur.role='super_admin'
     )
     or not exists (
       select 1 from public.super_admin_access sa
       where sa.user_id=p_actor_user_id
         and sa.session_id=p_session_id
         and sa.expires_at>now()
         and sa.verified_at>now()-interval '8 hours'
     ) then
    return jsonb_build_object('ok',false,'code','SUPER_ADMIN_MFA_REQUIRED');
  end if;

  select * into v_reserve
  from wallet_private.reserve_accounts
  where id=1 and environment='test';

  select coalesce(jsonb_agg(jsonb_build_object(
    'walletId',x.wallet_id,'userId',x.user_id,'fullName',x.full_name,
    'balanceIc',x.balance_ic,'status',x.account_status
  ) order by x.wallet_id),'[]'::jsonb)
  into v_wallets
  from (
    select a.wallet_id,a.user_id,p.full_name,a.balance_ic,a.account_status
    from wallet_private.accounts a
    left join public.profiles p on p.id=a.user_id
    where a.environment='test'
      and (
        nullif(btrim(coalesce(p_search,'')),'') is null
        or a.wallet_id ilike '%'||btrim(p_search)||'%'
        or coalesce(p.full_name,'') ilike '%'||btrim(p_search)||'%'
      )
    order by a.wallet_id
    limit greatest(1,least(coalesce(p_limit,50),100))
  ) x;

  return jsonb_build_object(
    'ok',true,'mode','test',
    'reserve',jsonb_build_object(
      'walletId',v_reserve.wallet_id,'authorizedSupplyIc',v_reserve.authorized_supply_ic,
      'balanceIc',v_reserve.balance_ic,'distributedIc',v_reserve.distributed_ic,
      'environment',v_reserve.environment
    ),
    'wallets',v_wallets
  );
end;
$$;

revoke all on function public.idea_coin_super_admin_distribute_test_ic(uuid,text,text,bigint,text,text,uuid)
  from public,anon,authenticated;
grant execute on function public.idea_coin_super_admin_distribute_test_ic(uuid,text,text,bigint,text,text,uuid)
  to service_role;

revoke all on function public.idea_coin_super_admin_dashboard(uuid,text,text,integer)
  from public,anon,authenticated;
grant execute on function public.idea_coin_super_admin_dashboard(uuid,text,text,integer)
  to service_role;
