"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(path.join(__dirname, "..", "supabase/migrations/20261208190000_idea_app_education_live_sessions.sql"), "utf8");
const script = fs.readFileSync(path.join(__dirname, "..", "assets/education-sessions.js"), "utf8");
const page = fs.readFileSync(path.join(__dirname, "..", "education.html"), "utf8");

test("education sessions support individual and group formats with bounded capacity", () => {
  assert.match(migration, /session_type in \('individual', 'group'\)/);
  assert.match(migration, /education_sessions_individual_capacity/);
  assert.match(migration, /max_students between 1 and 30/);
  assert.match(migration, /duration_minutes between 20 and 240/);
});

test("only a teacher profile can create sessions and verification is required to submit", () => {
  assert.match(migration, /education_profiles p[\s\S]*p\.role = 'teacher'/);
  assert.match(migration, /v_verification is distinct from 'verified'/);
  assert.match(migration, /new\.status := 'draft'/);
  assert.match(migration, /new\.status <> 'pending_review'/);
});

test("Only trusted app-metadata moderators can publish or reject sessions", () => {
  assert.match(migration, /education_sessions_moderator_queue/);
  assert.match(migration, /education_sessions_moderator_review/);
  assert.match(migration, /auth\.jwt\(\)\s*->\s*'app_metadata'[\s\S]*education_moderator/);
  assert.match(migration, /old\.status = 'pending_review'[\s\S]*new\.status not in \('published', 'rejected'\)/);
  assert.match(migration, /Moderators may change moderation status only/);
  assert.match(migration, /new\.title is distinct from old\.title[\s\S]*new\.max_students is distinct from old\.max_students/);
  assert.doesNotMatch(migration, /user_metadata[\s\S]{0,100}education_moderator/i);
  assert.match(script, /user\.app_metadata\?\.education_moderator === true/);
  assert.match(script, /if \(user\.app_metadata\?\.education_moderator === true\) return null/);
  assert.match(script, /if \(!profile\) return/);
  assert.match(script, /educationModeratorQueue/);
  assert.match(script, /update\(\{ status \}\)/);
});

test("public users can read published sessions but not private enrollments", () => {
  assert.match(migration, /education_sessions_public_published[\s\S]*status = 'published'/);
  assert.match(migration, /education_session_enrollments_participant_select/);
  assert.match(migration, /is_education_session_enrolled/);
  const helperStart = migration.indexOf("create or replace function idea_app.is_education_session_enrolled");
  const helperEnd = migration.indexOf("revoke all on function idea_app.is_education_session_enrolled", helperStart);
  const helper = migration.slice(helperStart, helperEnd);
  assert.ok(helper.includes("as $$"));
  assert.ok(helper.includes("\n$$;"));
  assert.match(migration, /education_sessions_enrolled_student_select/);
  assert.match(migration, /student_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /s\.teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /grant select \([\s\S]*\) on idea_app\.education_sessions to anon, authenticated/);
  assert.doesNotMatch(migration, /grant select[\s\S]*education_session_enrollments to anon/);
});

test("enrollment is self-service, seat-limited, and teacher-reviewed", () => {
  assert.match(migration, /new\.student_id <> \(select auth\.uid\(\)\)/);
  assert.match(migration, /for update/);
  assert.match(migration, /v_occupied >= v_capacity/);
  assert.match(migration, /education_session_enrollments_teacher_review/);
  assert.match(migration, /new\.status not in \('confirmed', 'rejected'\)/);
  assert.match(migration, /new\.starts_at <= now\(\)/);
  assert.match(migration, /v_starts_at <= now\(\)/);
  assert.match(migration, /Enrollment is closed because this lesson has started/);
});

test("Tashkent wall-clock input is stored with the declared Asia/Tashkent timezone", () => {
  assert.ok(script.includes('new Date(startValue + ":00+05:00")'));
  assert.ok(script.includes('timezone: "Asia/Tashkent"'));
});

test("frontend uses real Supabase records for teacher scheduling and student enrollment", () => {
  for (const table of ["education_sessions", "education_session_enrollments"]) {
    assert.match(script, new RegExp('from\\("' + table + '"\\)'));
  }
  assert.match(script, /insert\(payload\)/);
  assert.match(script, /status: "pending_review"/);
  assert.match(script, /insert\(\{ session_id: row\.id \}\)/);
  assert.match(script, /update\(\{ status \}\)/);
});

test("moderator UI is built only for trusted moderator claims", () => {
  assert.match(script, /loadModeratorQueue/);
  assert.match(script, /Darslar tekshiruvi/);
  assert.match(script, /Tasdiqlash/);
  assert.match(script, /Rad etish/);
});

test("education page exposes teacher scheduling and learner discovery panels", () => {
  assert.match(page, /id="educationSessionForm"/);
  assert.match(page, /id="teacherSessionsList"/);
  assert.match(page, /id="teacherStudentsList"/);
  assert.match(page, /id="openSessionsList"/);
  assert.match(page, /id="studentEnrollmentsList"/);
  assert.match(page, /assets\/education-sessions\.js/);
  assert.match(page, /user\.app_metadata\.education_moderator===true/);
  assert.match(page, /Ta’lim moderatori paneli/);
});
