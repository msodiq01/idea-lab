"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");

const migration = read("supabase/migrations/20261219193000_idea_lab_education_livekit_existing_sessions.sql");
const gateway = read("supabase/functions/education-livekit-token/index.ts");
const supabaseConfig = read("supabase/config.toml");
const browserConfig = read("assets/idea-config.js");
const classroom = read("assets/education-live-classroom.js");
const chat = read("assets/education-live-chat.js");
const teacherPage = read("teacher-cabinet.html");
const studentPage = read("student-cabinet.html");
const teacherRequests = read("assets/education-teacher-lesson-requests.js");
const studentRequests = read("assets/education-student-lesson-requests.js");

test("LiveKit extends the existing scheduled lesson model without creating a parallel session table", () => {
  assert.match(migration, /alter table idea_app\.education_lesson_sessions/i);
  assert.match(migration, /live_started_at timestamptz/i);
  assert.match(migration, /live_ended_at timestamptz/i);
  assert.doesNotMatch(migration, /create table(?: if not exists)? idea_app\.education_sessions/i);
  assert.doesNotMatch(gateway, /from\(["']education_sessions["']\)/);
});

test("Vercel and exact Netlify deploy previews use staging Supabase, never production", () => {
  assert.match(browserConfig, /idea-lab-preview-\[a-z0-9-\].*vercel/);
  assert.match(browserConfig, /deploy-preview-\\\\d\+--idea-lab-9kpi.*netlify/);
  assert.match(browserConfig, /environment: "staging"/);
  assert.match(browserConfig, /environment: "production"/);
});

test("Live-session database access is participant-scoped and keeps direct table grants closed", () => {
  assert.match(migration, /v_user in \(s\.teacher_user_id, s\.learner_user_id\)/i);
  assert.match(migration, /idea_private\.education_teacher_is_public\(v_session\.teacher_user_id\)/i);
  assert.match(migration, /security definer[\s\S]*?set search_path = ''/i);
  assert.match(migration, /security invoker/i);
  assert.match(migration, /revoke all on function public\.idea_lab_get_my_education_live_session\(uuid\) from public, anon, authenticated/i);
  assert.match(migration, /grant execute on function public\.idea_lab_get_my_education_live_session\(uuid\) to authenticated/i);
});

test("LiveKit gateway verifies the user, the existing session, timing, teacher verification, and media permissions", () => {
  assert.match(gateway, /auth\.getUser\(accessToken\)/);
  assert.match(gateway, /idea_lab_get_my_education_live_session/);
  assert.match(gateway, /idea_lab_start_my_education_live_session/);
  assert.match(gateway, /teacher_verified !== true/);
  assert.match(gateway, /live_started_at/);
  assert.match(gateway, /canPublish: role === "teacher"/);
  assert.match(gateway, /deploy-preview-/);
  assert.match(gateway, /idea-lab-9kpi/);
  assert.match(gateway, /netlify/);
  assert.match(supabaseConfig, /\[functions\.education-livekit-token\][\s\S]*?verify_jwt = true/);
  assert.doesNotMatch(gateway, /SERVICE_ROLE|service_role/i);
});

test("Teacher can finish a live room through the scoped RPC; student status polling sees the same end state", () => {
  assert.match(classroom, /idea_lab_finish_my_education_live_session/);
  assert.match(classroom, /idea_lab_get_my_education_live_session/);
  assert.match(classroom, /idea:classroom-ended/);
  assert.match(classroom, /requestId/);
  assert.doesNotMatch(classroom, /from\(["']education_sessions["']\)/);
});

test("Room chat reuses the existing private teacher-learner conversation RPCs", () => {
  assert.match(chat, /idea_lab_list_education_lesson_messages/);
  assert.match(chat, /idea_lab_send_education_lesson_message/);
  assert.match(chat, /idea_lab_mark_education_lesson_messages_read/);
  assert.doesNotMatch(chat, /from\(["']education_session_messages["']\)/);
});

test("Teacher and student cabinets expose the live room only for their scheduled lesson cards", () => {
  assert.match(teacherPage, /assets\/education-live-classroom\.js/);
  assert.match(teacherPage, /assets\/education-live-chat\.js/);
  assert.match(studentPage, /assets\/education-live-classroom\.js/);
  assert.match(studentPage, /assets\/education-live-chat\.js/);
  assert.match(teacherRequests, /classroom\.open\(session\.session_id, request\.request_id\)/);
  assert.match(studentRequests, /classroom\.open\(session\.session_id, request\.request_id\)/);
});
