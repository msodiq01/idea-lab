create sequence if not exists wallet_private.wallet_id_seq;

alter table wallet_private.accounts
  add column if not exists wallet_id text;

update wallet_private.accounts
set wallet_id = 'ICW-' || lpad(nextval('wallet_private.wallet_id_seq')::text, 8, '0')
where wallet_id is null;

alter table wallet_private.accounts
  alter column wallet_id set not null;

create unique index if not exists wallet_accounts_wallet_id_uidx
  on wallet_private.accounts(wallet_id);

create or replace function wallet_private.assign_wallet_id()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.wallet_id is null or btrim(new.wallet_id) = '' then
    new.wallet_id := 'ICW-' || lpad(nextval('wallet_private.wallet_id_seq')::text, 8, '0');
  end if;
  return new;
end;
$$;

revoke all on function wallet_private.assign_wallet_id() from public, anon, authenticated;
drop trigger if exists wallet_accounts_assign_wallet_id on wallet_private.accounts;
create trigger wallet_accounts_assign_wallet_id
before insert on wallet_private.accounts
for each row execute function wallet_private.assign_wallet_id();

alter table wallet_private.transactions
  add column if not exists source_type text not null default 'legacy';

alter table wallet_private.transactions
  drop constraint if exists wallet_transactions_source_type_check;

alter table wallet_private.transactions
  add constraint wallet_transactions_source_type_check
  check (source_type in ('legacy','purchased','bonus','reward','promotion','teacher_earnings','admin_adjustment','refund'));

create or replace view public.wallet_my_summary as
select user_id, balance_ic, account_status, environment, created_at, updated_at, wallet_id
from wallet_private.accounts
where user_id = (select auth.uid());

create or replace view public.wallet_my_transactions as
select id, direction, transaction_type, amount_ic, balance_before_ic, balance_after_ic,
       reference_type, description, created_at, source_type
from wallet_private.transactions
where user_id = (select auth.uid());

