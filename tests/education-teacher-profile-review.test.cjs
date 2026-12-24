"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
const spec = fs.readFileSync(path.join(root, "docs/education-teacher-profile-review.md"), "utf8");

test("teacher profile review is reachable from the cabinet navigation", () => {
  assert.match(html, /id="profileReviewNav"/);
  assert.match(html, /href="#profile-review-panel"/);
  assert.match(html, /id="profile-review-panel"/);
});
test("teacher profile fields follow the private profile schema limits", () => {
  assert.match(html, /name="display_name"[^>]*minlength="2" maxlength="100"[^>]*required/);
  assert.match(html, /name="experience_years"[^>]*min="0" max="60" step="1"[^>]*required/);
  assert.match(html, /name="teaching_method"[^>]*maxlength="300"/);
  assert.doesNotMatch(html.match(/<input[^>]*name="teaching_method"[^>]*>/)?.[0]||"", /required/);
  assert.match(html, /name="bio"[^>]*maxlength="600"/);
  assert.match(html, /name="qualifications"[^>]*maxlength="1500"/);
  assert.doesNotMatch(html.match(/<textarea[^>]*name="qualifications"[^>]*>/)?.[0]||"", /required/);
});
test("review separates public-candidate information from private qualifications", () => {
  assert.match(html, /id="teacher-public-preview"/);
  assert.match(html, /id="teacher-private-preview"/);
  assert.match(html, /Malaka va ta’lim ma’lumoti/);
  assert.match(html, /Malaka matni, hujjatlar va shaxsiy ma’lumotlar avtomatik ravishda ommaga chiqarilmaydi/);
});
test("verification submission remains disabled and publication consent is separate", () => {
  assert.match(html, /id="teacher-public-consent"/);
  assert.match(html, /id="teacher-public-submit"/);
  assert.match(html, /id="teacher-public-withdraw"/);
  assert.doesNotMatch(html, /Tekshiruv holati serverdan olinmagan/);
  assert.match(html, /id="teacher-public-status"/);
  assert.match(html, /Dars sozlamalari.*haftalik jadvalni alohida saqlang/);
  assert.match(html, /alohida rozilik/);
  assert.match(html, /languages.length>8/);
  assert.match(html, /publicFormats.length===2\?"both"/);
  assert.match(html, /Ommaviy dars formati/);
});
test("saving the teacher profile keeps the final review preview visible on the same page", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.match(reviewScript, /preview\.hidden=false/);
  assert.match(reviewScript, /preview\.scrollIntoView/);
  assert.doesNotMatch(reviewScript, /education-dashboard\.html\?role=teacher/);
  assert.match(reviewScript, /Quyida ommaviy profil uchun va maxfiy ma’lumotlarni ko‘rib chiqing/);
});

test("teacher profile is loaded and saved through the authenticated data gateway", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.ok(reviewScript.includes("IDEALAB_DATA.getEducationTeacherProfile"));
  assert.ok(reviewScript.includes("IDEALAB_DATA.saveEducationTeacherProfile"));
  assert.ok(reviewScript.includes("await window.IDEALAB_DATA.saveEducationTeacherProfile"));
  assert.match(reviewScript, /IDEALAB_TEACHER_SELECT_SUBJECTS/);
  assert.match(reviewScript, /IDEALAB_TEACHER_SELECT_LANGUAGES/);
  assert.ok(reviewScript.includes("saveButton.disabled=true"));
  assert.match(html, /Profil ma’lumotlari serverdan tekshirilmoqda/);
});

test("saving a teacher profile keeps the review preview visible instead of redirecting away", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.match(reviewScript, /preview\\.hidden=false/);
  assert.match(reviewScript, /preview\\.scrollIntoView/);
  assert.match(reviewScript, /Quyida ommaviy profil uchun va maxfiy ma’lumotlarni ko‘rib chiqing/);
  assert.doesNotMatch(reviewScript, /education-dashboard\\.html\\?role=teacher/);
});

test("profile review uses safe text nodes rather than HTML injection", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.match(reviewScript, /document\.createElement\("dt"\)/);
  assert.match(reviewScript, /document\.createElement\("dd"\)/);
  assert.match(reviewScript, /\.textContent=/);
  assert.doesNotMatch(reviewScript, /innerHTML/);
});
test("all inline scripts in the teacher cabinet parse successfully", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim()).filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => assert.doesNotThrow(
    () => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index })
  ));
});

test("future verification contract requires trusted identity and server-controlled state", () => {
  assert.match(spec, /resolve the caller with the Auth server's user lookup/i);
  assert.match(spec, /Never trust a user_id supplied in the request body/i);
  assert.match(spec, /trusted server operation alone may move the teacher profile from unverified to pending/i);
  assert.match(spec, /client-supplied verification status/i);
  assert.match(spec, /moderator review separate from teacher submission/i);
  assert.match(spec, /Verification, moderator approval, and teacher consent remain three separate conditions/i);
});
test("structured lesson settings are not written into incompatible legacy text columns", () => {
  assert.match(spec, /Do not persist the current page-memory lesson-format selections or weekly time slots into the existing teaching_method\/availability text columns/i);
  assert.match(spec, /dedicated staging Supabase project exists/i);
  assert.match(spec, /PR #258/i);
});

test("teacher subject and language selectors expose stable IDs for profile persistence", () => {
  assert.ok(html.includes("dataset.subjectSlug=slug"));
  assert.ok(html.includes("dataset.languageCode=code"));
  assert.match(html, /idea:teacher-catalog-ready/);
});

test("teacher lesson settings use a separate authenticated RPC gateway", () => {
  const gateway = fs.readFileSync(path.join(root, "assets/idea-data.js"), "utf8");
  assert.match(gateway, /getEducationTeacherSettings\(\)/);
  assert.match(gateway, /saveEducationTeacherSettings\(input = \{\}\)/);
  assert.match(gateway, /idea_lab_get_my_education_teacher_settings/);
  assert.match(gateway, /idea_lab_save_my_education_teacher_settings/);
  assert.match(gateway, /Asia\/Tashkent/);
  assert.match(gateway, /weeklyAvailability/);
});
test("teacher lesson settings are persisted separately with owner-only RLS and invoker RPCs", () => {
  const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261210150000_idea_lab_education_teacher_settings_rpc.sql"), "utf8");
  assert.match(migration, /create table if not exists idea_app\.education_teacher_settings/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /user_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /security invoker/gi);
  assert.doesNotMatch(migration, /security definer/i);
  assert.match(migration, /weekly time slots must not overlap/i);
  assert.match(migration, /on delete cascade/i);
});
test("teacher cabinet exposes save/load for lesson formats and weekly availability", () => {
  assert.match(html, /id="save-teacher-settings"/);
  assert.match(html, /IDEALAB_TEACHER_GET_FORMATS/);
  assert.match(html, /IDEALAB_TEACHER_SET_FORMATS/);
  assert.match(html, /IDEALAB_TEACHER_GET_AVAILABILITY/);
  assert.match(html, /IDEALAB_TEACHER_SET_AVAILABILITY/);
  assert.match(html, /getEducationTeacherSettings/);
  assert.match(html, /saveEducationTeacherSettings/);
  assert.match(html, /Dars formatlari va haftalik jadval serverga saqlandi/);
});
test("teacher cabinet no longer claims the core profile is disconnected from the database", () => {
  assert.doesNotMatch(html, /Bu sahifa hozircha ma’lumotlar bazasiga ulanmagan/);
  assert.match(html, /Profil, dars sozlamalari va darslar serverda saqlanadi/);
});
