"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("student and teacher cabinets load the shared messaging UI before request controllers", () => {
  const student = read("student-cabinet.html");
  const teacher = read("teacher-cabinet.html");
  assert.ok(student.indexOf('src="assets/education-messaging.js"') < student.indexOf('src="assets/education-student-lesson-requests.js"'));
  assert.ok(teacher.indexOf('src="assets/education-messaging.js"') < teacher.indexOf('src="assets/education-teacher-lesson-requests.js"'));
  assert.ok(read("assets/education-student-lesson-requests.js").includes('IDEALAB_EDUCATION_CHAT.attach(card, client, {...request, role:"student"});'));
  assert.ok(read("assets/education-teacher-lesson-requests.js").includes('IDEALAB_EDUCATION_CHAT.attach(card, client, {...request, role:"teacher"});'));
});

test("messaging UI uses participant-scoped RPCs, read receipts, and safe text rendering", () => {
  const chat = read("assets/education-messaging.js");
  assert.match(chat, /idea_lab_list_education_lesson_messages/);
  assert.match(chat, /idea_lab_send_education_lesson_message/);
  assert.match(chat, /idea_lab_mark_education_lesson_messages_read/);
  assert.match(chat, /input\.maxLength = 2000/);
  assert.match(chat, /message\.read_at/);
  assert.match(chat, /· O‘qildi/);
  assert.match(chat, /textContent/);
  assert.doesNotMatch(chat, /innerHTML|insertAdjacentHTML|document\.write/);
  assert.match(chat, /const readOnly = isTrialBooking \? request\.status !== "booked"/);
  assert.match(chat, /!\["pending","accepted"\]\.includes\(request\.status\)/);
  assert.match(chat, /window\.setInterval\(\(\) => \{/);
  assert.match(chat, /}, 5000\)/);
});

test("live classroom loads the existing private lesson chat and refreshes it while open", () => {
  const page = read("education-classroom.html");
  const classroom = read("assets/education-live-classroom.js");
  assert.ok(page.indexOf('src="assets/education-messaging.js"') < page.indexOf('src="assets/education-live-classroom.js"'));
  assert.match(page, /id="liveLessonChat"/);
  assert.match(classroom, /data\.requestId/);
  assert.match(classroom, /IDEALAB_EDUCATION_CHAT\?\.attach/);
  assert.match(classroom, /request_id: data\.requestId/);
  assert.match(classroom, /Bu dars hozircha yozishma so‘roviga bog‘lanmagan/);
});

test("messaging migration enforces private participant-only RPC access and keeps wallet/payment separate", () => {
  const sql = read("supabase/migrations/20261217100000_idea_lab_education_private_messaging.sql");
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /force row level security/i);
  assert.match(sql, /revoke all on table idea_app\.education_lesson_messages from public,anon,authenticated/i);
  assert.match(sql, /v_user in \(r\.teacher_user_id,r\.learner_user_id\)/);
  assert.match(sql, /v_request\.status not in \('pending','accepted'\)/);
  assert.match(sql, /char_length\(btrim\(p_body\)\) not between 1 and 2000/);
  assert.match(sql, /v_recent_count>=20/);
  assert.match(sql, /m\.sender_user_id<>v_user and m\.read_at is null/);
  assert.match(sql, /revoke all on function public\.idea_lab_list_my_education_message_notifications\(\) from public,anon,authenticated/i);
  assert.doesNotMatch(sql, /wallet|idea_coin|livekit|phone|email/i);
});

test("messaging integration covers anonymous, unrelated-user, read-receipt, and declined-request boundaries", () => {
  const sql = read("tests/education-messaging.integration.sql");
  assert.match(sql, /Anonymous messaging unexpectedly succeeded/);
  assert.match(sql, /Unrelated learner read another conversation/);
  assert.match(sql, /Unrelated learner sent a message/);
  assert.match(sql, /Sender must not mark their own message as read/);
  assert.match(sql, /Teacher must mark the learner message as read/);
  assert.match(sql, /Declined request accepted a new message/);
  assert.match(sql, /rollback;/i);
});

