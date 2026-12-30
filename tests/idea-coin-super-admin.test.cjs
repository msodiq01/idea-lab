"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");

test("IDEA COIN user wallets display their server-assigned Wallet ID", () => {
  const page = read("wallet.html");
  const client = read("assets/idea-coin-wallet.js");
  assert.match(page, /id="walletId"/);
  assert.match(page, /idea-coin-wallet\.js\?v=20261231-wallet-id-1/);
  assert.match(client, /select\("user_id,wallet_id,balance_ic,account_status,environment"\)/);
  assert.match(client, /account\.wallet_id/);
});

test("Super Admin wallet dashboard is reachable only through the private admin entry", () => {
  const admin = read("admin.html");
  const page = read("wallet-admin.html");
  const sw = read("sw.js");
  assert.match(admin, /href="\/wallet-admin\.html"/);
  assert.match(page, /idea-coin-super-admin/);
  assert.match(page, /assets\/idea-shell\.js/);
  assert.match(page, /haqiqiy pul[\s\S]*naqdlashtirish|realMoney/i);
  assert.match(sw, /wallet-admin/);
  assert.match(sw, /fetch\(request, \{ cache: 'no-store' \}\)/);
});

test("central reserve is capped at one million test IC and keeps append-only audit", () => {
  const migration = read("supabase/migrations/20261230190737_idea_coin_super_admin_test_reserve_wallet_ids.sql");
  assert.match(migration, /authorized_supply_ic bigint not null check \(authorized_supply_ic = 1000000\)/);
  assert.match(migration, /environment text not null check \(environment = 'test'\)/);
  assert.match(migration, /reserve_supply_reconciles/);
  assert.match(migration, /reserve_transactions_no_mutation/);
  assert.match(migration, /pg_advisory_xact_lock/);
  assert.match(migration, /super_admin_access/);
  assert.match(migration, /role = 'super_admin'/);
});

test("Super Admin RPCs are not directly executable by browser roles", () => {
  const migration = read("supabase/migrations/20261230190759_idea_coin_super_admin_server_api_gateway.sql");
  assert.match(migration, /revoke all on function public\.idea_coin_super_admin_distribute_test_ic[\s\S]*from public,anon,authenticated/);
  assert.match(migration, /grant execute on function public\.idea_coin_super_admin_distribute_test_ic[\s\S]*to service_role/);
  assert.match(migration, /revoke all on function public\.idea_coin_super_admin_dashboard[\s\S]*from public,anon,authenticated/);
});

test("legacy unreserved admin credits are disabled", () => {
  const migration = read("supabase/migrations/20261230190942_idea_coin_disable_unreserved_legacy_test_credit.sql");
  assert.match(migration, /LEGACY_TEST_CREDIT_DISABLED/);
});

test("wallet views use invoker permissions", () => {
  const migration = read("supabase/migrations/20261230191022_idea_coin_wallet_views_security_invoker.sql");
  assert.match(migration, /wallet_my_summary set \(security_invoker = true\)/);
  assert.match(migration, /wallet_my_transactions set \(security_invoker = true\)/);
});

test("new Edge Function requires JWT and binds actions to a verified Super Admin session", () => {
  const config = read("supabase/config.toml");
  const edge = read("supabase/functions/idea-coin-super-admin/index.ts");
  assert.match(config, /\[functions\.idea-coin-super-admin\][\s\S]*verify_jwt = true/);
  assert.match(edge, /auth\.getUser\(token\)/);
  assert.match(edge, /sessionIdFromToken/);
  assert.match(edge, /idea_coin_super_admin_distribute_test_ic/);
  assert.match(edge, /Access-Control-Allow-Origin/);
});


test("Super Admin dashboard exposes a read-only reserve operation history", () => {
  const page = read("wallet-admin.html");
  const migration = read("supabase/migrations/20261231030000_idea_coin_super_admin_operation_history.sql");
  assert.match(page, /id="operationList"/);
  assert.match(page, /renderOperations\(data\.operations\|\|\[\]\)/);
  assert.match(page, /Operatsiya ID:/);
  assert.match(migration, /'operations',v_operations/);
  assert.match(migration, /order by rt\.created_at desc[\s\S]*limit 50/);
  assert.match(migration, /super_admin_access/);
  assert.match(migration, /revoke all on function public\.idea_coin_super_admin_dashboard[\s\S]*from public,anon,authenticated/);
});


