const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const tutor = fs.readFileSync("supabase/functions/education-ai-tutor/index.ts", "utf8");
const classroom = fs.readFileSync("assets/education-live-classroom.js", "utf8");
const token = fs.readFileSync("supabase/functions/education-livekit-token/index.ts", "utf8");

test("AI tutor is JWT protected and verifies the learner's own scheduled lesson", () => {
  assert.match(tutor, /Authorization/);
  assert.match(tutor, /auth\.getUser\(accessToken\)/);
  assert.match(tutor, /idea_lab_get_my_education_session_plan/);
  assert.match(tutor, /planResult\.error \|\| !planResult\.data/);
  assert.match(tutor, /planResult\.data\.topic/);
});

test("AI tutor validates bounded conversation history and question size", () => {
  assert.match(tutor, /value\.length > 10/);
  assert.match(tutor, /row\.content\.length > 1200/);
  assert.match(tutor, /question\.length > 1200/);
  assert.match(tutor, /history\[history\.length - 1\]\.role !== "user"/);
});

test("AI tutor teaches conversationally and never assigns an exam grade", () => {
  assert.match(tutor, /bitta aniq savol ber va javobini kut/);
  assert.match(tutor, /Hech qanday ball yoki rasmiy baho chiqarmagin/);
  assert.match(tutor, /lessonTitle/);
  assert.match(tutor, /dars mavzusi va dars rejasi\/amaliy topshiriqlari/);
  assert.match(tutor, /Ma’ruza matni yoki fayl kiritilishi shart emas/);
  assert.match(tutor, /Ixtiyoriy qo‘shimcha ma’ruza materiali/);
  assert.doesNotMatch(tutor, /service_role|localStorage|window\./i);
});

test("student receives the AI tutoring stage only after teacher ends the live lesson", () => {
  assert.match(classroom, /event\?\.type === "lesson-ended" && activeRole === "student"/);
  assert.match(classroom, /Dars yakunlandi\. Endi mavzuni AI bilan mustahkamlaymiz\./);
  assert.match(classroom, /if \(currentLessonTitle\) openAiTutor\(\)/);
  assert.match(classroom, /client\.functions\.invoke\("education-ai-tutor"/);
  assert.match(token, /lessonTitle,/);
});
