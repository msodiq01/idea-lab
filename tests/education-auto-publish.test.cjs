"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("teacher lesson submission automatically publishes only the owner's editable lesson", () => {
  const migration = fs.readFileSync(
    path.join(root, "supabase/migrations/20261223130000_idea_lab_education_auto_publish_lessons.sql"),
    "utf8"
  );
  assert.match(migration, /security invoker/i);
  assert.match(migration, /set_config\('idea_lab\.auto_publish','on',true\)/i);
  assert.match(migration, /current_setting\('idea_lab\.auto_publish',true\)='on'/i);
  assert.match(migration, /set search_path\s*=\s*''/i);
  assert.match(migration, /teacher_user_id\s*=\s*v_user_id/i);
  assert.match(migration, /status\s+in\s*\('draft','needs_changes'\)/i);
  assert.match(migration, /status\s*=\s*'published'/i);
  assert.match(migration, /submitted_at\s*=\s*now\(\)/i);
  assert.match(migration, /published_at\s*=\s*now\(\)/i);
  assert.match(migration, /reviewed_at\s*=\s*null/i);
  assert.match(migration, /reviewed_by\s*=\s*null/i);
  assert.match(migration, /grant execute on function public\.idea_lab_submit_my_education_teacher_lesson\(uuid\) to authenticated/i);
  assert.match(migration, /grant insert \([\s\S]*?\) on idea_app\.education_teacher_lessons to authenticated/i);
  assert.match(migration, /grant update \([\s\S]*?\) on idea_app\.education_teacher_lessons to authenticated/i);
  assert.doesNotMatch(migration, /to anon/i);
});

test("teacher cabinet describes automatic publishing rather than human moderation", () => {
  const page = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
  assert.match(page, /submit\.textContent\s*=\s*"E’lon qilish"/);
  assert.match(page, /Dars avtomatik tasdiqlandi va e’lon qilindi/);
  assert.match(page, /Darsni qoralama sifatida saqlang yoki avtomatik e’lon qiling/);
  assert.doesNotMatch(page, /Darsni saqlang va moderator tekshiruviga yuboring/);
  assert.doesNotMatch(page, /Dars moderator tekshiruviga yuborildi/);
});

test("teacher lesson form supports one-step publishing and optional summary", () => {
  const page = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
  const gateway = fs.readFileSync(path.join(root, "assets/idea-data.js"), "utf8");
  assert.match(page, /id="teacher-lesson-publish" data-publish="true">Saqlash va e’lon qilish/);
  assert.match(page, /id="teacher-lesson-save">Faqat qoralama saqlash/);
  assert.match(page, /Qisqa mazmun \(ixtiyoriy\)/);
  assert.match(page, /const summary=summaryInput\|\|description\.replace/);
  assert.match(page, /if\(publishAfterSave&&savedLessonId\)/);
  assert.match(page, /friendlyCommandError/);
  assert.doesNotMatch(page, /qisqa mazmun 10–240/);
});