test("teacher and learner cabinets show a refreshed, participant-scoped unread message count", () => {
  const student = read("student-cabinet.html");
  const teacher = read("teacher-cabinet.html");
  const adapter = read("assets/idea-data.js");
  const badge = read("assets/education-message-notifications.js");
  const migration = read("supabase/migrations/20261217110000_idea_lab_education_unread_message_count.sql");
  const integration = read("tests/education-messaging.integration.sql");
  assert.ok(student.includes("data-education-messages-nav"));
  assert.ok(teacher.includes("data-education-messages-nav"));
  assert.ok(student.includes('assets/education-message-notifications.js'));
  assert.ok(teacher.includes('assets/education-message-notifications.js'));
  assert.ok(adapter.includes("countMyEducationUnreadMessages()"));
  assert.ok(badge.includes("countMyEducationUnreadMessages()"));
  assert.ok(badge.includes("setInterval"));
  assert.ok(badge.includes("idea:education-messages-read"));
  assert.match(migration, /security definer/i);
  assert.ok(migration.includes("revoke all on function public.idea_lab_count_my_education_unread_messages() from public,anon,authenticated"));
  assert.ok(integration.includes("Teacher unread count must include the incoming learner message"));
  assert.ok(integration.includes("Learner unread count must include the teacher reply"));
});

test("notifications centre loads participant-scoped Education message alerts", () => {
  const adapter = read("assets/idea-data.js");
  const page = read("notifications.html");
  const migration = read("supabase/migrations/20261217100000_idea_lab_education_private_messaging.sql");
  assert.match(adapter, /listMyEducationMessageNotifications\(\)/);
  assert.match(adapter, /markEducationLessonMessagesRead\(requestId\)/);
  assert.match(page, /educationMessageNotifications/);
  assert.match(page, /listMyEducationMessageNotifications\(\)/);
  assert.match(page, /markEducationLessonMessagesRead\(item\.request_id\)/);
  assert.match(page, /markEducationTrialMessagesRead\(item\.booking_id\)/);
  assert.match(page, /education-classroom\.html\?sessionId=/);
  assert.match(adapter, /markEducationTrialMessagesRead\(bookingId\)/);
  assert.match(page, /sender_display_name/);
  assert.match(migration, /idea_lab_list_my_education_message_notifications/);
  assert.match(migration, /revoke all on function public\.idea_lab_list_my_education_message_notifications\(\) from public,anon,authenticated/i);
  assert.match(migration, /m\.sender_user_id<>v_user/);
});


test("free-trial messages share the cabinet unread badge and notification centre", () => {
  const migration = read("supabase/migrations/20261230180000_idea_lab_education_unified_message_notifications.sql");
  const page = read("notifications.html");
  const teacher = read("teacher-cabinet.html");
  const workflow = read(".github/workflows/tests.yml");
  const integration = read("tests/education-free-trial-scheduling.integration.sql");
  assert.match(migration, /idea_app\.education_free_trial_messages/);
  assert.match(migration, /idea_app\.education_free_trial_bookings/);
  assert.match(migration, /'booking_id',b\.id/);
  assert.match(migration, /'conversation_type','free_trial'/);
  assert.match(migration, /idea_lab_count_my_education_unread_messages/);
  assert.match(page, /markEducationTrialMessagesRead\(item\.booking_id\)/);
  assert.match(teacher, /notifications\.html#educationMessageNotifications/);
  assert.match(workflow, /20261230180000_idea_lab_education_unified_message_notifications\.sql/);
  assert.match(integration, /Teacher unread count must include the incoming free-trial message/);
  assert.match(integration, /Learner unread count must include teacher free-trial reply/);
});
test("free-trial classroom uses booking-scoped private chat RPCs", () => {
  const chat = read("assets/education-messaging.js");
  const classroom = read("assets/education-live-classroom.js");
  const token = read("supabase/functions/education-livekit-token/index.ts");
  const migration = read("supabase/migrations/20261230170000_idea_lab_education_free_trial_messaging.sql");
  assert.match(chat, /idea_lab_list_education_trial_messages/);
  assert.match(chat, /idea_lab_send_education_trial_message/);
  assert.match(chat, /idea_lab_mark_education_trial_messages_read/);
  assert.match(classroom, /data\.bookingId/);
  assert.match(classroom, /booking_id: data\.bookingId/);
  assert.match(token, /bookingId: trialBookingId/);
  assert.match(migration, /force row level security/i);
  assert.match(migration, /v_user in \(b\.teacher_user_id,b\.learner_user_id\)/);
  assert.match(migration, /v_booking\.status<>'booked'/);
  assert.match(migration, /char_length\(btrim\(p_body\)\) not between 1 and 2000/);
  assert.match(migration, /v_recent_count>=20/);
  assert.doesNotMatch(migration, /wallet|idea_coin|phone|email/i);
});
