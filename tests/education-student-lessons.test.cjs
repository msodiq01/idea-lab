"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "student-cabinet.html"), "utf8");
const source = fs.readFileSync(path.join(root, "assets/education-student-lessons.js"), "utf8");
const migration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261211110000_idea_lab_education_catalogue_teacher_links.sql"), "utf8"
);

test("student cabinet exposes an enabled public lesson discovery section", () => {
  assert.match(html, /href="#student-lessons-panel"[^>]*id="studentLessonsNav"/);
  assert.match(html, /id="student-lessons-panel"/);
  assert.match(html, /id="student-lesson-search"/);
  assert.match(html, /id="student-lessons-list"/);
  assert.match(html, /assets\/education-student-lessons\.js/);
  assert.doesNotMatch(html, /Darslar · keyingi bosqich/);
});

test("student lesson catalogue requires an authenticated session before loading", () => {
  const init = source.slice(source.indexOf("async function init()"));
  const session = init.indexOf("await auth.getSession()");
  const load = init.indexOf("await loadLessons()");
  assert.ok(session >= 0 && load > session, "RPC loader must only run after session validation");
  assert.match(source, /client\.rpc\("idea_lab_list_published_education_lessons"/);
  assert.match(source, /window\.location\.replace\("auth\.html\?next="/);
  assert.match(source, /auth\.getClient\(\)/);
});

test("student lesson catalogue only renders approved lesson fields and safe teacher links", () => {
  assert.match(source, /lesson\.title/);
  assert.match(source, /lesson\.summary/);
  assert.match(source, /lesson\.teacher_display_name/);
  assert.match(source, /lesson\.teacher_public_id/);
  assert.match(source, /education-teacher\.html\?id=/);
  assert.match(source, /textContent/);
  assert.doesNotMatch(source, /innerHTML|teacher_user_id|user_id|\.insert\(|\.update\(/);
  assert.match(migration, /'teacher_public_id', l\.teacher_public_id/);
  assert.match(migration, /'teacher_display_name', l\.teacher_display_name/);
});

test("student lesson catalogue supports search, empty state and retry after failures", () => {
  assert.match(source, /search\.addEventListener\("input", render\)/);
  assert.match(source, /Qayta yuklash/);
  assert.match(source, /function showError\(message\)/);
  assert.match(source, /if \(client\) loadLessons\(\);[\s\S]*?else init\(\);/);
  assert.match(source, /response\.error[\s\S]*?showError/);
  assert.match(source, /catch \(_\)[\s\S]*?showError/);
  assert.match(source, /Qidiruvingiz bo‘yicha dars topilmadi/);
});

test("student lesson script parses without browser globals at load time", () => {
  assert.doesNotThrow(() => new vm.Script(source, { filename: "education-student-lessons.js" }));
});

test("student lesson descriptions are optional and rendered as text, never executable markup", () => {
  assert.match(source, /if \(lesson\.description\)[\s\S]*?make\("p", "", lesson\.description\)/);
  assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.match(source, /teacher\.href = "education-teacher\.html\?id=" \+ encodeURIComponent\(teacherId\)/);
});

test("student lesson catalogue matches saved profile subjects without claiming AI matching", () => {
  assert.match(html, /id="student-matched-filter"/);
  assert.match(html, /id="student-all-filter"/);
  assert.match(source, /getEducationStudentProfile\(\)/);
  assert.match(source, /new Set\(profile\.data\.subjects\)/);
  assert.match(source, /studentSubjects\.has\(lesson\.subject_slug\)/);
  assert.match(source, /Fanlarimga mos/);
  assert.match(source, /Barcha darslar/);
});
