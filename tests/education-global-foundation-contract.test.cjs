const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const docPath = path.join(__dirname, "..", "docs", "IDEA-LAB-GLOBAL-EDUCATION-FOUNDATION.md");
const architecture = fs.readFileSync(docPath, "utf8");

test("IDEA LAB Global foundation records the approved product decisions", () => {
  assert.match(architecture, /free introductory video/i);
  assert.match(architecture, /bookable free live trial/i);
  assert.match(architecture, /Teachers can create groups; learners can also create study groups/i);
  assert.match(architecture, /request withdrawal/i);
});

test("foundation defines secure booking, ledger and payout boundaries", () => {
  assert.match(architecture, /immutable double-entry journal/i);
  assert.match(architecture, /idempotency key/i);
  assert.match(architecture, /single transaction/i);
  assert.match(architecture, /Never accept a client-supplied balance/i);
  assert.match(architecture, /payout_requests/i);
  assert.match(architecture, /No service-role key is shipped to the browser/i);
});

test("foundation keeps AI formative and separates private data", () => {
  assert.match(architecture, /AI-generated formative feedback/i);
  assert.match(architecture, /Teacher dashboards receive appropriate learning summaries/i);
  assert.match(architecture, /All private tables use RLS/i);
  assert.match(architecture, /No staging or production database migration/i);
});

test("foundation includes global timezone and localization contracts", () => {
  assert.match(architecture, /IANA timezone/i);
  assert.match(architecture, /Store locale \(BCP 47\)/i);
  assert.match(architecture, /Use UTC timestamps/i);
});

const directoryPage = fs.readFileSync(path.join(__dirname, "..", "education-teachers.html"), "utf8");
const teacherProfilePage = fs.readFileSync(path.join(__dirname, "..", "education-teacher.html"), "utf8");
const teacherProfileScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-public-detail.js"), "utf8");
const teacherCabinet = fs.readFileSync(path.join(__dirname, "..", "teacher-cabinet.html"), "utf8");
const teacherFreeTrialScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-free-trials.js"), "utf8");
const studentCabinet = fs.readFileSync(path.join(__dirname, "..", "student-cabinet.html"), "utf8");
const studentFreeTrialScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-student-free-trials.js"), "utf8");
const teacherIntroMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261210210000_idea_lab_education_teacher_intro_video.sql"), "utf8");
const teacherIntroRestoreMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261218100000_idea_lab_education_restore_teacher_intro_moderation.sql"), "utf8");
const teacherIntroScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-intro-video.js"), "utf8");
const teacherIntroModerationScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-intro-moderation.js"), "utf8");
const trialMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261210203000_idea_lab_education_free_trial_scheduling.sql"), "utf8");
const trialRebookingMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261230160000_expire_past_free_trials_before_rebooking.sql"), "utf8");
const studentRequestsScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-student-lesson-requests.js"), "utf8");
const teacherRequestsScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-lesson-requests.js"), "utf8");
const directoryScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-directory.js"), "utf8");
const directoryMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261210190000_idea_lab_education_public_teacher_directory.sql"), "utf8");
const educationLanding = fs.readFileSync(path.join(__dirname, "..", "education.html"), "utf8");

test("public teacher directory is discoverable and uses the narrow published-only RPC", () => {
  assert.match(educationLanding, /education-teachers\.html/);
  assert.match(directoryPage, /teacherFilters/);
  assert.match(directoryPage, /education-teacher-directory\.js/);
  assert.match(directoryScript, /idea_lab_list_public_education_teachers/);
  assert.match(directoryScript, /p_limit: PAGE_SIZE/);
  assert.match(directoryScript, /education-teacher\.html\?id=/);
  assert.match(directoryMigration, /security definer/i);
  assert.match(directoryMigration, /set search_path = ''/i);
  assert.match(directoryMigration, /l\.status = 'published'/);
  assert.match(directoryMigration, /l\.published_at is not null/);
});

