"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "teacher-profile.html"), "utf8");

test("teacher profile preview uses the existing profile field constraints", () => {
  for (const field of ['name="display_name"', 'name="subjects"', 'name="bio"', 'name="languages"', 'name="availability"', 'name="experience_years"', 'name="teaching_method"', 'name="qualifications"']) {
    assert.ok(html.includes(field), "missing profile field " + field);
  }
  assert.match(html, /maxlength="1200"/);
  assert.match(html, /maxlength="1600"|1600 belgidan/);
  assert.match(html, /min="0" max="60"/);
  assert.match(html, /maxlength="300"/);
  assert.match(html, /maxlength="1500"/);
});

test("teacher profile preview never sends or persists private form data", () => {
  assert.match(html, /Kiritilgan ma’lumotlar serverga yuborilmaydi/);
  assert.match(html, /Hech narsa saqlanmadi yoki yuborilmadi/);
  assert.doesNotMatch(html, /fetch\(|XMLHttpRequest|localStorage|sessionStorage|supabase\.createClient|\.from\(/i);
});

test("teacher verification and document upload remain unavailable in preview", () => {
  assert.match(html, /Fayl yuklash hozircha yoqilmagan/);
  assert.match(html, /Dars formatlari/);
  assert.match(html, /disabled/);
  assert.doesNotMatch(html, /teacher_verification_status|submit.*verification/i);
});

test("teacher profile preview includes client-side validation and accessible status", () => {
  assert.match(html, /addEventListener\('submit'/);
  assert.match(html, /aria-invalid/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /prefers-reduced-motion/);
});
 


test("teacher profile subjects field enforces length and rejects duplicates", () => {
  assert.match(html, /id="subjects" name="subjects" maxlength="1600"/);
  assert.match(html, /hasDuplicateSubjects/);
  assert.match(html, /toLocaleLowerCase\('uz'\)/);
  assert.match(html, /takroriy nom bor/);
});

test("teacher profile preview guides keyboard users to the first invalid field", () => {
  assert.match(html, /form\.querySelector\('\[aria-invalid="true"\]'\)/);
  assert.match(html, /firstInvalid\.focus\(\)/);
  assert.match(html, /validatedFields\.forEach\(field=>field\.addEventListener\('input'/);
});

test("teacher profile preview overrides shared light-card defaults for its dark workspace", () => {
  assert.match(html, /teacher-profile-page \.hero\{[^}]*background:[^}]*!important/);
  assert.match(html, /teacher-profile-page \.panel\{[^}]*background:[^}]*!important/);
  assert.match(html, /teacher-profile-page \.teacher-profile-wrap\{[^}]*max-width:900px!important/);
  assert.match(html, /teacher-profile-page>header:not\(#il-global\)/);
});

test("teacher profile shell assets are separated by real HTML line breaks", () => {
  assert.equal(html.includes("\\n"), false);
  assert.ok(html.includes("assets/idea-shell.css"));
  assert.ok(html.includes("assets/idea-shell.js"));
});
