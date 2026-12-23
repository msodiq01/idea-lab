"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "student-cabinet.html"), "utf8");

test("student cabinet is reachable through its own navigation and form", () => {
  assert.match(html, /id="studentProfileNav"/);
  assert.match(html, /href="#student-profile"/);
  assert.match(html, /id="student-profile-form"/);
  assert.match(html, /O‘quvchi kabineti/);
});
test("student form uses only fields in the existing student profile contract", () => {
  for (const field of ["display_name", "learning_level", "learning_goal", "bio", "languages", "availability"]) {
    assert.match(html, new RegExp('name="' + field + '"'));
  }
  assert.match(html, /name="display_name"[^>]*minlength="2" maxlength="120"[^>]*required/);
  assert.match(html, /name="learning_level"[^>]*required/);
  assert.match(html, /name="learning_goal"[^>]*maxlength="500"/);
  assert.doesNotMatch(html.match(/<textarea[^>]*name="learning_goal"[^>]*>/)?.[0]||"", /required/);
  assert.match(html, /Maqsadimni keyinroq aniqlashtiraman/);
  assert.match(html, /name="bio"[^>]*maxlength="1200"/);
  for (const forbidden of ["experience_years", "teaching_method", "qualifications", "resume_storage_path", "teacher_verification_status", "user_id"]) {
    assert.doesNotMatch(html, new RegExp(forbidden));
  }
});
test("subject selection is unique and bounded to one through twenty", () => {
  assert.match(html, /selected\.has\(row\.subject_slug\)/);
  assert.match(html, /selected\.size<20/);
  assert.match(html, /selected\.size<1\|\|selected\.size>20/);
  assert.match(html, /Kamida 1 ta va ko‘pi bilan 20 ta fan tanlang/);
  assert.match(html, /listEducationSubjectCatalog\(\)/);
});
test("student profile form persists only through the fixed authenticated RPC adapter", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const profileScript = scripts.find(source => source.includes("student-profile-form"));
  assert.ok(profileScript);
  assert.match(profileScript, /IDEALAB_DATA\.saveEducationStudentProfile\(values\)/);
  assert.match(profileScript, /IDEALAB_DATA\.getEducationStudentProfile\(\)/);
  assert.doesNotMatch(profileScript, /education_profiles|\.insert\(|\.update\(|\.upsert\(|fetch\(/);
  assert.match(html, /Profilingiz faqat tizimga kirgan akkauntingiz bilan bog‘lanadi/);
  assert.match(profileScript, /O‘quvchi profilingiz muvaffaqiyatli saqlandi/);
});
test("student profile view renders user-entered content as safe text nodes", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const profileScript = scripts.find(source => source.includes("student-profile-form"));
  assert.ok(profileScript);
  assert.match(profileScript, /document\.createElement\("dt"\)/);
  assert.match(profileScript, /document\.createElement\("dd"\)/);
  assert.match(profileScript, /\.textContent=/);
  assert.match(profileScript, /replaceChildren\(\)/);
  assert.doesNotMatch(profileScript, /innerHTML/);
});
test("student cabinet has labels, live status, keyboard focus and mobile layout", () => {
  assert.match(html, /<label for="student-display-name">/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /:focus-visible/);
  assert.match(html, /@media\(max-width:760px\)/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});
test("all inline scripts parse successfully", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim()).filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => assert.doesNotThrow(
    () => new vm.Script(source, { filename: "student-cabinet.html#inline-" + index })
  ));
});

test("student cabinet checks Auth before loading private profile data", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const profileScript = scripts.find(source => source.includes("student-profile-form"));
  assert.ok(profileScript);
  const authCheck = profileScript.indexOf("IDEALAB_AUTH.getSession()");
  const catalogueRead = profileScript.indexOf("listEducationSubjectCatalog()");
  const profileRead = profileScript.indexOf("getEducationStudentProfile()");
  assert.ok(authCheck >= 0 && catalogueRead > authCheck && profileRead > catalogueRead);
  assert.match(profileScript, /location\.replace\("auth\.html\?next="/);
  assert.match(profileScript, /if\(!sessionResult\.ok\)/);
  assert.match(profileScript, /submit\.disabled=true/);
});

test("student cabinet never reports success when profile save fails", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const profileScript = scripts.find(source => source.includes("student-profile-form"));
  assert.ok(profileScript);
  const failed = profileScript.indexOf("if(!result.ok)");
  const success = profileScript.indexOf("O‘quvchi profilingiz muvaffaqiyatli saqlandi");
  assert.ok(failed >= 0 && success > failed);
  assert.match(profileScript.slice(failed, success), /Profil saqlanmadi/);
});
