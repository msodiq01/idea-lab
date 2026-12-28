"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261224220000_idea_lab_education_teacher_pilot_access.sql"), "utf8");
const token = fs.readFileSync(path.join(root, "supabase/functions/education-livekit-token/index.ts"), "utf8");
const sessions = fs.readFileSync(path.join(root, "assets/education-sessions.js"), "utf8");

test("pilot access is sourced only from trusted Supabase app_metadata", () => {
  assert.match(migration, /auth\.jwt\(\)\s*->\s*'app_metadata'[\s\S]*education_teacher_pilot/);
  assert.doesNotMatch(migration, /user_metadata/i);
  assert.match(token, /user\.app_metadata\?\.education_teacher_pilot === true/);
});

test("pilot teachers can submit drafts for moderator review without changing identity verification", () => {
  assert.match(migration, /old\.status <> 'draft' or new\.status <> 'pending_review'/);
  assert.match(migration, /v_verification is distinct from 'verified' and not v_pilot/);
  assert.doesNotMatch(migration, /update idea_app\.education_profiles/i);
  assert.match(sessions, /Bu shaxs tasdig‘i yoki ommaviy ustoz profili maqomi emas/);
});

test("pilot sessions remain authenticated-only and students still need confirmed enrollment", () => {
  assert.match(migration, /for select to authenticated[\s\S]*using \(status = 'published'\)/);
  assert.match(migration, /revoke select \([\s\S]*\) on idea_app\.education_sessions from anon/);
  assert.match(token, /session\.status !== "published"/);
  assert.match(token, /\.eq\("status", "confirmed"\)/);
  assert.match(token, /Faqat tasdiqlangan o‘quvchilar darsxonaga kira oladi/);
});

test("pilot access does not grant students teacher publishing permissions", () => {
  assert.match(token, /canPublish: isTeacher/);
  assert.match(token, /canPublishData: isTeacher/);
  assert.match(token, /const isTeacher = session\.teacher_id === user\.id/);
});
