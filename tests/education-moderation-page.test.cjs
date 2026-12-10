const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education-moderation.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-teacher-profile-moderation.js"), "utf8");

test("standalone moderator page loads the profile moderation queue", () => {
  assert.match(page, /id="teacher-profile-moderation-status"/);
  assert.match(page, /id="teacher-profile-moderation-list"/);
  assert.match(page, /assets\/education-teacher-profile-moderation\.js/);
});

test("standalone moderator page configures auth and redirects signed-out users to login", () => {
  assert.match(page, /IDEALAB_AUTH\.configure/);
  assert.match(page, /IDEALAB_AUTH\.getSession/);
  assert.match(page, /auth\.html\?next=/);
  assert.match(page, /education-moderation\.html/);
});

test("moderation script waits for auth readiness and requires server moderator authorization", () => {
  assert.match(script, /idea:teacher-auth-ready/);
  assert.match(script, /isEducationModerator/);
  assert.match(script, /vakolatli ta’lim moderatorlari/);
  assert.match(script, /idea_lab_list_pending_education_teacher_profiles/);
  assert.match(script, /idea_lab_review_education_teacher_profile/);
  assert.match(script, /idea_lab_publish_approved_education_teacher_profile/);
});

test("moderation page and script parse", () => {
  assert.doesNotThrow(() => new vm.Script(
    page.match(/<script>\s*([\s\S]*?)<\/script>/)[1],
    { filename: "education-moderation-inline.js" }
  ));
  assert.doesNotThrow(() => new vm.Script(script, { filename: "education-teacher-profile-moderation.js" }));
});
