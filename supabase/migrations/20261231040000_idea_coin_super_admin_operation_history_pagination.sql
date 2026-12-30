drop function if exists public.idea_coin_super_admin_dashboard(uuid,text,text,integer);
create function public.idea_coin_super_admin_dashboard(
 p_actor_user_id uuid,p_session_id text,p_search text default null,p_limit integer default 50,p_operation_offset integer default 0
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_reserve wallet_private.reserve_accounts%rowtype; v_wallets jsonb; v_operations jsonb; v_operations_has_more boolean:=false;
begin
 if p_actor_user_id is null or p_session_id is null
 or not exists(select 1 from public.user_roles ur where ur.user_id=p_actor_user_id and ur.role='super_admin')
 or not exists(select 1 from public.super_admin_access sa where sa.user_id=p_actor_user_id and sa.session_id=p_session_id and sa.expires_at>now() and sa.verified_at>now()-interval '8 hours') then
  return jsonb_build_object('ok',false,'code','SUPER_ADMIN_MFA_REQUIRED');
 end if;
 select * into v_reserve from wallet_private.reserve_accounts where id=1 and environment='test';
 select coalesce(jsonb_agg(jsonb_build_object('walletId',x.wallet_id,'userId',x.user_id,'fullName',x.full_name,'balanceIc',x.balance_ic,'status',x.account_status) order by x.wallet_id),'[]'::jsonb)
 into v_wallets from (
  select a.wallet_id,a.user_id,p.full_name,a.balance_ic,a.account_status from wallet_private.accounts a
  left join public.profiles p on p.id=a.user_id where a.environment='test'
  and (nullif(btrim(coalesce(p_search,'')),'') is null or a.wallet_id ilike '%'||btrim(p_search)||'%' or coalesce(p.full_name,'') ilike '%'||btrim(p_search)||'%')
  order by a.wallet_id limit greatest(1,least(coalesce(p_limit,50),100))
 ) x;
 with page as (
  select row_number() over(order by rt.created_at desc,rt.id desc) as page_row,rt.id,rt.target_wallet_id,
   coalesce(recipient.full_name,'Foydalanuvchi') as recipient_name,coalesce(actor.full_name,'Super Admin') as actor_name,
   rt.amount_ic,rt.distribution_type,rt.reason,rt.created_at,rt.reserve_balance_before_ic,rt.reserve_balance_after_ic,rt.user_balance_before_ic,rt.user_balance_after_ic
  from wallet_private.reserve_transactions rt
  left join public.profiles recipient on recipient.id=rt.target_user_id
  left join public.profiles actor on actor.id=rt.actor_user_id
  where rt.environment='test' order by rt.created_at desc,rt.id desc
  offset greatest(0,least(coalesce(p_operation_offset,0),1000000)) limit 21
 )
 select coalesce(jsonb_agg(jsonb_build_object('transactionId',x.id,'walletId',x.target_wallet_id,'recipientName',x.recipient_name,'actorName',x.actor_name,'amountIc',x.amount_ic,'distributionType',x.distribution_type,'reason',x.reason,'createdAt',x.created_at,'reserveBalanceBeforeIc',x.reserve_balance_before_ic,'reserveBalanceAfterIc',x.reserve_balance_after_ic,'userBalanceBeforeIc',x.user_balance_before_ic,'userBalanceAfterIc',x.user_balance_after_ic) order by x.created_at desc,x.id desc) filter(where x.page_row<=20),'[]'::jsonb),
 coalesce(bool_or(x.page_row>20),false) into v_operations,v_operations_has_more from page x;
 return jsonb_build_object('ok',true,'mode','test','reserve',jsonb_build_object('walletId',v_reserve.wallet_id,'authorizedSupplyIc',v_reserve.authorized_supply_ic,'balanceIc',v_reserve.balance_ic,'distributedIc',v_reserve.distributed_ic,'environment',v_reserve.environment),'wallets',v_wallets,'operations',v_operations,'operationsHasMore',v_operations_has_more,'operationsOffset',greatest(0,least(coalesce(p_operation_offset,0),1000000)),'operationsPageSize',20);
end; $$;
revoke all on function public.idea_coin_super_admin_dashboard(uuid,text,text,integer,integer) from public,anon,authenticated;
grant execute on function public.idea_coin_super_admin_dashboard(uuid,text,text,integer,integer) to service_role;
