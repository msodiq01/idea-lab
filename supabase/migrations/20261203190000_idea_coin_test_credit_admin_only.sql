CREATE OR REPLACE FUNCTION public.idea_coin_grant_test_credit(p_admin_user_id uuid, p_target_user_id uuid, p_amount_ic bigint, p_reason text, p_idempotency_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_balance bigint;
  v_existing wallet_private.transactions%rowtype;
begin
  if p_admin_user_id is null or p_target_user_id is null
     or p_amount_ic is null or p_amount_ic not between 1 and 100
     or p_reason is null or char_length(btrim(p_reason)) not between 5 and 180
     or p_idempotency_key is null or p_idempotency_key !~ '^[0-9a-fA-F-]{36}$' then
    return jsonb_build_object('ok',false,'code','INVALID_TEST_CREDIT');
  end if;

  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id=p_admin_user_id and ur.role in ('admin','moderator')
  ) then
    return jsonb_build_object('ok',false,'code','ADMIN_REQUIRED');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key,0));

  select t.* into v_existing
  from wallet_private.transactions t
  where t.idempotency_key='test-credit:'||p_idempotency_key;

  if found then
    if v_existing.user_id<>p_target_user_id
       or v_existing.amount_ic<>p_amount_ic
       or v_existing.metadata->>'reason'<>btrim(p_reason) then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object('ok',true,'replay',true,
      'balanceIc',v_existing.balance_after_ic,'creditedIc',v_existing.amount_ic);
  end if;

  select a.balance_ic into v_balance
  from wallet_private.accounts a
  where a.user_id=p_target_user_id
    and a.environment='test'
    and a.account_status='active'
  for update;

  if not found then
    return jsonb_build_object('ok',false,'code','WALLET_NOT_ACTIVE');
  end if;

  update wallet_private.accounts
  set balance_ic=balance_ic+p_amount_ic,updated_at=now()
  where user_id=p_target_user_id;

  insert into wallet_private.transactions(
    user_id,direction,transaction_type,amount_ic,balance_before_ic,balance_after_ic,
    reference_type,reference_id,idempotency_key,description,metadata
  ) values (
    p_target_user_id,'credit','test_topup',p_amount_ic,v_balance,v_balance+p_amount_ic,
    'admin_test_credit',p_admin_user_id,'test-credit:'||p_idempotency_key,
    'IDEA COIN sinov krediti',
    jsonb_build_object('reason',btrim(p_reason),'admin_user_id',p_admin_user_id,
      'environment','test','real_money',false)
  );

  return jsonb_build_object('ok',true,'replay',false,
    'balanceIc',v_balance+p_amount_ic,'creditedIc',p_amount_ic);
end;
$function$


revoke all on function public.idea_coin_grant_test_credit(uuid,uuid,bigint,text,text)
from public,anon,authenticated;
grant execute on function public.idea_coin_grant_test_credit(uuid,uuid,bigint,text,text)
to service_role;
