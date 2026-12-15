"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "teacher-profile.html"), "utf8");

test("teacher profile preview uses the existing profile field constraints", () => {
  for (const field of ['name="display_name"', 'name="bio"', 'name="languages"', 'name="availability"', 'name="experience_years"', 'name="teaching_method"', 'name="qualifications"']) {
    assert.ok(html.includes(field), "missing profile field " + field);
  }
  assert.match(html, /maxlength="600"/);
  assert.match(html, /id="subjectOptions"/);
  assert.match(html, /min="0" max="60"/);
  assert.match(html, /maxlength="240"/);
  assert.match(html, /maxlength="1500"/);
});

test("teacher profile writes only to isolated staging and keeps public publication separate", () => {
  assert.match(html, /faqat alohida staging preview muhitida/);
  assert.match(html, /Staging’da saqlash/);
  const script = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-profile.js"), "utf8");
  assert.match(script, /const STAGING_URL/);
  assert.match(script, /if \(!safeStaging \|\| !client\)/);
  assert.match(script, /idea_lab_save_my_education_teacher_profile/);
  assert.doesNotMatch(script, /service_role|SUPABASE_SERVICE_ROLE_KEY|localStorage|sessionStorage/i);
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
 


test("teacher profile selects active catalogue subjects by unique slug", () => {
  const script = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-profile.js"), "utf8");
  assert.match(html, /id="subjectOptions"/);
  assert.match(script, /input\.value = subject\.slug/);
  assert.match(script, /p_subjects: payload\.subjects/);
  assert.match(html, /subjectList\.length>20/);
  assert.match(html, /new Set\(normalizedSubjects\)/);
});

test("teacher profile preview guides keyboard users to the first invalid field", () => {
  assert.match(html, /form\.querySelector\('\[aria-invalid="true"\]'\)/);
  assert.match(html, /firstInvalid\.focus\(\)/);
  assert.match(html, /subjectOptions/);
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

test("teacher profile save is bound to the staging RPC and private authenticated session", () => {
  const script = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-profile.js"), "utf8");
  assert.match(script, /idea_lab_get_my_education_teacher_profile/);
  assert.match(script, /idea_lab_save_my_education_teacher_profile/);
  assert.match(script, /auth\.getSession\(\)/);
  assert.match(script, /p_subjects: payload\.subjects/);
  assert.match(script, /STAGING_URL/);
  assert.match(script, /previewHost/);
  assert.match(script, /window\.IDEALAB_ENVIRONMENT === "staging"/);
  assert.doesNotMatch(script, /teacher_verification_status|publication_state\s*:/);
});

test("preview config uses staging only on IDEA LAB Vercel preview hosts", () => {
  const vm = require("node:vm");
  const config = fs.readFileSync(path.join(__dirname, "..", "assets", "idea-config.js"), "utf8");
  const previewWindow = { location: { hostname: "idea-lab-preview-a5qdmlddy-msodiq01.vercel.app" } };
  vm.runInNewContext(config, { window: previewWindow });
  assert.equal(previewWindow.IDEALAB_ENVIRONMENT, "staging");
  assert.equal(previewWindow.IDEALAB_CONFIG.url, "https://qyvoukgucxazdqxndptg.supabase.co");
  const productionWindow = { location: { hostname: "ideallab.uz" } };
  vm.runInNewContext(config, { window: productionWindow });
  assert.equal(productionWindow.IDEALAB_ENVIRONMENT, "production");
  assert.equal(productionWindow.IDEALAB_CONFIG.url, "https://hfxkiudvlmibpffrppzc.supabase.co");
});

test("teacher profile validation binds the rendered subject catalogue container", () => {
  const inlineValidation = html.match(/const validatedFields=\[([^\]]+)\]/);
  assert.ok(inlineValidation, "validation field list must exist");
  assert.match(inlineValidation[1], /getElementById\('subjectOptions'\)/);
  assert.doesNotMatch(inlineValidation[1], /getElementById\('subjects'\)/);
});
