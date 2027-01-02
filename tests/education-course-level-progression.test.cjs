"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const read = (path) => fs.readFileSync(path, "utf8");
const migration = read("supabase/migrations/20270101170000_education_course_level_progression.sql");
const resumeMigration = read("supabase/migrations/20270101210000_education_level_exam_resume_snapshot.sql");
const catalogueProgressMigration = read("supabase/migrations/20270102010000_education_catalogue_learner_level_status.sql");
const teacherStudio = read("assets/education-course-studio.js");
const learnerExam = read("assets/education-course-level-exam.js");
const catalogue = read("assets/education-courses.js");
const myGroups = read("assets/education-my-groups.js");
const teacherPage = read("education-course-studio.html");
const examPage = read("education-course-level-exam.html");
const cataloguePage = read("education-courses.html");

test("course levels persist private exam attempts and learner progression with row security", () => {
  assert.match(migration, /create table if not exists idea_app\.education_course_level_exam_attempts/);
  assert.match(migration, /create table if not exists idea_app\.education_course_level_progress/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /force row level security/);
  assert.match(migration, /revoke all on table idea_app\.education_course_level_exam_attempts,[\s\S]+from public,anon,authenticated/);
  assert.match(migration, /attempt_purpose in \('placement','completion'\)/);
  assert.match(migration, /status in \('unlocked','in_progress','completed'\)/);
});

test("teacher-authored level exams validate question count, answer choices and ownership", () => {
  assert.match(migration, /idea_lab_save_education_course_level_assessment/);
  assert.match(migration, /Teacher profile required/);
  assert.match(migration, /jsonb_array_length\(p_assessment_questions\) not between 3 and 10/);
  assert.ok(migration.split("\n").some((line) =>
    line.trim() === "or coalesce(q.value->>'correct_index','') !~ '^[0-3]$'"
  ));
  assert.match(migration, /p_pass_score is null or p_pass_score not between 40 and 100/);
  assert.match(teacherStudio, /idea_lab_save_education_course_level_assessment/);
  assert.match(teacherStudio, /3–10 ta savol/);
  assert.match(teacherStudio, /To‘g‘ri javob/);
});

test("resumed level exams preserve their original pass threshold", () => {
  assert.match(resumeMigration, /v_attempt_pass_score:=v_existing\.pass_score/);
  assert.match(resumeMigration, /v_attempt_pass_score:=v_level\.pass_score/);
  assert.match(resumeMigration, /'pass_score',v_attempt_pass_score/);
  assert.match(resumeMigration, /revoke all on function public\.idea_lab_start_education_course_level_exam\(uuid\) from public,anon/);
  assert.match(resumeMigration, /grant execute on function public\.idea_lab_start_education_course_level_exam\(uuid\) to authenticated/);
});

test("learner never receives answer keys and score is calculated by PostgreSQL", () => {
  assert.match(migration, /q\.value-'correct_index'-'explanation'/);
  assert.match(migration, /v_correct_count:=v_correct_count\+1/);
  assert.match(migration, /v_score:=round\(\(v_correct_count::numeric\*100\)\/v_question_count,2\)/);
  assert.match(migration, /where a\.id=p_attempt_id and a\.learner_user_id=v_user/);
  assert.match(learnerExam, /idea_lab_start_education_course_level_exam/);
  assert.match(learnerExam, /idea_lab_submit_education_course_level_exam/);
  assert.doesNotMatch(learnerExam, /correct_index/);
  assert.doesNotMatch(learnerExam, /explanation/);
  assert.match(learnerExam, /addEventListener\("click",\(\)=>applyToLinkedGroup\(apply\)\)/);
});

test("higher level applications require placement or prior level progression", () => {
  assert.match(migration, /Bu darajaga kirish uchun avval darajani aniqlash imtihonidan muvaffaqiyatli o‘ting/);
  assert.match(migration, /v_level_number=1 and v_progress_status is null/);
  assert.match(migration, /status='unlocked'/);
  assert.match(migration, /values \(\s*v_attempt\.course_id,v_next_level_id,v_user,'unlocked','progression'/);
  assert.match(migration, /next_level_id/);
  assert.match(migration, /select a\.id,a\.attempt_no,a\.attempt_purpose,a\.question_set,a\.pass_score[\s\S]+status='in_progress'[\s\S]+for update/);
  assert.match(migration, /g\.status='active' and m\.learner_user_id=v_user and m\.member_status='active'/);
  assert.match(catalogueProgressMigration, /learner_level_status/);
  assert.match(catalogueProgressMigration, /learner_level_entry_method/);
  assert.match(catalogue, /Darajani aniqlash imtihonini topshirish/);
  assert.match(catalogue, /levelEntryGranted/);
  assert.match(catalogue, /Guruhga ariza yuborish/);
  assert.match(catalogue, /group\.assessment_ready/);
  assert.match(catalogue, /Imtihon savollari tayyorlanmoqda/);
  assert.match(catalogue, /education-course-level-exam\.html\?level_id=/);
  assert.match(myGroups, /Daraja yakuniy imtihoni/);
});

test("course level exam pages load and interactive scripts parse without unsafe HTML insertion", () => {
  assert.match(teacherPage, /education-course-level-exam\.css/);
  assert.match(teacherPage, /education-course-studio\\.js\\?v=20270102-admission-actions-1/);
  assert.match(cataloguePage, /education-courses\.js\?v=20270101-level-exam-1/);
  assert.match(examPage, /id="levelExamForm"/);
  assert.match(examPage, /education-course-level-exam\.js\?v=20270101-level-exam-1/);
  for (const script of [teacherStudio, learnerExam, catalogue, myGroups]) {
    assert.doesNotThrow(() => new vm.Script(script));
    assert.doesNotMatch(script, /innerHTML\s*=|insertAdjacentHTML\s*\(/);
  }
});
