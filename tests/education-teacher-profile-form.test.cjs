const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const cabinet = fs.readFileSync(path.join(__dirname, "..", "teacher-cabinet.html"), "utf8");
const dataAdapter = fs.readFileSync(path.join(__dirname, "..", "assets", "idea-data.js"), "utf8");
const profileMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261210125641_idea_lab_education_teacher_profile_rpc.sql"), "utf8");
const publicProjection = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261208230000_idea_app_education_teacher_public_projection.sql"), "utf8");

test("teacher language picker matches the eight-language public profile contract", () => {
  assert.match(cabinet, /0 \/ 8 ta til tanlandi/);
  assert.match(cabinet, /selected\.size\s*>=\s*8/);
  assert.match(cabinet, /selected\.size\s*<\s*8/);
  assert.match(cabinet, /ko‘pi bilan 8 ta til tanlash mumkin/);
  assert.match(cabinet, /languages\.length>8/);
  assert.match(publicProjection, /cardinality\(teaching_languages\) <= 8/);
});

test("teacher profile form saves through the authenticated server RPC before showing the local review preview", () => {
  assert.match(cabinet, /saveEducationTeacherProfile\(/);
  assert.match(dataAdapter, /idea_lab_save_my_education_teacher_profile/);
  assert.match(profileMigration, /auth\.uid\(\)/);
  assert.match(profileMigration, /teaching_method/);
  assert.match(profileMigration, /qualifications/);
  assert.match(cabinet, /Quyida ommaviy profil uchun va maxfiy ma’lumotlarni ko‘rib chiqing/);
  assert.match(cabinet, /preview\\.hidden=false/);
  assert.match(cabinet, /preview\\.scrollIntoView/);
  assert.doesNotMatch(cabinet, /window\.location\.assign\("education-dashboard\.html\?role=teacher"\)/);
  assert.match(cabinet, /id="teacher-public-consent"/);
  assert.match(cabinet, /id="teacher-public-submit"/);
});