test("public teacher directory does not expose private identity or fake trust signals", () => {
  assert.doesNotMatch(directoryMigration, /email|phone|user_id.*jsonb_build_object/i);
  assert.doesNotMatch(directoryScript, /service_role|access_token|refresh_token/i);
  assert.match(directoryPage, /shaxsi tekshirilgan, ochiq profili moderator tomonidan tasdiqlangan/);
  assert.match(directoryPage, /Reyting va sharhlar faqat tasdiqlangan darslarda qatnashish/);
  assert.match(directoryMigration, /no internal owner ID or private workflow data/i);
});

test("directory bounds input and paginates without fabricating teachers", () => {
  assert.match(directoryMigration, /p_limit < 1 or p_limit > 48/);
  assert.match(directoryMigration, /p_offset < 0 or p_offset > 10000/);
  assert.match(directoryMigration, /char_length\(v_search\) > 80/);
  assert.match(directoryScript, /Bu qidiruv bo‘yicha hozircha ochiq katalogga kiritilgan o‘qituvchi topilmadi/);
  assert.match(directoryScript, /teachers\.forEach/);
});

test("teacher directory database fixture covers verified publication and private-field isolation", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-teacher-directory.integration.sql"), "utf8");
  assert.match(integration, /Public Mathematics Teacher/);
  assert.match(integration, /Unverified Physics Teacher/);
  assert.match(integration, /No Published Lesson Teacher/);
  assert.match(integration, /Private owner\/contact data leaked/);
  assert.match(integration, /pagination metadata is inconsistent/);
});

test("public teacher detail page uses only the safe profile RPC", () => {
  assert.match(teacherProfilePage, /education-teacher-public-detail\.js/);
  assert.match(teacherProfilePage, /teacherProfile/);
  assert.match(teacherProfileScript, /idea_lab_get_public_education_teacher/);
  assert.match(teacherProfileScript, /p_teacher_public_id: teacherId/);
  assert.match(teacherProfilePage, /Tekshiruvdan o‘tgan profil/);
  assert.match(directoryMigration, /idea_lab_get_public_education_teacher/);
  assert.match(directoryMigration, /p.teacher_verified = true/);
  assert.match(directoryMigration, /p.teacher_consent_at is not null/);
  assert.match(directoryMigration, /l.status = 'published'/);
  assert.doesNotMatch(teacherProfileScript, /service_role|access_token|refresh_token/i);
});

test("free trial scheduling keeps public wrappers invoker-only and internal routines narrow", () => {
  assert.match(trialMigration, /create table if not exists idea_app\.education_free_trial_slots/);
  assert.match(trialMigration, /create table if not exists idea_app\.education_free_trial_bookings/);
  assert.match(trialMigration, /enable row level security/);
  assert.match(trialMigration, /idea_private\.book_education_free_trial/);
  assert.match(trialMigration, /pg_advisory_xact_lock/);
  assert.match(trialMigration, /education_free_trial_bookings_active_slot_uidx/);
  assert.match(trialMigration, /education_free_trial_bookings_active_pair_uidx/);
  assert.match(trialMigration, /grant execute on function public\.idea_lab_book_education_free_trial\(uuid\)\s+to authenticated/i);
  assert.match(trialMigration, /security invoker/i);
  assert.doesNotMatch(trialMigration, /service_role|access_token|refresh_token/i);
});

test("free trial booking serializes against concurrent teacher slot creation", () => {
  const bookingRoutine = trialMigration
    .split("create or replace function idea_private.book_education_free_trial(")[1]
    .split("create or replace function idea_private.cancel_my_education_free_trial_booking(")[0];
  assert.match(bookingRoutine,
    /select s\.teacher_user_id[\s\S]*?for update;[\s\S]*?pg_advisory_xact_lock\(hashtextextended\(v_teacher_id::text,0\)\);[\s\S]*?insert into idea_app\.education_free_trial_bookings/i);
});

test("teacher cabinet can open, view and cancel date-specific free trial slots", () => {
  assert.match(teacherCabinet, /free-trial-panel/);
  assert.match(teacherCabinet, /free-trial-start/);
  assert.match(teacherCabinet, /education-teacher-free-trials\.js/);
  assert.match(teacherFreeTrialScript, /idea_lab_create_my_education_free_trial_slot/);
  assert.match(teacherFreeTrialScript, /idea_lab_get_my_education_free_trial_slots/);
  assert.match(teacherFreeTrialScript, /idea_lab_cancel_my_education_free_trial_slot/);
  assert.match(teacherFreeTrialScript, /resolvedOptions\(\)\.timeZone/);
  assert.doesNotMatch(teacherFreeTrialScript, /service_role|access_token|refresh_token/i);
});

