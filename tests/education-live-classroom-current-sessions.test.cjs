"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const gateway = fs.readFileSync(path.join(root, "supabase/functions/education-livekit-token/index.ts"), "utf8");
const classroom = fs.readFileSync(path.join(root, "assets/education-live-classroom.js"), "utf8");
const page = fs.readFileSync(path.join(root, "education-classroom.html"), "utf8");
const teacherRequests = fs.readFileSync(path.join(root, "assets/education-teacher-lesson-requests.js"), "utf8");
const studentRequests = fs.readFileSync(path.join(root, "assets/education-student-lesson-requests.js"), "utf8");
const config = fs.readFileSync(path.join(root, "supabase/config.toml"), "utf8");

test("LiveKit gateway authenticates the caller and uses the current owner-scoped lesson RPCs", () => {
  assert.match(config, /\[functions\.education-livekit-token\][\s\S]*?verify_jwt = false/);
  assert.match(gateway, /supabase\.auth\.getUser\(accessToken\)/);
  assert.match(gateway, /rpc\("idea_lab_list_my_education_lesson_requests"\)/);
  assert.match(gateway, /rpc\("idea_lab_list_teacher_education_lesson_requests"\)/);
  assert.match(gateway, /scheduled_session\?\.session_id === sessionId/);
  assert.match(gateway, /requestId: conversationRequest\?\.request_id \|\| null/);
  assert.match(gateway, /requestStatus: conversationRequest\?\.status \|\| null/);
  assert.doesNotMatch(gateway, /from\("education_lesson_sessions"\)|education_sessions|education_session_enrollments/);
});

test("only the teacher or learner returned by their own scoped RPC can obtain a token", () => {
  assert.match(gateway, /studentRows\.find/);
  assert.match(gateway, /teacherRows\.find/);
  assert.match(gateway, /scheduledSession\.status !== "scheduled"/);
  assert.match(gateway, /idea_lab_get_my_education_teacher_verification_status/);
  assert.match(gateway, /verificationStatus !== "verified"/);
});

test("ordinary scheduled lesson rooms are not blocked by an extra time window while tokens remain short lived", () => {
  const cohortStart = gateway.indexOf("// New course cohorts use the same scheduled lesson ID");
  assert.ok(cohortStart > 0, "cohort resolution should be an isolated branch");
  const ordinarySessionPath = gateway.slice(0, cohortStart);
  const forbiddenWindowChecks = ["isInsideSessionWindow", "startsAt - 15", "endsAt + 15", "15 daqiqa oldin"];
  assert.equal(forbiddenWindowChecks.some((text) => ordinarySessionPath.includes(text)), false);
  const cohortPath = gateway.slice(cohortStart);
  assert.ok(cohortPath.includes("now < startsAt - 15 * 60 * 1000"));
  assert.ok(cohortPath.includes("now > endsAt + 30 * 60 * 1000"));
  assert.ok(gateway.includes('scheduledSession.status !== "scheduled"'));
  assert.ok(gateway.includes('ttl: "10m"'));
});

test("LiveKit credentials never appear in browser assets and identities contain no personal data", () => {
  assert.match(gateway, /Deno\.env\.get\("LIVEKIT_API_SECRET"\)/);
  assert.match(gateway, /crypto\.subtle\.importKey/);
  assert.match(gateway, /identity: await createParticipantIdentity/);
  assert.ok(gateway.includes("name: String(authData.user.user_metadata?.full_name"));
  assert.doesNotMatch(classroom, /LIVEKIT_API_SECRET|LIVEKIT_API_KEY/);
});

test("teacher and student request cards link to the same scheduled session room", () => {
  assert.match(teacherRequests, /education-classroom\.html\?sessionId=/);
  assert.match(studentRequests, /education-classroom\.html\?sessionId=/);
  assert.match(teacherRequests, /session\.session_id/);
  assert.match(studentRequests, /session\.session_id/);
});

test("classroom uses the protected token function and grants teacher-only media controls", () => {
  assert.match(classroom, /functions\.invoke\("education-livekit-token"/);
  assert.match(classroom, /mountLessonChat\(client, data\)/);
  assert.match(classroom, /IDEALAB_EDUCATION_CHAT\?\.attach/);
  assert.match(page, /assets\/education-messaging\.js/);
  assert.match(page, /id="liveLessonChat"/);
  assert.match(classroom, /activeRole = data\.role/);
  assert.match(classroom, /activeRole === "teacher"/);
  assert.match(classroom, /activeRole !== "teacher"/);
  assert.match(gateway, /canPublish: role === "teacher"/);
  assert.match(gateway, /canPublishData: role === "teacher"/);
  assert.match(gateway, /canSubscribe: true/);
  assert.doesNotMatch(gateway, /canPublishSources/);
});

test("classroom handles remote tracks, reconnects, disconnects and validates session ids", () => {
  assert.match(classroom, /TrackSubscribed/);
  assert.match(classroom, /TrackUnsubscribed/);
  assert.match(classroom, /ParticipantConnected/);
  assert.match(classroom, /ParticipantDisconnected/);
  assert.match(classroom, /Reconnecting/);
  assert.match(classroom, /Reconnected/);
  assert.match(classroom, /pagehide/);
  assert.match(classroom, /generation/);
  assert.doesNotThrow(() => new vm.Script(classroom, { filename: "education-live-classroom.js" }));
  assert.match(page, /assets\/education-live-classroom\.js/);
  assert.match(classroom, /updatePresenceStatus/);
  assert.match(classroom, /O‘qituvchi ulanishi kutilmoqda/);
  assert.match(classroom, /leaveButton\.addEventListener/);
  assert.match(classroom, /RoomEvent\.DataReceived/);
  assert.match(classroom, /publishLessonEvent/);
  assert.match(classroom, /lesson-started/);
  assert.match(classroom, /lesson-ended/);
  assert.match(classroom, /learner may join after the teacher has already started/i);
  assert.match(classroom, /publishData\(payload, \{ reliable: true \}\)/);
  assert.match(page, /id="startLesson"/);
  assert.match(page, /id="endLesson"/);
  assert.match(page, /id="leaveClassroom"/);
});
