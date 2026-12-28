"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261227210000_idea_lab_education_session_lesson_link.sql"), "utf8");
const sessionsMigration = fs.readFileSync(path.join(root, "supabase/migrations/20261208190000_idea_app_education_live_sessions.sql"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-sessions.js"), "utf8");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");

test("a live session can optionally reference only the same teacher's lesson", () => {
  assert.match(migration, /add column if not exists lesson_id uuid/);
  assert.match(migration, /foreign key \(lesson_id, teacher_id\)/);
  assert.match(migration, /references idea_app\.education_teacher_lessons \(id, teacher_user_id\)/);
  assert.match(migration, /on delete restrict/);
  assert.match(migration, /education_sessions_lesson_id_idx/);
});

test("linked lessons must be published and match the live session format, duration and capacity", () => {
  assert.match(migration, /v_lesson\.status <> 'published' or v_lesson\.published_at is null/);
  assert.match(migration, /new\.duration_minutes <> v_lesson\.duration_minutes/);
  assert.match(migration, /new\.session_type <> 'individual' or new\.max_students <> 1/);
  assert.match(migration, /new\.session_type <> 'group'/);
  assert.match(migration, /new\.max_students > v_lesson\.capacity/);
  assert.match(migration, /Open lessons cannot be linked/);
});

test("lesson reference is granted only to authenticated users and remains subject to session RLS", () => {
  assert.match(migration, /grant select \(lesson_id\)[\s\S]*to authenticated/);
  assert.match(migration, /grant insert \(lesson_id\)[\s\S]*to authenticated/);
  assert.match(migration, /grant update \(lesson_id\)[\s\S]*to authenticated/);
  assert.doesNotMatch(migration, /grant (?:select|insert|update) \(lesson_id\)[\s\S]*to anon/);
});

test("teacher selects one of their own published individual/group lessons and gets matching defaults", () => {
  assert.match(script, /from\("education_teacher_lessons"\)/);
  assert.match(script, /\.eq\("teacher_user_id", user\.id\)/);
  assert.match(script, /\.select\("id,teacher_id,teacher_display_name,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status,lesson_id"\)/);
  assert.match(script, /\.eq\("status", "published"\)/);
  assert.match(script, /\.in\("lesson_format", \["individual", "group"\]\)/);
  assert.match(script, /function applyTeacherLessonSelection\(\)/);
  assert.match(script, /type\.disabled = true/);
  assert.match(script, /duration\.disabled = true/);
  assert.match(script, /capacity\.disabled = true/);
  assert.match(script, /lesson_id: \$\("sessionLesson"\)\?\.value \|\| null/);
});

test("the Education scheduling form exposes optional lesson linking", () => {
  assert.match(page, /id="sessionLesson"/);
  assert.match(page, /Mavjud dars\/kurs bilan bog‘lash/);
  assert.match(page, /Tanlangan darsning turi, davomiyligi va sig‘imi avtomatik olinadi/);
});

test("the linked lesson integration keeps the browser script syntactically valid", () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: "education-sessions.js" }));
});


test("enrollment prevents duplicates, self-enrollment and overbooking at the database boundary", () => {
  assert.match(sessionsMigration, /unique \(session_id, student_id\)/);
  assert.match(sessionsMigration, /for update;/);
  assert.match(sessionsMigration, /v_occupied >= v_capacity/);
  assert.match(sessionsMigration, /v_teacher_id = new\.student_id/);
  assert.match(sessionsMigration, /A learner profile is required to enroll/);
  assert.match(sessionsMigration, /Only the session teacher may review a pending enrollment/);
  assert.match(sessionsMigration, /status in \('pending', 'confirmed'\)/);
});

test("only the enrolled student and session teacher can read enrollment records", () => {
  assert.match(sessionsMigration, /student_id = \(select auth\.uid\(\)\)[\s\S]*or exists/);
  assert.match(sessionsMigration, /s\.teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(sessionsMigration, /grant select \([\s\S]*student_id[\s\S]*\) on idea_app\.education_session_enrollments to authenticated/);
});
