"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "notifications.html"), "utf8");
const studio = fs.readFileSync(path.join(root, "education-course-studio.html"), "utf8");
const studentGroups = fs.readFileSync(path.join(root, "education-my-groups.html"), "utf8");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261231220000_idea_lab_education_course_cohorts.sql"), "utf8");

test("Education group application notifications use the existing owner-scoped source of truth", () => {
  assert.match(page, /id="educationGroupApplicationNotifications"/);
  assert.match(page, /rpc\("idea_lab_list_my_education_courses_and_groups"\)/);
  assert.match(migration, /where a\.learner_user_id=v_user or g\.teacher_user_id=v_user/);
  assert.match(migration, /'application_id',a\.id/);
  assert.match(migration, /'status',a\.status/);
});

test("teacher requests deep-link to the existing studio action and student decisions to their group list", () => {
  assert.match(page, /education-course-studio\.html#groupApplications/);
  assert.match(page, /education-my-groups\.html/);
  assert.match(studio, /id="groupApplications"/);
  assert.match(studentGroups, /studentApplications/);
});

test("only pending teacher requests and decided student applications appear as actionable notifications", () => {
  assert.match(page, /teacherGroupIds\.has\(a\.group_id\)&&a\.status==="pending"/);
  assert.match(page, /a\.learner_user_id===userId&&a\.status!=="pending"/);
  assert.match(page, /Arizani qabul qilish yoki rad etish faqat ustoz kabinetidagi guruh boshqaruvida/);
});
