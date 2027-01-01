"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("education-group-session.html", "utf8");
const script = fs.readFileSync("assets/education-group-session-plan.js", "utf8");

test("course-group session page exposes exam results only in the teacher branch", () => {
  const studentBranch = script.indexOf('if(session.role!=="teacher")');
  const teacherPanelReveal = script.indexOf('$("teacherAssessmentResultsCard").hidden=false');
  assert.ok(studentBranch >= 0 && teacherPanelReveal > studentBranch);
  assert.match(html, /id="teacherAssessmentResultsCard" hidden/);
  assert.match(script, /idea_lab_list_teacher_education_assessment_results/);
  assert.match(script, /idea_lab_teacher_review_education_assessment/);
  assert.match(script, /O‘quvchilar imtihon natijalari/);
});

test("teacher can inspect answers and confirm a final score with feedback", () => {
  assert.match(script, /Savollar va o‘quvchi javoblarini ko‘rish/);
  assert.match(script, /question_set/);
  assert.match(script, /answer\.answer_index/);
  assert.match(script, /question\.expected_answer/);
  assert.match(script, /p_teacher_score:value/);
  assert.match(script, /p_teacher_feedback:feedbackInput\.value\.trim\(\)/);
  assert.match(script, /await loadAssessmentResults\(\)/);
  assert.match(script, /Yakuniy baho saqlandi/);
});

test("course-group assessment result UI uses safe DOM rendering and valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(script));
  assert.doesNotMatch(script, /innerHTML\s*=|insertAdjacentHTML\s*\(/);
  assert.match(script, /textContent=String\(value\)/);
});
