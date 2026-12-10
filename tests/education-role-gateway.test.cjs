"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const role = fs.readFileSync(path.join(root, "education-role.html"), "utf8");
const student = fs.readFileSync(path.join(root, "student-cabinet.html"), "utf8");
const teacher = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");
const education = fs.readFileSync(path.join(root, "education.html"), "utf8");

test("Education personal entry routes through authentication and role choice", () => {
  assert.match(education, /href="auth\.html\?next=education-role\.html">Shaxsiy kabinetga o‘tish/);
  assert.match(role, /auth\.html\?next=/);
  assert.match(role, /encodeURIComponent\(next\)/);
});
test("role choice is shown only after a verified Supabase session lookup", () => {
  assert.match(role, /IDEALAB_AUTH\.configure\(config,window\.supabase\)/);
  assert.match(role, /await window\.IDEALAB_AUTH\.getSession\(\)/);
  assert.match(role, /if\(!result\.ok\)/);
  assert.match(role, /if\(!session\|\|!session\.user\|\|!session\.user\.id\)/);
  assert.match(role, /choices\.classList\.remove\("hidden"\)/);
});
test("existing education roles remain selectable and do not force a single-role redirect", () => {
  assert.match(role, /IDEALAB_DATA\.getEducationRoles\(\)/);
  assert.match(role, /roles\.length===1/);
  assert.match(role, /choices\.classList\.remove\("hidden"\)/);
  assert.match(role, /student-cabinet\.html/);
  assert.match(role, /teacher-cabinet\.html/);
  assert.doesNotMatch(role, /location\.replace\(roles\[0\]/);
  assert.doesNotMatch(role, /signUp\(/);
});
test("role cards lead to the separate student and teacher cabinets", () => {
  assert.match(role, /href="student-cabinet\.html"/);
  assert.match(role, /href="teacher-cabinet\.html"/);
  assert.match(role, /O‘quvchi/);
  assert.match(role, /O‘qituvchi/);
});
test("role selection page does not write role or profile records", () => {
  const scripts = role.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const appScript = scripts.find(source => source.includes("getSession"));
  assert.ok(appScript);
  assert.doesNotMatch(appScript, /education_profiles|\.insert\(|\.update\(|\.upsert\(|fetch\(/);
  assert.match(role, /rolni bazaga yozish|rolni bazaga yozish/);
});
test("student cabinet requires a valid active session before loading the subject catalogue", () => {
  const start = student.indexOf("async function init()");
  const end = student.indexOf("byId(\"student-profile-form\")", start);
  const init = student.slice(start, end);
  assert.match(init, /await window\.IDEALAB_AUTH\.getSession\(\)/);
  assert.match(init, /if\(!session\|\|!session\.user\|\|!session\.user\.id\)/);
  assert.ok(init.indexOf("getSession()") < init.indexOf("listEducationSubjectCatalog()"));
  assert.match(init, /auth\.html\?next=/);
});
test("new role page inline scripts parse", () => {
  const scripts = role.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim()).filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => assert.doesNotThrow(
    () => new vm.Script(source, { filename: "education-role.html#inline-" + index })
  ));
});

test("teacher cabinet also requires an active Auth session before loading the catalogue", () => {
  const start = teacher.indexOf("async function init()");
  const end = teacher.indexOf("search.addEventListener", start);
  const init = teacher.slice(start, end);
  assert.match(init, /await window\.IDEALAB_AUTH\.getSession\(\)/);
  assert.match(init, /if\(!session\|\|!session\.user\|\|!session\.user\.id\)/);
  assert.ok(init.indexOf("getSession()") < init.indexOf("listEducationSubjectCatalog()"));
  assert.match(init, /auth\.html\?next=/);
});
