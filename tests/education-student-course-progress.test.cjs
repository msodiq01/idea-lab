"use strict";

const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");

const migration=fs.readFileSync("supabase/migrations/20270101200000_education_student_course_topic_progress.sql","utf8");
const page=fs.readFileSync("student-cabinet.html","utf8");
const script=fs.readFileSync("assets/education-student-progress.js","utf8");
const integration=fs.readFileSync("tests/education-student-course-progress.integration.sql","utf8");

test("student cabinet contains one integrated course progress area",()=>{
  assert.match(page,/id="student-course-progress-list"/);
  assert.match(page,/Kurslarim va darajalarim/);
  assert.match(page,/id="refresh-student-progress"/);
  assert.match(page,/education-student-progress\.js/);
});

test("course progress RPC is private, learner-scoped and returns no answer keys",()=>{
  assert.match(migration,/auth\.uid\(\)/);
  assert.match(migration,/p\.user_id=v_user and p\.role='student'/);
  assert.match(migration,/p\.learner_user_id=v_user/);
  assert.match(migration,/a\.learner_user_id=v_user/);
  assert.match(migration,/revoke all on function public\.idea_lab_list_my_education_course_progress\(\) from public,anon,authenticated/);
  assert.match(migration,/grant execute on function public\.idea_lab_list_my_education_course_progress\(\) to authenticated/);
  assert.doesNotMatch(migration,/jsonb_build_object\([\s\S]{0,500}'answers'/);
  assert.match(integration,/Unrelated learner can see another learner course progress/);
  assert.match(integration,/direct read access to private progression tables/);
});

test("student dashboard safely renders level states, progress and relevant next actions",()=>{
  assert.match(script,/refresh-student-progress/);
  assert.match(script,/visibilitychange/);
  assert.match(script,/refreshWhenReturned/);
  assert.match(script,/lastLoadedAt/);
  assert.match(script,/idea_lab_list_my_education_course_progress/);
  assert.match(script,/Darajani aniqlash testi/);
  assert.match(script,/Yakuniy imtihon/);
  assert.match(script,/topic_progress/);
  assert.match(script,/Mavzular va darslar/);
  assert.match(migration,/education_course_group_sessions/);
  assert.match(migration,/education_session_learning_progress/);
  assert.match(migration,/'attendance_status'/);
  assert.match(migration,/'exam_status'/);
  assert.match(script,/role","progressbar/);
  assert.doesNotMatch(script,/innerHTML\s*=|insertAdjacentHTML\s*\(/);
  assert.doesNotThrow(()=>new vm.Script(script));
});
