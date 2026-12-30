"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("group session migration supports capacity-aware multi-learner rooms", () => {
  const sql = read("supabase/migrations/20261230200000_idea_lab_education_session_participant_roster.sql");
  assert.match(sql, /create table if not exists idea_app\.education_scheduled_lessons/i);
  assert.match(sql, /lesson_format in \('individual','group','open'\)/);
  assert.match(sql, /capacity between 1 and 100/);
  assert.match(sql, /create table if not exists idea_app\.education_scheduled_lesson_participants/i);
  assert.match(sql, /unique\(session_id,learner_user_id\)/i);
  assert.match(sql, /v_count>=v_capacity/);
  assert.match(sql, /idea_lab_list_my_education_session_participants/);
  assert.match(sql, /from public,anon,authenticated/);
  assert.match(sql, /to authenticated/);
});

test("LiveKit permission endpoint verifies teacher, session roster and target identity server-side", () => {
  const edge = read("supabase/functions/education-livekit-permissions/index.ts");
  assert.match(edge, /auth\.getUser/);
  assert.match(edge, /idea_lab_get_my_education_teacher_verification_status/);
  assert.match(edge, /idea_lab_list_my_education_session_participants/);
  assert.match(edge, /identityFor\(sessionId, participant\.user_id, livekitApiSecret\)/);
  assert.match(edge, /listParticipants\(roomName\)/);
  assert.match(edge, /updateParticipant\(roomName, targetIdentity/);
  assert.match(edge, /canPublishSources/);
  assert.doesNotMatch(edge, /SUPABASE_SERVICE_ROLE_KEY/);
});

test("classroom exposes individual microphone and camera grants and student controls", () => {
  const js = read("assets/education-live-classroom.js");
  const html = read("education-classroom.html");
  assert.match(js, /education-livekit-permissions/);
  assert.match(js, /targetIdentity: participant\.identity/);
  assert.match(js, /microphone: next\.microphone/);
  assert.match(js, /camera: next\.camera/);
  assert.match(js, /applyLocalPermissions/);
  assert.match(js, /ParticipantPermissionsChanged/);
  assert.match(js, /Mikrofon:/);
  assert.match(js, /Kamera:/);
  assert.match(js, /renderVideoPlaceholders/);
  assert.match(js, /permissionSnapshot/);
  assert.match(js, /studentPermissions\.set\(participant\.identity, permissionSnapshot\(participant\)\)/);
  assert.match(js, /if \(!current\) \{\s*current = permissionSnapshot\(participant\)/);
  assert.match(js, /ActiveSpeakersChanged/);
  assert.match(js, /renderAllSpeakingStates/);
  assert.match(js, /room-speaking-indicator/);
  assert.match(html, /room-video-tile\.room-speaking/);
  assert.match(js, /roomParticipantCount/);
  assert.match(js, /LocalTrackUnpublished, \(publication, participant\)/);
  assert.match(js, /removeParticipantTrack\(participant, publication\.track\)/);
  assert.match(html, /room-video-placeholder/);
  assert.match(html, /room-student-controls/);
  assert.match(html, /guruh o‘quvchilari bitta sinfxonada qatnashadi/i);
});

test("LiveKit token endpoint resolves shared group session IDs for each learner and teacher", () => {
  const token = read("supabase/functions/education-livekit-token/index.ts");
  assert.match(token, /idea_lab_list_my_education_lesson_time_proposals/);
  assert.match(token, /idea_lab_list_teacher_education_lesson_time_proposals/);
  assert.match(token, /row\?\.session_id === sessionId && row\?\.status === "selected"/);
  assert.match(token, /roomName = "idea-lesson-" \+ sessionId/);
});
