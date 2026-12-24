"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261224210000_idea_lab_student_account_confirmation.sql"), "utf8");
const integration = fs.readFileSync(path.join(root, "tests/education-student-account-verification.integration.sql"), "utf8");
const html = fs.readFileSync(path.join(root, "student-cabinet.html"), "utf8");
const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]).filter(Boolean);

test("student account status delegates to the shared Auth confirmation RPC", () => {
  assert.match(migration, /idea_lab_get_my_education_teacher_account_verification_status/);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /revoke all .* from public, anon/i);
  assert.match(migration, /grant execute .* to authenticated/i);
});

test("student account confirmation never upgrades legal identity verification", () => {
  assert.doesNotMatch(migration, /teacher_verification_status\s*=/i);
  assert.match(migration, /not government identity verification/i);
});

test("student cabinet displays verified and pending account states", () => {
  assert.match(html, /id="account-verification-state"/);
  assert.match(html, /idea_lab_get_my_education_student_account_verification_status/);
  assert.match(html, /Akkaunt tasdiqlandi/);
  assert.match(html, /Akkaunt tasdig‘i kutilmoqda/);
  assert.match(html, /Bu tasdiqlangan yoki tasdiqlanmagan degani emas/);
});

test("student cabinet inline scripts parse", () => {
  assert.ok(inlineScripts.length > 0);
  for (const script of inlineScripts) {
    assert.doesNotThrow(() => new vm.Script(script, { filename: "student-cabinet-inline.js" }));
  }
});

test("student account integration test checks authenticated-only execution", () => {
  assert.match(integration, /has_function_privilege\('anon'/i);
  assert.match(integration, /has_function_privilege\('authenticated'/i);
  assert.match(integration, /email must return verified/i);
});

test("student cabinet can refresh account status and open the notifications centre", () => {
  const notifications = fs.readFileSync(path.join(root, "notifications.html"), "utf8");
  assert.match(html, /href="notifications\.html#educationMessageNotifications"/);
  assert.match(html, /id="refresh-account-verification"/);
  assert.match(html, /addEventListener\("focus",refreshAccountVerificationStatus\)/);
  assert.match(html, /addEventListener\("visibilitychange"/);
  assert.match(html, /await refreshAccountVerificationStatus\(\)/);
  assert.match(html, /O‘quvchi profilingiz hali yaratilmagan/);
  assert.match(notifications, /id="educationMessageNotifications"/);
  assert.match(notifications, /listMyEducationMessageNotifications\(\)/);
});
