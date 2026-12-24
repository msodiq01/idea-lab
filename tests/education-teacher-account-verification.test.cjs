"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261224200000_idea_lab_automatic_account_confirmation.sql"), "utf8");
const overview = fs.readFileSync(path.join(root, "assets/education-teacher-overview-status.js"), "utf8");
const data = fs.readFileSync(path.join(root, "assets/idea-data.js"), "utf8");

test("account confirmation reads only Supabase Auth email or phone confirmation", () => {
  assert.match(migration, /email_confirmed_at is not null or u\.phone_confirmed_at is not null/i);
  assert.match(migration, /security definer/i);
  assert.match(migration, /from auth\.users/i);
  assert.match(migration, /grant execute .* to authenticated/i);
  assert.match(migration, /revoke all .* from public, anon/i);
});

test("account confirmation never writes or upgrades legal identity status", () => {
  assert.doesNotMatch(migration, /update\s+idea_app\.education_profiles/i);
  assert.doesNotMatch(migration, /teacher_verification_status\s*=\s*'verified'/i);
  assert.match(migration, /not government identity verification/i);
});

test("teacher overview displays account and legal identity as separate statuses", () => {
  assert.match(overview, /Akkaunt tasdig‘i/);
  assert.match(overview, /Haqiqiy shaxs tasdig‘i/);
  assert.match(overview, /email yoki telefon tasdig‘i serverdan tasdiqlandi/i);
  assert.match(overview, /haqiqiy shaxsni hujjat orqali tasdiqlash o‘rnini bosmaydi/i);
  assert.match(overview, /idea_lab_get_my_education_teacher_account_verification_status/);
});

test("data adapter validates the account confirmation status", () => {
  assert.match(data, /getEducationTeacherAccountVerificationStatus\(\)/);
  assert.match(data, /\["pending", "verified"\]/);
});

test("account confirmation UI script parses", () => {
  assert.doesNotThrow(() => new vm.Script(overview, { filename: "education-teacher-overview-status.js" }));
});
