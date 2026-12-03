"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../supabase/functions/idea-coin-topup-intent/index.ts"), "utf8");

test("top-up intent endpoint requires JWT-authenticated user", () => {
  assert.match(source, /Authorization/);
  assert.match(source, /auth\.getUser\(token\)/);
  assert.match(source, /AUTH_REQUIRED/);
});

test("top-up intent validates UZS amount and exchange rate", () => {
  assert.match(source, /Number\(amountUzs\) < 1000/);
  assert.match(source, /Number\(amountUzs\) > 1000000000/);
  assert.match(source, /Number\(amountUzs\) % 1000 !== 0/);
  assert.match(source, /const amountIc = Number\(amountUzs\) \/ 1000/);
});

test("top-up intent remains test-only and never credits wallet balance", () => {
  assert.match(source, /environment: "test"/);
  assert.match(source, /real_money: false/);
  assert.match(source, /status: "created"/);
  assert.doesNotMatch(source, /wallet_private\.accounts/);
  assert.doesNotMatch(source, /wallet_private\.transactions/);
  assert.doesNotMatch(source, /idea_coin_grant_test_credit/);
});

test("top-up intent is idempotent and rejects conflicting replays", () => {
  assert.match(source, /idempotency_key/);
  assert.match(source, /23505/);
  assert.match(source, /IDEMPOTENCY_CONFLICT/);
});
