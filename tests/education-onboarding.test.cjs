"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const sql = fs.readFileSync(path.join(root, "supabase/migrations/20261208120000_idea_app_education_profiles.sql"), "utf8");

test("education discovery is visible before authentication or role selection", () => {
  assert.match(page, /id="educationGate" aria-live="polite" hidden/);
  assert.ok(page.includes(".edu-gate[hidden]{display:none!important}"));
  assert.ok(!page.includes("body:not(.education-ready) main,body:not(.education-ready) footer"));
  assert.ok(page.includes("function enterPublicWorkspace()"));
  assert.match(page, /educationRole="guest"/);
  assert.match(page, /idea:education-workspace-ready/);
});

test("authentication and role-specific profile creation happen only after user intent", () => {
  assert.ok(page.includes("function requestRole(role)"));
  assert.ok(page.includes("education.html?intent="));
  assert.ok(page.includes("encodeURIComponent(\"education.html?intent=\"+role)"));
  assert.match(page, /id="startStudent"/);
  assert.match(page, /id="startTeacher"/);
  assert.match(page, /id="openEducationCabinet"/);
  assert.ok(page.includes("function openCabinet()"));
});

test("education onboarding separates student and teacher profiles and supports adding the second role", () => {
  assert.match(page, /data-role="student"/);
  assert.match(page, /data-role="teacher"/);
  assert.match(page, /addSecondRole/);
  assert.match(page, /from\("education_profiles"\)\.insert\(payload\)/);
  assert.match(page, /from\("education_profiles"\)\.update\(updates\)/);
  assert.match(page, /education_profiles/);
});

test("profile uploads use the private owner-scoped IDEA LAB bucket", () => {
  assert.match(page, /storage\.from\("idea-user-assets"\)/);
  assert.match(page, /user\.id\+"\/"\+folder/);
  assert.match(page, /5\*1024\*1024/);
  assert.match(page, /application\/pdf/);
});

test("education profile table enforces own-row RLS and non-editable teacher verification", () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /user_id = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /teacher_verification_status text not null default 'unverified'/i);
  assert.doesNotMatch(sql, /grant update \([\s\S]*?teacher_verification_status/i);
  assert.match(sql, /primary key \(user_id, role\)/i);
  assert.match(sql, /role in \('student','teacher'\)/i);
});

test("migration does not grant anonymous access or public profile reads", () => {
  assert.match(sql, /revoke all on table idea_app\.education_profiles from public, anon, authenticated/i);
  assert.doesNotMatch(sql, /to anon/i);
  assert.match(sql, /for select to authenticated[\s\S]*?user_id = \(select auth\.uid\(\)\)/i);
});

test("saved education profiles can be edited without replacing an existing avatar or teacher resume", () => {
  assert.match(page, /id="editEducationProfile"/);
  assert.match(page, /function editSavedProfile\(role\)/);
  assert.match(page, /editingProfile=true/);
  assert.match(page, /if\(!selectedPhoto&&!editingProfile\)/);
  assert.match(page, /existingProfile&&existingProfile\.avatar_storage_path/);
  assert.match(page, /existingProfile&&existingProfile\.resume_storage_path/);
  assert.ok(page.includes('$("editEducationProfile").addEventListener'));
});

test("public discovery does not display fake teacher or course records or inert demo actions", () => {
  assert.doesNotMatch(page, /data-demo=/);
  assert.doesNotMatch(page, /Namuna profil/);
  assert.doesNotMatch(page, /id="createDialog"|id="demoSubmit"/);
  assert.doesNotMatch(page, /id="teacherSearch"|id="teacherMode"|id="searchTeachers"/);
  assert.match(page, /id="teacherList">Hozircha ommaviy katalogda tasdiqlangan o‘qituvchi profillari mavjud emas/);
  assert.match(page, /id="courseList">Hozircha nashr qilingan kurslar mavjud emas/);
  assert.ok(page.includes('body:not(.education-ready) main [data-education-page]:not([data-education-page="home"]){display:none!important}'));
});

test("guest users cannot open private learner cabinet or messages routes", () => {
  assert.match(page, /id="kabinet" data-student-section/);
  assert.match(page, /id="xabarlar" data-authenticated-section/);
  assert.ok(page.includes("const role = document.body.dataset.educationRole || \"guest\""));
  assert.match(page, /data-authenticated-section/);
});
