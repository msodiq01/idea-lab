"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const migration = read("supabase/migrations/20270101153426_education_group_application_lifecycle_guard.sql");
const applicationLockMigration = read("supabase/migrations/20270101153926_education_group_application_activation_lock.sql");
const catalogue = read("assets/education-courses.js");
const learnerGroups = read("assets/education-my-groups.js");
const teacherStudio = read("assets/education-course-studio.js");
const teacherPage = read("education-course-studio.html");
const learnerPage = read("education-my-groups.html");
const cataloguePage = read("education-courses.html");
const styles = read("assets/education-course-workspace.css");

test("group start is blocked while applications are still pending", () => {
  assert.match(migration, /a\.group_id=p_group_id\s+and a\.status='pending'/);
  assert.match(migration, /Guruhni boshlashdan oldin barcha qabul so‘rovlarini ko‘rib chiqing/);
  const guard = migration.indexOf("a.status='pending'");
  const statusChange = migration.indexOf("set status='withdrawn'");
  assert.ok(guard > 0 && statusChange > guard, "the pending guard must run before trial cleanup");
  assert.match(migration, /revoke all on function public\.idea_lab_start_education_course_group\(uuid\)\s+from public,anon,authenticated/i);
  assert.match(migration, /grant execute on function public\.idea_lab_start_education_course_group\(uuid\)\s+to authenticated/i);
});

test("the private snapshot returns actual membership state for each application", () => {
  assert.match(migration, /'member_status',m\.member_status/);
  assert.match(migration, /left join idea_app\.education_course_group_members m\s+on m\.group_id=a\.group_id and m\.learner_user_id=a\.learner_user_id/);
  assert.match(migration, /where a\.learner_user_id=v_user\s+or g\.teacher_user_id=v_user/);
  assert.match(migration, /revoke all on function public\.idea_lab_list_my_education_courses_and_groups\(\)\s+from public,anon,authenticated/i);
  assert.match(migration, /grant execute on function public\.idea_lab_list_my_education_courses_and_groups\(\)\s+to authenticated/i);
});

test("the public catalogue displays pending, trial and active application states without duplicate apply buttons", () => {
  assert.match(catalogue, /idea_lab_list_my_education_courses_and_groups/);
  assert.match(catalogue, /myApplications=new Map/);
  assert.match(catalogue, /myMemberships=new Map/);
  assert.match(catalogue, /application\?\.status==="pending"/);
  assert.match(catalogue, /So‘rov ustoz ko‘rib chiqishida/);
  assert.match(catalogue, /membership\?\.member_status==="active"/);
  assert.match(catalogue, /membership\?\.member_status==="trial"/);
  assert.match(catalogue, /if\(membership\)\{/);
  assert.doesNotMatch(catalogue, /if\(membership\|\|application\?\.status==="accepted_trial"\)/);
  assert.match(catalogue, /catch\(_\)\{\s*return false;\s*\}/);
  assert.match(catalogue, /renderGroups\(currentGroups\)/);
  assert.doesNotMatch(catalogue, /innerHTML\s*=/);
});

test("teacher review actions match the real membership state and group lifecycle", () => {
  assert.match(teacherStudio, /app\.member_status==="trial"/);
  assert.match(teacherStudio, /app\.member_status==="active"/);
  assert.match(teacherStudio, /\["collecting","trial"\]\.includes\(group\?\.status\)/);
  assert.match(teacherStudio, /Sinov yakunlangan/);
  assert.match(teacherPage, /barcha yangi arizalarni qabul qilish yoki rad etish/);
  assert.match(teacherPage, /rasmiy a’zolikka o‘tkazilmagan sinov ishtirokchilari/);
  assert.match(styles, /\.education-course-start-note/);
});

test("learner applications distinguish trial membership, official membership and released trial access", () => {
  assert.match(learnerGroups, /app\.member_status==="active"/);
  assert.match(learnerGroups, /app\.member_status==="trial"/);
  assert.match(learnerGroups, /app\.status==="withdrawn"/);
  assert.match(learnerGroups, /\["trial","active"\]\.includes\(app\.member_status\)/);
  assert.match(learnerPage, /Mening guruhlarim/);
  assert.match(cataloguePage, /education-courses\.js\?v=20270101-level-exam-1/);
});

test("teacher admission actions prevent duplicate submissions and recover after errors", () => {
  assert.match(teacherStudio, /event=>reviewApplication\(app,"accept_trial",event\.currentTarget\)/);
  assert.match(teacherStudio, /event=>promoteMember\(app,event\.currentTarget\)/);
  assert.match(teacherStudio, /if\(button\?\.disabled\)return/);
  assert.match(teacherStudio, /button\.disabled=true;button\.dataset\.originalText=button\.textContent/);
  assert.match(teacherStudio, /button\.disabled=false;button\.textContent=button\.dataset\.originalText/);
  assert.match(teacherStudio, /await load\(\)/);
});

test("updated cohort scripts parse cleanly and preserve safe DOM rendering", () => {
  for (const script of [catalogue, learnerGroups, teacherStudio]) {
    assert.doesNotThrow(() => new vm.Script(script));
    assert.doesNotMatch(script, /innerHTML\s*=|insertAdjacentHTML\s*\(/);
  }
});

test("application creation locks the same group row as group activation", () => {
  assert.match(applicationLockMigration, /for update of g/i);
  assert.match(applicationLockMigration, /g\.status in \('collecting','trial'\)/);
  assert.match(applicationLockMigration, /c\.status='published'/);
  assert.match(applicationLockMigration, /g\.teacher_user_id<>v_user/);
  assert.match(applicationLockMigration, /on conflict\(group_id,learner_user_id\) do update/);
  assert.match(applicationLockMigration, /where idea_app\.education_course_group_applications\.status in \('rejected','withdrawn'\)/);
  assert.match(applicationLockMigration, /revoke all on function public\.idea_lab_apply_to_education_course_group\(uuid,text\)\s+from public,anon,authenticated/i);
  assert.match(applicationLockMigration, /grant execute on function public\.idea_lab_apply_to_education_course_group\(uuid,text\)\s+to authenticated/i);
});
