"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-teacher-public-profile.js"), "utf8");
const dataScript = fs.readFileSync(path.join(root, "assets/idea-data.js"), "utf8");
const trialScript = fs.readFileSync(path.join(root, "assets/education-teacher-free-trials.js"), "utf8");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261210230000_idea_lab_education_teacher_profile_moderation.sql"), "utf8");
const autoMigration = fs.readFileSync(path.join(root, "supabase/migrations/20261224180500_idea_lab_systemwide_auto_approval.sql"), "utf8");

test("teacher cabinet exposes explicit public-profile consent and withdrawal controls", () => {
  assert.match(html, /id="teacher-public-consent"/);
  assert.match(html, /id="teacher-public-submit"/);
  assert.match(html, /id="teacher-public-withdraw"/);
  assert.match(html, /assets\/education-teacher-public-profile\.js/);
  assert.doesNotMatch(html, /Tekshiruv holati serverdan olinmagan/);
  assert.match(html, /Dars sozlamalari.*haftalik jadvalni alohida saqlang/);
});
test("teacher public-profile controls use guarded server RPCs", () => {
  assert.match(script, /idea_lab_get_my_education_teacher_public_profile/);
  assert.match(script, /idea_lab_submit_my_education_teacher_public_profile/);
  assert.match(script, /idea_lab_withdraw_my_education_teacher_public_profile/);
  assert.match(script, /if \(result\.data !== true\)/);
  assert.match(script, /Ommaviy profil holati o‘zgarmadi/);
  assert.match(script, /p_public_consent:\s*true/);
  assert.match(script, /SETTINGS_REQUIRED/);
  assert.match(script, /SUBJECTS_INVALID/);
  assert.match(script, /Profil yuborildi, ammo joriy holatni qayta yuklab bo‘lmadi/);
  assert.match(script, /currentState = result.data && result.data.publication_state \|\| "submitted"/);
  assert.match(script, /consent\.checked/);
  assert.match(script, /window\.confirm/);
  assert.match(script, /function showRetry\(message\)/);
  assert.match(script, /const note = currentProfile && currentProfile.moderation_note/);
  assert.match(script, /checkReadiness\(\)/);
  assert.match(script, /getEducationTeacherProfile\(\)/);
  assert.match(script, /getEducationTeacherSettings\(\)/);
  assert.match(script, /getEducationTeacherVerificationStatus\(\)/);
  assert.match(script, /Shaxs tasdiqlanmagan/);
  assert.match(script, /Shaxsni tasdiqlash tekshiruvi kutilmoqda/);
  assert.match(script, /Shaxs tasdiqlangan/);
  assert.match(script, /Shaxsni tasdiqlash rad etilgan/);
  assert.match(script, /kamida bitta fan tanlab/);
  assert.match(script, /kamida bitta dars formatini tanlab/);
  assert.match(script, /!readiness\.ok/);
});
test("teacher identity status is read through an owner-only data adapter", () => {
  assert.match(dataScript, /idea_lab_get_my_education_teacher_verification_status/);
  assert.match(dataScript, /getEducationTeacherVerificationStatus\(\)/);
  assert.match(dataScript, /\["unverified", "pending", "verified", "rejected"\]/);
});
test("live trial errors explain all required publication and identity gates", () => {
  assert.match(trialScript, /Shaxsingiz hali tasdiqlanmagan/);
  assert.match(trialScript, /Ommaviy profilingiz hali nashr qilinmagan/);
  assert.match(trialScript, /kamida bitta e’lon qilingan dars/);
});
test("teacher status and moderator feedback are rendered as text, not HTML", () => {
  assert.match(script, /status\.textContent/);
  assert.doesNotMatch(script, /innerHTML/);
});
test("public-profile submit cannot be repeated while pending or published", () => {
  assert.match(script, /\["private",\s*"needs_changes",\s*"withdrawn"\]/);
  assert.match(script, /busy\s*\|\|\s*!consent\.checked/);
});
test("profile publication is automatic after consent, trusted identity verification and a published lesson", () => {
  assert.match(migration, /p_public_consent is distinct from true/i);
  assert.match(autoMigration, /teacher_verification_status='verified'/i);
  assert.match(autoMigration, /status='published' and l\.published_at is not null/i);
  assert.match(autoMigration, /publication_state='published'/i);
  assert.doesNotMatch(autoMigration, /Moderator access required/i);
});
test("public-profile script parses", () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: "education-teacher-public-profile.js" }));
});
