const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const migration = fs.readFileSync("supabase/migrations/20261230210000_idea_lab_education_session_assessment.sql", "utf8");
const authored = fs.readFileSync("supabase/migrations/20261230250000_idea_lab_teacher_authored_assessment_questions.sql", "utf8");
const guard = fs.readFileSync("supabase/migrations/20261230220000_idea_lab_education_assessment_requires_reinforcement.sql", "utf8");
const attendance = fs.readFileSync("supabase/migrations/20261230230000_idea_lab_education_attendance_and_student_progress.sql", "utf8");
const assessment = fs.readFileSync("supabase/functions/education-lesson-assessment/index.ts", "utf8");
const tutor = fs.readFileSync("supabase/functions/education-ai-tutor/index.ts", "utf8");
const teacherUi = fs.readFileSync("assets/education-teacher-lesson-requests.js", "utf8");
const classroom = fs.readFileSync("assets/education-live-classroom.js", "utf8");
const token = fs.readFileSync("supabase/functions/education-livekit-token/index.ts", "utf8");
const studentCabinet = fs.readFileSync("student-cabinet.html", "utf8");
const studentProgress = fs.readFileSync("assets/education-student-progress.js", "utf8");

test("session lesson plan is teacher-owned and session-scoped", () => {
  assert.match(migration, /idea_lab_save_education_session_plan/);
  assert.match(migration, /s\.teacher_user_id=v_user/);
  assert.match(migration, /assessment_type in \('test','written','oral'\)/);
  assert.match(teacherUi, /idea_lab_save_education_session_plan/);
  assert.match(teacherUi, /addSessionPlanEditor\(card, groupSelected\.session_id, "group"\)/);
  assert.match(teacherUi, /addSessionPlanEditor\(card, session\.session_id, "individual"\)/);
});

test("only enrolled learner can read session plan and submit reinforcement", () => {
  assert.match(migration, /idea_lab_get_my_education_session_plan/);
  assert.match(migration, /p\.learner_user_id=v_user/);
  assert.match(migration, /idea_lab_mark_education_reinforcement_completed/);
  assert.match(guard, /reinforcement_status='completed'/);
  assert.match(assessment, /idea_lab_get_education_assessment_questions_for_service/);
});

