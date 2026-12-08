"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const sql = fs.readFileSync(path.join(root, "supabase/migrations/20261208120000_idea_app_education_profiles.sql"), "utf8");

test("education entry requires IDEA LAB authentication before revealing the workspace", () => {
  assert.match(page, /auth\.html\?next=education\.html/);
  assert.match(page, /body:not\(\.education-ready\) main,body:not\(\.education-ready\) footer\{display:none/i);
  assert.match(page, /auth\.getSession\(\)/);
  assert.match(page, /if\(!user\)\{show\("gateLogin"\)/);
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