create table if not exists wallet_private.reserve_accounts (
  id smallint primary key check (id = 1),
  wallet_id text not null unique,
  authorized_supply_ic bigint not null check (authorized_supply_ic = 1000000),
  balance_ic bigint not null check (balance_ic >= 0),
  distributed_ic bigint not null check (distributed_ic >= 0),
  environment text not null check (environment = 'test'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reserve_supply_reconciles check (balance_ic + distributed_ic = authorized_supply_ic)
);

insert into wallet_private.reserve_accounts
  (id, wallet_id, authorized_supply_ic, balance_ic, distributed_ic, environment)
values (1, 'ICW-RESERVE-0001', 1000000, 1000000, 0, 'test')
on conflict (id) do nothing;

create table if not exists wallet_private.reserve_transactions (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references public.profiles(id) on delete restrict,
  target_user_id uuid not null references wallet_private.accounts(user_id) on delete restrict,
  target_wallet_id text not null,
  amount_ic bigint not null check (amount_ic > 0),
  distribution_type text not null check (distribution_type in ('bonus','reward','promotion','education_reward','support_adjustment')),
  reason text not null check (char_length(btrim(reason)) between 5 and 180),
  idempotency_key uuid not null unique,
  reserve_balance_before_ic bigint not null check (reserve_balance_before_ic >= 0),
  reserve_balance_after_ic bigint not null check (reserve_balance_after_ic >= 0),
  user_balance_before_ic bigint not null check (user_balance_before_ic >= 0),
  user_balance_after_ic bigint not null check (user_balance_after_ic >= 0),
  environment text not null check (environment = 'test'),
  created_at timestamptz not null default now(),
  constraint reserve_tx_amount_math check (reserve_balance_before_ic = reserve_balance_after_ic + amount_ic),
  constraint user_tx_amount_math check (user_balance_after_ic = user_balance_before_ic + amount_ic)
);

alter table wallet_private.reserve_accounts enable row level security;
alter table wallet_private.reserve_transactions enable row level security;
revoke all on wallet_private.reserve_accounts from public, anon, authenticated;
revoke all on wallet_private.reserve_transactions from public, anon, authenticated;

create or replace function wallet_private.reject_reserve_ledger_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  raise exception 'Reserve ledger is append-only';
end;
$$;

revoke all on function wallet_private.reject_reserve_ledger_mutation() from public, anon, authenticated;

drop trigger if exists reserve_transactions_no_mutation on wallet_private.reserve_transactions;
create trigger reserve_transactions_no_mutation
before update or delete on wallet_private.reserve_transactions
for each row execute function wallet_private.reject_reserve_ledger_mutation();

create or replace function wallet_private.super_admin_distribute_test_ic(
  p_actor_user_id uuid,
  p_session_id text,
  p_target_wallet_id text,
  p_amount_ic bigint,
  p_distribution_type text,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserve wallet_private.reserve_accounts%rowtype;
  v_account wallet_private.accounts%rowtype;
  v_existing wallet_private.reserve_transactions%rowtype;
  v_tx_id uuid;
begin
  if p_actor_user_id is null
     or p_session_id is null or length(p_session_id) < 20
     or p_target_wallet_id is null or p_target_wallet_id !~ '^ICW-[0-9]{8}$'
     or p_amount_ic is null or p_amount_ic not between 1 and 100000
     or p_distribution_type is null or p_distribution_type not in ('bonus','reward','promotion','education_reward','support_adjustment')
     or p_reason is null or char_length(btrim(p_reason)) not between 5 and 180
     or p_idempotency_key is null then
    return jsonb_build_object('ok',false,'code','INVALID_DISTRIBUTION');
  end if;

  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id = p_actor_user_id and ur.role = 'super_admin'
  ) then
    return jsonb_build_object('ok',false,'code','SUPER_ADMIN_REQUIRED');
  end if;

  if not exists (
    select 1 from public.super_admin_access sa
    where sa.user_id = p_actor_user_id
      and sa.session_id = p_session_id
      and sa.expires_at > now()
      and sa.verified_at > now() - interval '8 hours'
  ) then
    return jsonb_build_object('ok',false,'code','SUPER_ADMIN_MFA_REQUIRED');
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_idempotency_key::text, 0));

  select * into v_existing
  from wallet_private.reserve_transactions
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.actor_user_id <> p_actor_user_id
       or v_existing.target_wallet_id <> p_target_wallet_id
       or v_existing.amount_ic <> p_amount_ic
       or v_existing.distribution_type <> p_distribution_type
       or v_existing.reason <> btrim(p_reason) then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    return jsonb_build_object(
      'ok',true,'replay',true,'transactionId',v_existing.id,
      'walletId',v_existing.target_wallet_id,
      'creditedIc',v_existing.amount_ic,
      'balanceIc',v_existing.user_balance_after_ic,
      'reserveBalanceIc',v_existing.reserve_balance_after_ic
    );
  end if;

  select * into v_reserve
  from wallet_private.reserve_accounts
  where id = 1 and environment = 'test'
  for update;

  if not found then
    return jsonb_build_object('ok',false,'code','RESERVE_NOT_CONFIGURED');
  end if;

  select * into v_account
  from wallet_private.accounts
  where wallet_id = p_target_wallet_id
    and environment = 'test'
    and account_status = 'active'
  for update;

  if not found then
    return jsonb_build_object('ok',false,'code','WALLET_NOT_ACTIVE');
  end if;

  if v_reserve.balance_ic < p_amount_ic then
    return jsonb_build_object('ok',false,'code','RESERVE_INSUFFICIENT');
  end if;

  update wallet_private.reserve_accounts
  set balance_ic = balance_ic - p_amount_ic,
      distributed_ic = distributed_ic + p_amount_ic,
      updated_at = now()
  where id = 1;

  update wallet_private.accounts
  set balance_ic = balance_ic + p_amount_ic,
      updated_at = now()
  where user_id = v_account.user_id;

  insert into wallet_private.reserve_transactions (
    actor_user_id,target_user_id,target_wallet_id,amount_ic,distribution_type,
    reason,idempotency_key,reserve_balance_before_ic,reserve_balance_after_ic,
    user_balance_before_ic,user_balance_after_ic,environment
  ) values (
    p_actor_user_id,v_account.user_id,v_account.wallet_id,p_amount_ic,p_distribution_type,
    btrim(p_reason),p_idempotency_key,v_reserve.balance_ic,v_reserve.balance_ic-p_amount_ic,
    v_account.balance_ic,v_account.balance_ic+p_amount_ic,'test'
  ) returning id into v_tx_id;

  insert into wallet_private.transactions (
    user_id,direction,transaction_type,amount_ic,balance_before_ic,balance_after_ic,
    reference_type,reference_id,idempotency_key,description,metadata,source_type
  ) values (
    v_account.user_id,'credit','admin_adjustment',p_amount_ic,
    v_account.balance_ic,v_account.balance_ic+p_amount_ic,
    'reserve_distribution',v_tx_id,'super-admin-distribution:'||p_idempotency_key::text,
    btrim(p_reason),
    jsonb_build_object(
      'distribution_type',p_distribution_type,
      'actor_user_id',p_actor_user_id,
      'wallet_id',v_account.wallet_id,
      'environment','test',
      'real_money',false
    ),
    p_distribution_type
  );

  return jsonb_build_object(
    'ok',true,'replay',false,'transactionId',v_tx_id,
    'walletId',v_account.wallet_id,'creditedIc',p_amount_ic,
    'balanceIc',v_account.balance_ic+p_amount_ic,
    'reserveBalanceIc',v_reserve.balance_ic-p_amount_ic
  );
end;
$$;

revoke all on function wallet_private.super_admin_distribute_test_ic(uuid,text,text,bigint,text,text,uuid)
  from public, anon, authenticated;
grant execute on function wallet_private.super_admin_distribute_test_ic(uuid,text,text,bigint,text,text,uuid)
  to service_role;
