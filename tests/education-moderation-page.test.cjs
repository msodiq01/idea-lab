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

test("moderator queue exposes a real retry button after a network failure", () => {
  assert.match(script, /Serverga ulanib bo‘lmadi\. Navbatni qayta yuklash mumkin\./);
  assert.match(script, /node\("button", "profile-secondary", "Qayta yuklash"\)/);
  assert.match(script, /retry\.addEventListener\("click", async \(\) => \{/);
  assert.match(script, /await loadQueue\(\);/);
});

test("moderator queue offers retry for returned RPC errors as well as thrown errors", () => {
  assert.match(script, /if \(result\.error\)[\s\S]*showRetry\("Navbatni yuklab bo‘lmadi/);
  assert.match(script, /showRetry\("Ruxsat tekshiruvi bajarilmadi\. Qayta urinib ko‘ring\.", init\)/);
  assert.match(script, /if \(access\.data !== true\)[\s\S]*moderator vakolati berilmagan/);
});

test("moderator actions do not misreport backend failures as unmet publication requirements", () => {
  assert.match(script, /Profilni nashrga chiqarib bo‘lmadi\. Shaxs tasdig‘i, kamida bitta nashr qilingan dars va server javobini tekshiring\./);
  assert.match(script, /Qaror serverda saqlanmadi\. Ulanish, moderator ruxsati va profil holatini tekshiring\./);
});
