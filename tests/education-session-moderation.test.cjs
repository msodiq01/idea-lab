"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261226230000_idea_lab_education_session_moderation.sql"), "utf8");
const sessions = fs.readFileSync(path.join(root, "assets/education-sessions.js"), "utf8");

test("session moderator access uses the trusted public.user_roles source", () => {
  assert.match(migration, /public\.user_roles[\s\S]*ur\.role in \('admin', 'moderator'\)/);
  assert.match(migration, /idea_lab_is_education_session_moderator/);
  assert.match(sessions, /rpc\("idea_lab_is_education_session_moderator"\)/);
  assert.doesNotMatch(sessions, /app_metadata\?\.education_moderator/);
});

test("moderators can review pending sessions but cannot review their own", () => {
  assert.match(migration, /old\.status = 'pending_review' and new\.status in \('published', 'rejected'\)/);
  assert.match(migration, /old\.teacher_id = \(select auth\.uid\(\)\)/);
  assert.match(migration, /education_sessions_moderator_review_select/);
  assert.match(migration, /teacher_id <> \\(select auth\\.uid\\(\\)\\)/);
  assert.match(migration, /education_sessions_moderator_review_update/);
});

test("moderator decisions cannot silently alter submitted session content", () => {
  for (const field of ["title", "subject", "description", "session_type", "starts_at", "duration_minutes", "timezone", "max_students"]) {
    assert.match(migration, new RegExp("new\\." + field + " is distinct from old\\." + field));
  }
  assert.match(migration, /Moderators may change session status only/);
});

test("teacher pilot permission remains separate from legal identity verification", () => {
  assert.match(migration, /app_metadata' ->> 'education_teacher_pilot/);
  assert.match(migration, /v_verification is distinct from 'verified' and not v_pilot/);
  assert.match(sessions, /Pilot rejimi faol/);
});

test("moderator panel loads pending sessions and provides review actions", () => {
  assert.match(sessions, /educationSessionModeratorQueue/);
  assert.match(sessions, /pending_review/);
  assert.match(sessions, /Qayta ishlashga qaytarish/);
  assert.match(migration, /new\.status is not distinct from old\.status/);
  assert.match(sessions, /update\(\{ status: nextStatus \}\)/);
});
