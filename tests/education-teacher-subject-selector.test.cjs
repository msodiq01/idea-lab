"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");

test("teacher cabinet exposes the catalogue-backed subjects section in navigation", () => {
  assert.match(html, /id="subjectsNav"/);
  assert.match(html, /href="#subjects-panel"/);
  assert.match(html, /id="subjects-panel"/);
  assert.match(html, /id="subject-list"/);
  assert.match(html, /id="subject-search"/);
  assert.match(html, /id="subject-category"/);
});

test("teacher subject selector has accessible status and selection controls", () => {
  assert.match(html, /id="subject-status"[^>]*role="status"/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /aria-label="Fan nomini qidiring"/);
  assert.match(html, /aria-pressed/);
  assert.match(html, /aria-label="Tanlangan fanlar"/);
});

test("teacher subject selector enforces twenty unique in-memory selections", () => {
  assert.match(html, /const selected=new Map\(\)/);
  assert.match(html, /selected\.size<20/);
  assert.match(html, /selected\.has\(row\.subject_slug\)/);
  assert.match(html, /20 ta fan tanlandi/);
});

test("teacher subject selector loads the validated public catalogue gateway", () => {
  assert.match(html, /IDEALAB_DATA\.listEducationSubjectCatalog\(\)/);
  assert.match(html, /assets\/idea-data\.js/);
  assert.match(html, /subject_slug/);
  assert.match(html, /category_slug/);
});

test("teacher subject selector stays UI-only and profile form persists selected subjects", () => {
  assert.match(html, /Tanlov asosiy profil bilan birga serverga saqlanadi/);
  assert.match(html, /IDEALAB_DATA.saveEducationTeacherProfile/);
  assert.doesNotMatch(html, /education_profiles/);
  assert.doesNotMatch(html, /education_teacher_public_profiles/);
  assert.doesNotMatch(html, /\.insert\(|\.update\(|\.upsert\(/);
});

test("teacher subject selector inline JavaScript is syntactically valid", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index }));
  });
});
