"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");

test("teacher cabinet exposes lesson formats as a distinct navigation step", () => {
  assert.match(html, /id="lessonFormatsNav"/);
  assert.match(html, /href="#lesson-formats-panel"/);
  assert.match(html, /id="lesson-formats-panel"/);
  assert.match(html, /id="lesson-formats-title"/);
});

test("individual, group, and open lessons are distinct selectable formats", () => {
  for (const [slug, label] of [["individual", "Individual dars"], ["group", "Guruhli dars"], ["open", "Ochiq dars"]]) {
    assert.match(html, new RegExp('data-format="' + slug + '"'));
    assert.ok(html.includes(label));
  }
  assert.match(html, /aria-pressed="false"/);
  assert.match(html, /role="group" aria-label="Dars formatini tanlang"/);
});

test("format settings distinguish durations, delivery modes, and group capacity", () => {
  assert.match(html, /durations:\[30,45,60,90\]/);
  assert.match(html, /durations:\[45,60,90,120\]/);
  assert.match(html, /durations:\[30,45,60,90,120\]/);
  assert.match(html, /delivery:\["online","offline","hybrid"\]/);
  assert.match(html, /capacity:\{min:2,max:30,initial:5\}/);
  assert.match(html, /capacity:\{min:5,max:100,initial:20\}/);
});

test("format controller exposes validated state for the separate server settings gateway", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const formatScript = scripts.find(source => source.includes("const definitions="));
  assert.ok(formatScript, "lesson format controller script is missing");
  assert.match(formatScript, /const selected=new Map\(\)/);
  assert.doesNotMatch(formatScript, /IDEALAB_DATA|IDEALAB_AUTH|supabase|education_profiles|\.insert\(|\.update\(|\.upsert\(/);
  assert.match(formatScript, /IDEALAB_TEACHER_GET_FORMATS/);
  assert.match(formatScript, /IDEALAB_TEACHER_SET_FORMATS/);
  assert.match(html, /Dars formatlari va haftalik jadvalni pastdagi alohida tugma orqali saqlang/);
});

test("format selector has dynamic settings, clear selection count, and empty state", () => {
  assert.match(html, /id="format-settings"/);
  assert.match(html, /id="format-count" aria-live="polite"/);
  assert.match(html, /Boshlash uchun yuqoridan kamida bitta dars formatini tanlang/);
  assert.match(html, /button\.setAttribute\("aria-pressed",String\(active\)\)/);
});

test("all inline scripts in the teacher cabinet parse successfully", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index }));
  });
});