test("assessment generation hides answer keys and grading runs server-side", () => {
  assert.match(assessment, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(authored, /assessment_questions jsonb/);
  assert.match(authored, /idea_lab_get_education_assessment_questions_for_service/);
  assert.match(teacherUi, /Ustoz tuzgan imtihon savollari/);
  assert.match(teacherUi, /p_assessment_questions:authoredQuestions/);
  assert.match(assessment, /idea_lab_get_education_assessment_questions_for_service/);
  assert.match(assessment, /const questions = plan.assessment_questions/);
  assert.doesNotMatch(assessment.slice(assessment.indexOf('if (action === "start")'), assessment.indexOf('if (action === "submit")')), /gemini\(/);
  assert.match(assessment, /idea_lab_create_education_assessment_attempt/);
  assert.match(assessment, /idea_lab_get_education_assessment_attempt_for_service/);
  assert.match(assessment, /idea_lab_finalize_education_assessment_attempt/);
  assert.match(assessment, /function publicQuestions/);
  assert.doesNotMatch(assessment.slice(assessment.indexOf("function publicQuestions"), assessment.indexOf("async function gemini")), /correct_index|expected_answer|explanation/);
  assert.match(assessment, /attempt\.assessment_type === "test"/);
  assert.match(assessment, /needsReview/);
});

test("classroom requires AI reinforcement before compulsory exam and records attendance", () => {
  assert.match(token, /idea_lab_mark_education_session_attendance_for_service/);
  assert.doesNotMatch(classroom, /idea_lab_mark_my_education_session_attendance/);
  assert.match(classroom, /idea_lab_mark_education_reinforcement_completed/);
  assert.match(classroom, /education-lesson-assessment/);
  assert.match(classroom, /Suhbatni yakunlash/);
  assert.match(classroom, /Imtihonni topshirish/);
});

test("oral answers can be transcribed without storing audio", () => {
  assert.match(classroom, /SpeechRecognition \|\| window\.webkitSpeechRecognition/);
  assert.match(classroom, /Ovoz audio fayl sifatida saqlanmaydi/);
  assert.match(assessment, /transkripsiya xatolari/);
});

test("learner cabinet exposes saved progress and score history", () => {
  assert.match(studentCabinet, /student-progress-panel/);
  assert.match(studentCabinet, /education-student-progress\.js/);
  assert.match(studentProgress, /idea_lab_list_my_education_learning_progress/);
  assert.match(attendance, /idea_lab_mark_my_education_session_attendance/);
});

test("teacher can view submitted answers and manually confirm or correct assessment scores", () => {
  const reviewMigration = fs.readFileSync("supabase/migrations/20261230260100_idea_lab_teacher_assessment_review.sql", "utf8");
  assert.match(reviewMigration, /idea_lab_list_teacher_education_assessment_results/);
  assert.match(reviewMigration, /a\.teacher_user_id=v_user/);
  assert.match(reviewMigration, /idea_lab_teacher_review_education_assessment/);
  assert.match(reviewMigration, /p_teacher_score/);
  assert.match(reviewMigration, /reviewed_by=v_user/);
  assert.match(teacherUi, /O‘quvchilar imtihon natijalari/);
  assert.match(teacherUi, /Savollar va o‘quvchi javoblarini ko‘rish/);
  assert.match(teacherUi, /idea_lab_teacher_review_education_assessment/);
  assert.match(teacherUi, /Ustoz tasdiqlaydigan yakuniy ball/);
});



test("teacher-only group ranking includes participant progress and ordered results", () => {
  const ranking = fs.readFileSync("supabase/migrations/20261230260200_idea_lab_teacher_group_ranking.sql", "utf8");
  assert.match(ranking, /idea_lab_list_teacher_education_group_ranking/);
  assert.match(ranking, /s\.teacher_user_id=v_user/);
  assert.match(ranking, /education_scheduled_lesson_participants/);
  assert.match(ranking, /row_number\(\) over\(order by/);
  assert.match(ranking, /best_score desc nulls last/);
  assert.match(teacherUi, /Guruh reytingi va rivojlanish jadvali/);
  assert.match(teacherUi, /idea_lab_list_teacher_education_group_ranking/);
  assert.match(teacherUi, /O‘rtacha natija/);
});

test("teacher group progress reports attempt count and first-to-latest score trend", () => {
  const trends = fs.readFileSync("supabase/migrations/20261230260300_idea_lab_teacher_group_progress_trends.sql", "utf8");
  assert.match(trends, /attempt_count/);
  assert.match(trends, /first_score/);
  assert.match(trends, /latest_score/);
  assert.match(trends, /score_change/);
  assert.match(trends, /a\.teacher_user_id=v_user/);
  assert.match(teacherUi, /O‘sish dinamikasi/);
  assert.match(teacherUi, /Urinishlar:/);
});


test("teacher can inspect an individual learner history only across their own lessons", () => {
  const history = fs.readFileSync("supabase/migrations/20261230260400_idea_lab_teacher_learner_history.sql", "utf8");
  assert.match(history, /idea_lab_get_teacher_education_learner_history/);
  assert.match(history, /p\.user_id=v_teacher and p\.role='teacher'/);
  assert.match(history, /s\.teacher_user_id=v_teacher/);
  assert.match(history, /p\.learner_user_id=p_learner_user_id/);
  assert.match(history, /x\.teacher_user_id=v_teacher/);
  assert.match(history, /revoke all on function .* from public, anon/);
  assert.match(teacherUi, /O‘quvchining barcha darslari tarixi/);
  assert.match(teacherUi, /idea_lab_get_teacher_education_learner_history/);
  assert.match(teacherUi, /O‘rtacha eng yaxshi natija/);
});


test("student progress dashboard includes real attempt history and score trend", () => {
  const history = fs.readFileSync("supabase/migrations/20261230260500_idea_lab_student_progress_score_history.sql", "utf8");
  assert.match(history, /idea_lab_list_my_education_learning_progress/);
  assert.match(history, /'attempt_count'/);
  assert.match(history, /'latest_score'/);
  assert.match(history, /'score_history'/);
  assert.match(history, /x\.learner_user_id=v_user/);
  assert.match(history, /x\.teacher_user_id=p\.teacher_user_id/);
  assert.match(history, /revoke all on function .* from public,anon,authenticated/);
  assert.match(studentProgress, /buildProgressOverview/);
  assert.match(studentProgress, /Imtihon natijalari dinamikasi/);
  assert.match(studentProgress, /Imtihon urinishlari/);
  assert.match(studentProgress, /score_history/);
});


test("student progress advisor uses authenticated learner-owned data and teacher feedback", () => {
  const advisor = fs.readFileSync("supabase/functions/education-student-progress-advisor/index.ts", "utf8");
  const feedbackMigration = fs.readFileSync("supabase/migrations/20261230260600_idea_lab_student_teacher_feedback.sql", "utf8");
  assert.match(advisor, /idea_lab_list_my_education_learning_progress/);
  assert.match(advisor, /auth\.getUser/);
  assert.match(advisor, /GEMINI_API_KEY/);
  assert.match(advisor, /Do not invent student data or exams/);
  assert.match(advisor, /Imtihon savollari, javob variantlari yoki ballarni o‘zing yaratma/);
  assert.match(feedbackMigration, /teacher_feedback/);
  assert.match(studentProgress, /AI shaxsiy o‘quv tavsiyalari/);
  assert.match(studentProgress, /Ustozning fikr-mulohazasi/);
  assert.match(studentProgress, /education-student-progress-advisor/);
});

test("teacher learner insights stay within the teacher-owned learner history", () => {
  const insights = fs.readFileSync("supabase/functions/education-teacher-learner-insights/index.ts", "utf8");
  const history = fs.readFileSync("supabase/migrations/20261230260700_idea_lab_teacher_learner_topic_insights.sql", "utf8");
  assert.match(insights, /idea_lab_get_teacher_education_learner_history/);
  assert.match(insights, /auth\.getUser/);
  assert.match(insights, /p_learner_user_id/);
  assert.match(insights, /Do not invent evidence, grades, or exam questions/);
  assert.match(history, /sp\.topic/);
  assert.match(history, /latest_teacher_feedback/);
  assert.match(history, /s\.teacher_user_id=v_teacher/);
  assert.match(history, /p\.learner_user_id=p_learner_user_id/);
  assert.match(teacherUi, /AI o‘zlashtirish tahlili/);
  assert.match(teacherUi, /education-teacher-learner-insights/);
  assert.match(teacherUi, /Keyingi dars uchun yo‘nalish/);
});

test("teacher-approved individual learning plans are scoped and visible to the assigned learner", () => {
  const plans = fs.readFileSync("supabase/migrations/20261230260800_idea_lab_teacher_approved_individual_learning_plans.sql", "utf8");
  assert.match(plans, /education_individual_learning_plans/);
  assert.match(plans, /idea_lab_teacher_assign_individual_learning_plan/);
  assert.match(plans, /s\.teacher_user_id=v_teacher/);
  assert.match(plans, /p\.learner_user_id=p_learner_user_id/);
  assert.match(plans, /s\.learner_user_id=p_learner_user_id/);
  assert.match(plans, /idea_lab_list_my_education_individual_learning_plans/);
  assert.match(plans, /where p\.learner_user_id=v_user/);
  assert.match(plans, /idea_lab_complete_my_education_individual_learning_plan/);
  assert.match(plans, /revoke all on table idea_app\.education_individual_learning_plans from public,anon,authenticated/);
  assert.match(teacherUi, /Ustoz tasdiqlaydigan qo‘shimcha dars rejasi/);
  assert.match(teacherUi, /idea_lab_teacher_assign_individual_learning_plan/);
  assert.match(teacherUi, /Tasdiqlash va o‘quvchiga yuborish/);
  assert.match(studentProgress, /Ustoz yuborgan qo‘shimcha dars rejalari/);
  assert.match(studentProgress, /idea_lab_list_my_education_individual_learning_plans/);
  assert.match(studentProgress, /idea_lab_submit_my_education_individual_learning_plan/);
});

test("student learning timeline combines lessons, exam attempts, individual plans and teacher reviews chronologically", () => {
  assert.match(studentProgress, /buildLearningTimeline/);
  assert.match(studentProgress, /Yagona o‘quv rivojlanish tarixi/);
  assert.match(studentProgress, /O‘quvchi hisobot yubordi/);
  assert.match(studentProgress, /Ustoz ishni tasdiqladi/);
  assert.match(studentProgress, /Imtihon natijasi:/);
  assert.match(studentProgress, /events\.sort\(\(a,b\)=>new Date\(b\.when\)-new Date\(a\.when\)\)/);
  assert.match(studentProgress, /Promise\.all\(\[/);
  assert.match(studentProgress, /idea_lab_list_my_education_individual_learning_plans/);
});

test("learner submits a work report and teacher can approve or request revision", () => {
  const reports = fs.readFileSync("supabase/migrations/20261230260900_idea_lab_learning_plan_reports_and_teacher_review.sql", "utf8");
  assert.match(reports, /idea_lab_submit_my_education_individual_learning_plan/);
  assert.match(reports, /learner_user_id=v_user/);
  assert.match(reports, /status='submitted'/);
  assert.match(reports, /idea_lab_list_teacher_individual_learning_plan_reports/);
  assert.match(reports, /p\.teacher_user_id=v_teacher/);
  assert.match(reports, /idea_lab_teacher_review_individual_learning_plan/);
  assert.match(reports, /status=p_decision/);
  assert.match(reports, /revision_requested/);
  assert.match(reports, /learner_report/);
  assert.match(reports, /teacher_feedback/);
  assert.match(studentProgress, /Hisobotni ustozga yuborish/);
  assert.match(studentProgress, /idea_lab_submit_my_education_individual_learning_plan/);
  assert.match(studentProgress, /Ustoz tuzatish so‘radi/);
  assert.match(studentProgress, /Hisobot yuborilgan:/);
  assert.match(studentProgress, /Ustoz ko‘rib chiqqan:/);
  assert.match(teacherUi, /Oxirgi ko‘rib chiqish:/);
  assert.match(teacherUi, /plan\.learner_submitted_at/);
  assert.match(teacherUi, /Qo‘shimcha dars hisobotlari/);
  assert.match(teacherUi, /Ishni tasdiqlash/);
  assert.match(teacherUi, /Tuzatish so‘rash/);
  assert.match(teacherUi, /idea_lab_teacher_review_individual_learning_plan/);
});