test("IDEA COIN operation history supports Wallet ID, type and Tashkent date filters", () => {
  const page = read("wallet-admin.html");
  assert.match(page, /id="operationWalletFilter"/);
  assert.match(page, /id="operationTypeFilter"/);
  assert.match(page, /id="operationFrom"/);
  assert.match(page, /id="operationTo"/);
  assert.match(page, /timeZone:"Asia\/Tashkent"/);
  assert.match(page, /lastOperations\.filter/);
  assert.match(page, /id="clearOperationFilters"/);
});


test("IDEA COIN operation history is paginated server-side in stable 20-row pages", () => {
 const page=read("wallet-admin.html"); const edge=read("supabase/functions/idea-coin-super-admin/index.ts"); const migration=read("supabase/migrations/20261231040000_idea_coin_super_admin_operation_history_pagination.sql");
 assert.match(page,/id="previousOperations"/); assert.match(page,/id="nextOperations"/); assert.match(page,/currentOperationOffset\+20/); assert.match(edge,/p_operation_offset:/); assert.match(migration,/operationsHasMore/); assert.match(migration,/limit 21/); assert.match(migration,/page_row<=20/);
});


test("Super Admin distribution rejects malformed wallet, amount, type, reason and idempotency key", () => {
 const edge=read("supabase/functions/idea-coin-super-admin/index.ts");
 assert.match(edge,/\^ICW-\[0-9\]\{8\}\$/);
 assert.match(edge,/Number\.isSafeInteger\(amountIc\)/);
 assert.match(edge,/Number\(amountIc\) < 1/);
 assert.match(edge,/Number\(amountIc\) > 100000/);
 assert.match(edge,/allowedTypes\.includes\(distributionType\)/);
 assert.match(edge,/reason\.length < 5/);
 assert.match(edge,/reason\.length > 180/);
 assert.match(edge,/isUuid\(idempotencyKey\)/);
});

test("Super Admin distribution is idempotent and rejects key reuse with different details", () => {
 const migration=read("supabase/migrations/20261230190737_idea_coin_super_admin_test_reserve_wallet_ids.sql");
 assert.match(migration,/idempotency_key uuid not null unique/);
 assert.match(migration,/pg_advisory_xact_lock\(hashtextextended\(p_idempotency_key::text, 0\)\)/);
 assert.match(migration,/where idempotency_key = p_idempotency_key/);
 assert.match(migration,/IDEMPOTENCY_CONFLICT/);
 assert.match(migration,/'replay',true/);
});

test("Super Admin distribution checks MFA, active test wallet and reserve before atomic ledger writes", () => {
 const migration=read("supabase/migrations/20261230190737_idea_coin_super_admin_test_reserve_wallet_ids.sql");
 assert.match(migration,/ur\.role = 'super_admin'/);
 assert.match(migration,/sa\.session_id = p_session_id/);
 assert.match(migration,/sa\.expires_at > now\(\)/);
 assert.match(migration,/sa\.verified_at > now\(\) - interval '8 hours'/);
 assert.match(migration,/environment = 'test'[\s\S]*account_status = 'active'/);
 assert.match(migration,/if v_reserve\.balance_ic < p_amount_ic/);
 assert.match(migration,/update wallet_private\.reserve_accounts[\s\S]*update wallet_private\.accounts[\s\S]*insert into wallet_private\.reserve_transactions[\s\S]*insert into wallet_private\.transactions/);
});

test("Super Admin reserve audit is append-only and distribution is test-only", () => {
 const migration=read("supabase/migrations/20261230190737_idea_coin_super_admin_test_reserve_wallet_ids.sql");
 assert.match(migration,/environment text not null check \(environment = 'test'\)/);
 assert.match(migration,/before update or delete on wallet_private\.reserve_transactions/);
 assert.match(migration,/raise exception 'Reserve ledger is append-only'/);
 assert.match(migration,/reserve_balance_before_ic = reserve_balance_after_ic \+ amount_ic/);
 assert.match(migration,/user_balance_after_ic = user_balance_before_ic \+ amount_ic/);
});
