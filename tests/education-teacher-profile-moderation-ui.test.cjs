"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-teacher-profile-moderation.js"), "utf8");
const publicProfileScript = fs.readFileSync(path.join(root, "assets/education-teacher-public-profile.js"), "utf8");
const publicProfileScript = fs.readFileSync(path.join(root, "assets/education-teacher-public-profile.js"), "utf8");

test("teacher cabinet includes the moderator profile review panel", () => {
  assert.match(html, /id="teacher-profile-moderation-status"/);
  assert.match(html, /id="teacher-profile-moderation-list"/);
  assert.match(html, /assets\/education-teacher-profile-moderation\.js/);
});
test("public profile publication keeps identity verification as a server-backed requirement", () => {
  assert.match(publicProfileScript, /readiness\\.ok = readiness\\.profile && readiness\\.settings && verificationResult/);
  assert.match(publicProfileScript, /shaxsni ishonchli tartibda tasdiqlang/);
  assert.match(publicProfileScript, /avtomatik nashr qilinadi/);
});
test("moderator UI loads only the guarded server queue", () => {
  assert.match(script, /isEducationModerator/);
  assert.match(script, /idea_lab_list_pending_education_teacher_profiles/);
  assert.match(script, /idea_lab_review_education_teacher_profile/);
  assert.match(script, /idea_lab_publish_approved_education_teacher_profile/);
});
test("moderator UI requires meaningful feedback before returning a profile", () => {
  assert.match(script, /note\.value\.trim\(\)\.length < 5/);
  assert.match(script, /p_note:\s*note/);
});
test("moderator UI renders untrusted profile content as text", () => {
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /innerHTML/);
});
test("moderator queue script parses", () => {
  assert.doesNotThrow(() => new vm.Script(script, { filename: "education-teacher-profile-moderation.js" }));
});
