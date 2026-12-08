"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261208120000_idea_app_education_profiles.sql"), "utf8");
const projection = fs.readFileSync(path.join(root, "supabase/migrations/20261208230000_idea_app_education_teacher_public_projection.sql"), "utf8");
const spec = fs.readFileSync(path.join(root, "docs/education-teacher-profile-flow.md"), "utf8");

test("teacher flow reuses the existing role-scoped private profile table", () => {
  assert.match(migration, /primary key \(user_id, role\)/i);
  assert.match(migration, /role in \('student','teacher'\)/i);
  assert.match(spec, /do not create a second private teacher-profile table/i);
});

test("teacher verification status is not writable by browser profile operations", () => {
  assert.match(migration, /teacher_verification_status text not null default 'unverified'/i);
  assert.doesNotMatch(migration, /grant insert \([\s\S]*?teacher_verification_status/i);
  assert.doesNotMatch(migration, /grant update \([\s\S]*?teacher_verification_status/i);
  assert.match(spec, /trusted server operation may change verification state/i);
});

test("private profile remains owner-scoped and is not granted to anonymous visitors", () => {
  assert.match(migration, /using \(user_id = \(select auth\.uid\(\)\)\)/i);
  assert.match(migration, /revoke all on table idea_app\.education_profiles from public, anon, authenticated/i);
  assert.doesNotMatch(migration, /grant .* on table idea_app\.education_profiles to anon/i);
});

test("public projection requires independent verification, moderation, and teacher consent", () => {
  assert.match(projection, /teacher_verified = true/i);
  assert.match(projection, /moderator_approved_at is not null/i);
  assert.match(projection, /teacher_consent_at is not null/i);
  assert.match(spec, /separate conditions/i);
});

test("spec documents schema limitations and avoids claiming taxonomy-backed filters", () => {
  assert.match(spec, /subjects text\[\]/i);
  assert.match(spec, /not a foreign-key relation/i);
  assert.match(spec, /languages.*availability.*teaching_method/s);
  assert.match(spec, /repository draft/i);
});
