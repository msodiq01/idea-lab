"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migration = fs.readFileSync(
  path.join(__dirname, "..", "supabase", "migrations", "20261228120000_idea_lab_education_public_intro_video_catalogue.sql"),
  "utf8"
);

test("Public intro-video catalogue reuses the existing moderated media table", () => {
  assert.match(migration, /education_teacher_intro_media/i);
  assert.match(migration, /idea_lab_list_public_education_intro_videos/i);
  assert.doesNotMatch(migration, /create table/i);
  assert.doesNotMatch(migration, /create table(?: if not exists)?\s+idea_app\.education_intro_videos/i);
});

test("Only moderator-approved videos of fully published, verified and consented teachers enter the public catalogue", () => {
  assert.match(migration, /m\.status = 'approved'/i);
  assert.match(migration, /m\.published_at is not null/i);
  assert.match(migration, /p\.publication_state = 'published'/i);
  assert.match(migration, /p\.teacher_verified = true/i);
  assert.match(migration, /p\.moderator_approved_at is not null/i);
  assert.match(migration, /p\.teacher_consent_at is not null/i);
  assert.match(migration, /p\.published_at is not null/i);
  assert.match(migration, /l\.status = 'published'/i);
});

test("Public projection uses explicit safe fields and server-generated embed URLs", () => {
  assert.match(migration, /'teacher_public_id', e\.teacher_public_id/i);
  assert.match(migration, /'teacher_display_name', e\.teacher_display_name/i);
  assert.match(migration, /www\.youtube-nocookie\.com\/embed/i);
  assert.match(migration, /player\.vimeo\.com\/video/i);
  assert.doesNotMatch(migration, /'teacher_user_id'|'email'|'phone'|'resume_storage_path'/i);
});

test("Public catalogue is bounded and executable only by visitor roles", () => {
  assert.match(migration, /p_limit < 1 or p_limit > 48/i);
  assert.match(migration, /p_offset < 0 or p_offset > 10000/i);
  assert.match(migration, /revoke all on function public\.idea_lab_list_public_education_intro_videos/i);
  assert.match(migration, /grant execute on function public\.idea_lab_list_public_education_intro_videos\(integer, integer\)\s+to anon, authenticated/i);
});
