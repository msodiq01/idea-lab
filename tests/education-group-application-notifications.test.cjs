"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const migration = read("supabase/migrations/20270101145502_education_group_application_read_receipts.sql");
const page = read("notifications.html");
const studio = read("education-course-studio.html");
const studentGroups = read("education-my-groups.html");
const teacherCabinet = read("teacher-cabinet.html");
const studentCabinet = read("student-cabinet.html");
const badge = read("assets/education-message-notifications.js");

test("group application notifications use owner-scoped RPCs instead of browser table reads", () => {
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /g\.teacher_user_id = v_user and a\.status = 'pending'/);
  assert.match(migration, /a\.learner_user_id = v_user and a\.status in \('accepted_trial','rejected','withdrawn'\)/);
  assert.match(migration, /revoke all on function public\.idea_lab_list_my_education_course_group_application_notifications\(\)\s+from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.idea_lab_list_my_education_course_group_application_notifications\(\)\s+to authenticated/i);
  assert.match(page, /idea_lab_list_my_education_course_group_application_notifications/);
  assert.doesNotMatch(page, /from\(["']education_course_group_applications["']\)/);
});

test("students can mark only their own final application decisions as read", () => {
  assert.match(migration, /learner_user_id = v_user/);
  assert.match(migration, /status in \('accepted_trial','rejected','withdrawn'\)/);
  assert.match(migration, /idea_lab_mark_my_education_course_group_application_read/);
  assert.match(migration, /learner_read_at = coalesce\(learner_read_at, now\(\)\)/);
  assert.match(page, /idea_lab_mark_my_education_course_group_application_read/);
  assert.match(page, /O‘qilgan deb belgilash/);
});

test("reapplying after rejection or withdrawal clears the previous read receipt", () => {
  assert.match(migration, /new\.status = 'pending' and old\.status is distinct from new\.status/);
  assert.match(migration, /new\.learner_read_at := null/);
  assert.match(migration, /before update of status on idea_app\.education_course_group_applications/);
});

test("teacher and student links open the existing single-source workflows", () => {
  assert.match(page, /education-course-studio\.html#groupApplications/);
  assert.match(page, /education-my-groups\.html/);
  assert.match(studio, /id="groupApplications"/);
  assert.match(studentGroups, /studentApplications/);
  assert.match(teacherCabinet, /notifications\.html#educationGroupApplicationNotifications/);
  assert.match(studentCabinet, /notifications\.html#educationGroupApplicationNotifications/);
});

test("the notification panel inline script parses and the cabinet badge counts group work separately", () => {
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]).filter(Boolean);
  assert.ok(scripts.length > 0);
  for (const script of scripts) assert.doesNotThrow(() => new vm.Script(script));
  assert.match(badge, /data-education-group-applications-nav/);
  assert.match(badge, /idea_lab_list_my_education_course_group_application_notifications/);
  assert.match(badge, /idea:education-group-application-read/);
});
