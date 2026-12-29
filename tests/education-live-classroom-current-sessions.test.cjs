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

test("LiveKit gateway authenticates the caller and checks the current scheduled-session table", () => {
  assert.match(config, /\[functions\.education-livekit-token\][\s\S]*?verify_jwt = true/);
  assert.match(gateway, /supabase\.auth\.getUser\(accessToken\)/);
  assert.match(gateway, /from\("education_lesson_sessions"\)/);
  assert.match(gateway, /teacher_user_id,learner_user_id,status,starts_at,ends_at,timezone/);
  assert.doesNotMatch(gateway, /education_sessions|education_session_enrollments/);
});

test("only the scheduled lesson teacher or learner can obtain a token", () => {
  assert.match(gateway, /lesson\.teacher_user_id === userId/);
  assert.match(gateway, /lesson\.learner_user_id === userId/);
  assert.match(gateway, /if \(!isTeacher && !isLearner\)/);
  assert.match(gateway, /teacher_verification_status/);
  assert.match(gateway, /lesson\.status !== "scheduled"/);
});

test("room access is limited to the scheduled time window and tokens are short lived", () => {
  assert.match(gateway, /startsAt - 15 \* 60_000/);
  assert.match(gateway, /endsAt \+ 15 \* 60_000/);
  assert.match(gateway, /ttl: "10m"/);
});

test("LiveKit credentials never appear in browser assets and identities contain no personal data", () => {
  assert.match(gateway, /Deno\.env\.get\("LIVEKIT_API_SECRET"\)/);
  assert.match(gateway, /crypto\.subtle\.importKey/);
  assert.match(gateway, /identity: await createParticipantIdentity/);
  assert.match(gateway, /name: isTeacher \? "Ustoz" : "O‘quvchi"/);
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
  assert.match(classroom, /data\.role === "teacher"/);
  assert.match(classroom, /activeRole !== "teacher"/);
  assert.match(gateway, /canPublish: isTeacher/);
  assert.match(gateway, /canPublishData: isTeacher/);
  assert.match(gateway, /canSubscribe: true/);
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
});