test("public teacher profile supports authenticated learner booking without exposing contacts", () => {
  assert.match(teacherProfilePage, /trialSection/);
  assert.match(teacherProfilePage, /idea-auth\.js/);
  assert.match(teacherProfileScript, /idea_lab_list_public_education_free_trial_slots/);
  assert.match(teacherProfileScript, /idea_lab_get_my_education_roles/);
  assert.match(teacherProfileScript, /idea_lab_book_education_free_trial/);
  assert.match(teacherProfileScript, /auth\.getSession\(\)/);
  assert.match(teacherProfileScript, /education-role\.html/);
  assert.doesNotMatch(teacherProfileScript, /service_role|access_token|refresh_token|phone|email/i);
});

test("free trial integration fixture covers double-booking, cancellation and timezone validation", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-free-trial-scheduling.integration.sql"), "utf8");
  assert.match(integration, /Overlapping teacher trial slots were accepted/);
  assert.match(integration, /Invalid IANA timezone was accepted/);
  assert.match(integration, /Same student booked multiple active trials with the same teacher/);
  assert.match(integration, /Non-participant cancellation unexpectedly succeeded/);
  assert.match(integration, /Cancelled future trial did not reopen its slot/);
});

test("expired free trials release the learner-teacher pair only after their end time", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-free-trial-scheduling.integration.sql"), "utf8");
  assert.match(trialRebookingMigration, /existing_slot\.ends_at>now\(\)/);
  assert.match(trialRebookingMigration, /existing_slot\.ends_at<=now\(\)/);
  assert.match(trialRebookingMigration, /status='expired'/);
  assert.match(trialRebookingMigration, /education_free_trial_bookings_status_check/);
  assert.match(integration, /Expired trial did not release teacher\/learner pair/);
  assert.match(integration, /Learner booking history did not retain expired trial history/);
  assert.match(studentRequestsScript, /booking\.status === "expired" \? "Vaqti o‘tgan"/);
  assert.match(teacherRequestsScript, /slot\.booking_status === "booked" \|\| slot\.booking_status === "expired"/);
});

test("student cabinet displays only the authenticated learner's free trial history", () => {
  assert.match(studentCabinet, /student-free-trials-panel/);
  assert.match(studentCabinet, /education-student-free-trials\.js/);
  assert.match(studentFreeTrialScript, /idea_lab_get_my_education_free_trial_bookings/);
  assert.match(studentFreeTrialScript, /idea_lab_cancel_my_education_free_trial_booking/);
  assert.match(trialMigration, /idea_private\.get_my_education_free_trial_bookings/);
  assert.match(trialMigration, /public\.idea_lab_get_my_education_free_trial_bookings/);
  assert.doesNotMatch(studentFreeTrialScript, /service_role|access_token|refresh_token|phone|email/i);
});

test("learner booking history integration fixture checks owner isolation and cancellation state", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-free-trial-scheduling.integration.sql"), "utf8");
  assert.match(integration, /Learner booking history did not return their own booked trial/);
  assert.match(integration, /Learner booking history exposed another learner booking/);
  assert.match(integration, /Learner booking history did not retain cancellation state/);
});

test("teacher intro video submission is allowlisted and requires moderator approval", () => {
  assert.match(teacherIntroMigration, /provider in \('youtube','vimeo'\)/);
  assert.match(teacherIntroMigration, /regexp_match/);
  assert.match(teacherIntroMigration, /public\.user_roles/);
  assert.match(teacherIntroMigration, /status='approved'/);
  assert.match(teacherIntroRestoreMigration, /status in \('pending','approved','rejected','archived'\)/);
  assert.match(teacherIntroRestoreMigration, /m\.status='approved'/);
  assert.match(teacherIntroMigration, /m\.status='approved'/);
  assert.match(teacherIntroMigration, /www\.youtube-nocookie\.com\/embed/);
  assert.match(teacherIntroMigration, /player\.vimeo\.com\/video/);
  assert.match(teacherIntroMigration, /revoke all on table idea_app\.education_teacher_intro_media/);
  assert.doesNotMatch(teacherIntroMigration, /service_role|access_token|refresh_token/i);
});

