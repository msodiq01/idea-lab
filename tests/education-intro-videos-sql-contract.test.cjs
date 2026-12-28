"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "..", "supabase", "migrations", "20261208160000_idea_app_education_intro_videos.sql"),
  "utf8"
);

test("Teacher intro videos are isolated from private education profile data", () => {
  assert.match(migration, /create table if not exists idea_app\.education_intro_videos/i);
  assert.doesNotMatch(migration, /resume_storage_path|avatar_storage_path|learning_goal/i);
});

test("YouTube input stores only a validated 11-character video ID", () => {
  assert.match(migration, /youtube_video_id\s+text\s+not null/i);
  assert.match(migration, /youtube_video_id\s*~\s*'\^\[A-Za-z0-9_-\]\{11\}\$'/i);
  assert.doesNotMatch(migration, /iframe|youtube-nocookie\.com/i);
});

test("New teacher submissions are pending and client cannot set moderation status", () => {
  assert.match(migration, /status\s+text\s+not null default 'pending'/i);
  assert.match(migration, /with check\s*\([\s\S]*?status = 'pending'/i);
  assert.match(migration, /grant insert \(title, description, subject, youtube_video_id\)/i);
  assert.doesNotMatch(migration, /grant insert[^;]*\bstatus\b/is);
  assert.doesNotMatch(migration, /grant update[^;]*\bstatus\b/is);
});

test("Public reads require published status and currently verified teacher", () => {
  assert.match(migration, /create policy education_intro_videos_public_published/i);
  assert.match(migration, /status = 'published'[\s\S]*?is_verified_education_teacher\(teacher_id\)/i);
  assert.match(migration, /teacher_verification_status = 'verified'/i);
});

test("Teachers can only edit and delete pending submissions", () => {
  assert.match(migration, /using\s*\([\s\S]*?teacher_id = \(select auth\.uid\(\)\)[\s\S]*?status = 'pending'/i);
  assert.match(migration, /for delete to authenticated[\s\S]*?teacher_id = \(select auth\.uid\(\)\) and status = 'pending'/i);
});

test("Verification helper is kept outside the exposed PostgREST schema", () => {
  assert.match(migration, /create schema if not exists idea_private/i);
  assert.match(migration, /create or replace function idea_private\.is_verified_education_teacher\(p_user_id uuid\)/i);
  assert.match(migration, /security definer\s+set search_path = pg_catalog, idea_app/i);
  assert.match(migration, /revoke all on schema idea_private from public/i);
  assert.match(migration, /revoke all on function idea_private\.is_verified_education_teacher\(uuid\) from public/i);
  assert.match(migration, /grant execute on function idea_private\.is_verified_education_teacher\(uuid\) to anon, authenticated/i);
  assert.doesNotMatch(migration, /function idea_app\.is_verified_education_teacher/i);
});

test("Teacher account identifiers are not selectable; own video list uses a scoped RPC", () => {
  assert.match(migration, /grant select \(\s*id, teacher_display_name, title, description, subject,/i);
  assert.doesNotMatch(migration, /grant select \(teacher_id\)/i);
  assert.doesNotMatch(migration, /grant select[^;]*teacher_id[^;]*to authenticated/is);
  assert.match(migration, /create or replace function idea_app\.idea_lab_list_my_education_intro_videos\(\)/i);
  assert.match(migration, /where v\.teacher_id = auth\.uid\(\)/i);
  assert.match(migration, /grant execute on function idea_app\.idea_lab_list_my_education_intro_videos\(\) to authenticated/i);
});
