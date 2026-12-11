"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
const scripts = html.split("<script").slice(1)
  .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim())
  .filter(Boolean);
const lessonScript = scripts.find(source => source.includes("withdrawEducationTeacherLesson"));
assert.ok(lessonScript, "teacher lesson workflow script is missing");

test("lesson submission and archive actions recover from rejected network requests", () => {
  assert.match(lessonScript, /submitEducationTeacherLesson\(lesson\.id\)[\s\S]*?catch\(_\)[\s\S]*?finally\{submit\.disabled=false;\}/);
  assert.match(lessonScript, /archiveEducationTeacherLesson\(lesson\.id\)[\s\S]*?catch\(_\)[\s\S]*?finally\{archive\.disabled=false;\}/);
});

test("lesson withdrawal and moderator decisions restore controls after network failures", () => {
  assert.match(lessonScript, /withdrawEducationTeacherLesson\(lesson\.id\)[\s\S]*?catch\(_\)[\s\S]*?finally\{withdraw\.disabled=false;\}/);
  assert.match(lessonScript, /reviewEducationTeacherLesson\([\s\S]*?catch\(_\)[\s\S]*?finally\{approve\.disabled=false;revise\.disabled=false;\}/);
});

test("teacher lesson list and moderator queue handle rejected reads", () => {
  assert.match(lessonScript, /async function loadLessons\(\)[\s\S]*?catch\(_\)[\s\S]*?darslar yuklanmadi/);
  assert.match(lessonScript, /async function loadModeratorQueue\(\)[\s\S]*?catch\(_\)[\s\S]*?tekshiruv navbati yuklanmadi/);
});

test("published lesson status explains public teacher profile eligibility", () => {
  assert.match(lessonScript, /Ommaviy katalogda faqat o‘qituvchi profilingiz ham tasdiqlanib, nashr qilingan bo‘lsa ko‘rinadi/);
  assert.doesNotMatch(lessonScript, /O‘quvchilar katalogida ko‘rsatish keyingi bosqichda ulanadi/);
});

test("all inline scripts in teacher cabinet still parse", () => {
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index }));
  });
});