test("teacher cabinet submits intro video and moderator queue can approve or reject", () => {
  assert.match(teacherCabinet, /teacher-intro-video-panel/);
  assert.match(teacherCabinet, /intro-video-moderation-list/);
  assert.match(teacherCabinet, /education-teacher-intro-video\.js/);
  assert.match(teacherCabinet, /education-teacher-intro-moderation\.js/);
  assert.match(teacherIntroScript, /idea_lab_submit_my_education_teacher_intro_video/);
  assert.match(teacherIntroScript, /idea_lab_archive_my_education_teacher_intro_video/);
  assert.match(teacherIntroModerationScript, /idea_lab_list_pending_education_teacher_intro_videos/);
  assert.match(teacherIntroModerationScript, /idea_lab_review_education_teacher_intro_video/);
  assert.doesNotMatch(teacherIntroScript, /service_role|access_token|refresh_token/i);
});

test("public teacher profile embeds only an approved allowlisted intro video", () => {
  assert.match(teacherProfilePage, /introVideoSection/);
  assert.match(teacherProfileScript, /idea_lab_get_public_education_teacher_intro_video/);
  assert.match(teacherProfileScript, /www\.youtube-nocookie\.com/);
  assert.match(teacherProfileScript, /player\.vimeo\.com/);
  assert.match(teacherIntroRestoreMigration, /m\.status='approved'/);
  assert.doesNotMatch(teacherProfileScript, /service_role|access_token|refresh_token|phone|email/i);
});

test("teacher intro video integration fixture enforces moderator approval, consent and public visibility", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-teacher-intro-video.integration.sql"), "utf8");
  assert.match(integration, /Unapproved video host was accepted/);
  assert.match(integration, /No consent video/);
  assert.match(integration, /submitted as pending/);
  assert.match(integration, /Pending intro video must not be publicly visible/);
  assert.match(integration, /missing from the moderator queue/);
  assert.match(integration, /Moderator-approved YouTube video was not exposed through safe embed projection/);
  assert.match(teacherIntroRestoreMigration, /drop trigger if exists education_teacher_intro_video_auto_approve/);
  assert.match(teacherIntroRestoreMigration, /where status='auto_approved'/);
  assert.match(teacherIntroRestoreMigration, /m.status='approved'/);
});

test("education trial and intro-video actions recover from network failures", () => {
  assert.match(teacherFreeTrialScript, /catch \(_\) \{[\s\S]*?cancel\.disabled = false;[\s\S]*?Internetni tekshirib, qayta urinib ko‘ring/);
  assert.match(teacherFreeTrialScript, /async function loadSlots\(\)[\s\S]*?catch \(_\) \{[\s\S]*?tarmoq xatosi yuz berdi/);
  assert.match(studentFreeTrialScript, /async function loadBookings\(client\)[\s\S]*?catch \(_\) \{[\s\S]*?Ma’lumot vaqtincha mavjud emas/);
  assert.match(studentFreeTrialScript, /cancel\.disabled = false;[\s\S]*?Internetni tekshirib, qayta urinib ko‘ring/);
  assert.match(teacherIntroScript, /async function load\(\)[\s\S]*?catch \(_\) \{[\s\S]*?Tarmoq xatosi sabab ma’lumot vaqtincha ko‘rinmayapti/);
  assert.match(teacherIntroModerationScript, /async function loadQueue\(\)[\s\S]*?catch \(_\) \{[\s\S]*?showRetry\("Server bilan bog‘lanib bo‘lmadi/);
  assert.match(teacherIntroModerationScript, /catch \(_\) \{[\s\S]*?approve\.disabled = false;[\s\S]*?Internetni tekshirib, qayta urinib ko‘ring/);
  assert.match(teacherIntroModerationScript, /catch \(_\) \{[\s\S]*?reject\.disabled = false;[\s\S]*?Internetni tekshirib, qayta urinib ko‘ring/);
});
