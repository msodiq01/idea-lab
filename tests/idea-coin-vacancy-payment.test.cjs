"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const gateway = read("assets/idea-data.js");
const career = read("assets/idea-careers-server.js");
const html = read("career.html");
const edge = read("supabase/functions/idea-vacancy-paid/index.ts");
const migration = read("supabase/migrations/20261203183000_idea_coin_paid_vacancy.sql");

test("Career vakansiya yuborishi faqat IDEA COIN Edge Function orqali o'tadi", () => {
  assert.match(gateway, /functions\.invoke\("idea-vacancy-paid"/);
  assert.doesNotMatch(gateway, /runPublicCommand\("idea_lab_create_job_post"/);
  assert.match(career, /data\.createJobPost\(input,idempotencyKey\)/);
});

test("Ish beruvchi 10 IC narxini oldindan ko'radi va to'lovni tasdiqlaydi", () => {
  assert.match(html, /10 IC \(10 000 so‘m\)/);
  assert.match(html, /Moderator rad etsa, 10 IC hamyonga qaytariladi/);
  assert.match(career, /window\.confirm\("Vakansiya joylashtirish narxi: 10 IC/);
  assert.match(career, /IDEA COIN balansi yetarli emas/);
});

test("Takroriy so'rovlar bitta idempotency kaliti bilan himoyalangan", () => {
  assert.match(career, /sessionStorage\.getItem\(storageKey\)/);
  assert.match(career, /sessionStorage\.setItem\(storageKey,pendingVacancyPostIdempotencyKey\)/);
  assert.match(migration, /on conflict \(idempotency_key\) do nothing/i);
  assert.match(migration, /IDEMPOTENCY_CONFLICT/);
});

test("To'lov, vakansiya yaratish va ledger yozuvi bitta DB tranzaksiyasida bajariladi", () => {
  assert.match(migration, /for update/i);
  assert.match(migration, /balance_ic=balance_ic-10/i);
  assert.match(migration, /'debit','service_charge',10/i);
  assert.match(migration, /status='charged',service_reference=v_job_id/i);
  assert.match(migration, /idea_app\.job_posts/i);
});

test("Moderator rad etsa 10 IC bir martalik refund sifatida qaytariladi", () => {
  assert.match(migration, /refund_vacancy_order/i);
  assert.match(migration, /'credit','refund'/i);
  assert.match(migration, /on conflict \(service_order_id\) do nothing/i);
  assert.match(migration, /status='refunded'/i);
  assert.match(migration, /perform wallet_private\.refund_vacancy_order\(p_job_post_id\)/i);
});

test("Service role RPC himoyalangan; eski to'lovsiz vakansiya RPC mijozlardan yopilgan", () => {
  assert.match(migration, /grant execute on function public\.idea_coin_create_paid_vacancy[\s\S]*?to service_role/i);
  assert.match(migration, /from public, anon, authenticated/i);
  assert.match(migration, /revoke execute on function public\.idea_lab_create_job_post/i);
  assert.match(edge, /auth\.getUser\(token\)/);
  assert.match(edge, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(edge, /idea_coin_create_paid_vacancy/);
});

test("Sinov IC kreditini faqat admin bera oladi", () => {
  const grantEdge = read("supabase/functions/idea-coin-test-credit/index.ts");
  const grantMigration = read("supabase/migrations/20261203190000_idea_coin_test_credit_admin_only.sql");
  assert.match(grantEdge, /auth\.getUser\(token\)/);
  assert.match(grantEdge, /idea_coin_grant_test_credit/);
  assert.match(grantEdge, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(grantMigration, /ur\.role='admin'/);
  assert.match(grantMigration, /p_amount_ic not between 1 and 100/);
  assert.match(grantMigration, /'credit','test_topup'/);
  assert.match(grantMigration, /pg_advisory_xact_lock/);
  assert.match(grantMigration, /from public,anon,authenticated/i);
  assert.match(grantMigration, /to service_role/i);
  assert.match(grantMigration, /real_money/);
});

test("Vakansiya manzili mahalla, ko‘cha va bino qismlaridan yig‘iladi; koordinata alohida qoladi", () => {
  assert.match(html, /id="jobMahalla"/);
  assert.match(html, /id="jobStreet" required/);
  assert.match(html, /id="jobBuilding"/);
  assert.match(html, /id="jobLocation"/);
  assert.match(career, /function syncWorkplaceAddress\(\)/);
  assert.match(career, /parts\.join\(", "\)\.slice\(0,120\)/);
  assert.match(career, /syncWorkplaceAddress\(\);/);
  assert.match(career, /latitude:clean\(\$\("jobLatitude"\)/);
});
