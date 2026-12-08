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
  assert.match(script, /update\(\{ status: nextStatus \}\)/);
});

test("education page exposes teacher scheduling and learner discovery panels", () => {
  assert.match(page, /id="educationSessionForm"/);
  assert.match(page, /id="teacherSessionsList"/);
  assert.match(page, /id="teacherStudentsList"/);
  assert.match(page, /id="openSessionsList"/);
  assert.match(page, /id="studentEnrollmentsList"/);
  assert.match(page, /assets\/education-sessions\.js/);
});

test("open lessons page exposes search, type filter, date sorting and result count", () => {
  for (const id of ["openSessionSearch", "openSessionType", "openSessionSort", "openSessionCount"]) {
    assert.ok(page.includes('id="' + id + '"'), "missing open lesson control: " + id);
  }
  assert.match(page, /Eng yaqin sana/);
  assert.match(page, /Eng keyingi sana/);
  assert.match(script, /function applyOpenSessionFilters\(\)/);
  assert.match(script, /row\.session_type === type/);
  assert.match(script, /searchable\.includes\(query\)/);
  assert.match(script, /sort === "latest" \? -difference : difference/);
  assert.match(script, /availableSessions = available/);
});

test("open lesson filtering renders safe text-only cards and a useful no-results state", () => {
  assert.match(script, /rows\.map\(\(row\) => renderSessionCard\(row, "student"\)\)/);
  assert.match(script, /Bu qidiruv va filtr bo‘yicha mashg‘ulot topilmadi/);
  assert.match(script, /addEventListener\(id === "openSessionSearch" \? "input" : "change", applyOpenSessionFilters\)/);
});

test("my lessons page filters enrollment history and displays status counts", () => {
  for (const id of ["studentLessonSearch", "studentLessonStatus", "studentLessonCount", "studentLessonsMessage"]) {
    assert.ok(page.includes('id="' + id + '"'), "missing learner lesson control: " + id);
  }
  assert.match(script, /function applyStudentLessonFilters\(\)/);
  assert.match(script, /row\.status === status/);
  assert.match(script, /studentEnrollmentRows = mine/);
  assert.match(script, /studentSessionsById = byId/);
});

test("learners can cancel only their pending enrollment requests through the RLS-protected delete", () => {
  assert.match(script, /if \(row\.status === "pending"\)/);
  assert.match(script, /from\("education_session_enrollments"\)[\s\S]*?\.delete\(\)\.eq\("id", row\.id\)/);
  assert.match(script, /Yozilish so‘rovi bekor qilindi/);
  assert.match(migration, /Only the session teacher may review a pending enrollment/);
});

test("learner schedule provides month, week, day, today and previous/next navigation", () => {
  for (const id of ["schedulePrev", "scheduleNext", "scheduleToday", "schedulePeriodLabel", "scheduleSummary"]) {
    assert.ok(page.includes('id="' + id + '"'), "missing schedule control: " + id);
  }
  for (const view of ["month", "week", "day"]) {
    assert.ok(page.includes('data-schedule-view="' + view + '"'), "missing calendar view: " + view);
  }
  assert.match(script, /function renderScheduleCalendar\(\)/);
  assert.match(script, /function moveSchedulePeriod\(direction\)/);
  assert.match(script, /scheduleView === "month"/);
  assert.match(script, /scheduleView === "week"/);
  assert.match(script, /scheduleView === "day"/);
  assert.match(script, /scheduleToday/);
});

test("calendar displays only confirmed enrolled lessons and opens the matching live classroom", () => {
  assert.match(script, /mine\.filter\(\(row\) => row\.status === "confirmed"\)/);
  assert.match(script, /studentConfirmedSessions = confirmed/);
  assert.match(script, /row\.session_type === "group" \? "Guruh" : "Individual"/);
  assert.match(script, /IDEA_EDU_CLASSROOM\.open\(row\.id, "student"\)/);
  assert.match(script, /Dars kartasini tanlab jonli sinfxonani oching/);
  assert.match(page, /schedule-calendar/);
});

test("teacher students page searches and filters enrollment records grouped by lesson", () => {
  for (const id of ["teacherStudentSearch", "teacherStudentStatus", "teacherStudentCount"]) {
    assert.ok(page.includes('id="' + id + '"'), "missing teacher roster control: " + id);
  }
  assert.match(script, /function applyTeacherStudentFilters\(\)/);
  assert.match(script, /teacherStudentRows\.filter/);
  assert.match(script, /teacherSessionsById\.get\(row\.session_id\)/);
  assert.match(script, /teacher-student-group-list/);
  assert.match(script, /Guruh mashg‘uloti/);
  assert.match(page, /Javob kutilmoqda/);
  assert.match(script, /addEventListener\(id === "teacherStudentSearch" \? "input" : "change", applyTeacherStudentFilters\)/);
});

test("teacher roster only shows accept and reject actions for pending enrollment rows", () => {
  assert.match(script, /if \(row\.status === "pending"\)/);
  assert.match(script, /update\(\{ status: nextStatus \}\)\.eq\("id", row\.id\)/);
  assert.match(script, /nextStatus === "confirmed" \? "O‘quvchi qabul qilindi\." : "So‘rov rad etildi\."/);
});

test("guest discovery does not initialize private learner or teacher session workspace", () => {
  assert.match(script, /const role = document\.body\.dataset\.educationRole;[\s\S]*?if \(role === "teacher" \|\| role === "student"\) init\(role\)/);
});
