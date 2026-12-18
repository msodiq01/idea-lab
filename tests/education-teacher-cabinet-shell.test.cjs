"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const spec = fs.readFileSync(path.join(root, "docs/education-teacher-cabinet-shell.md"), "utf8");

test("teacher cabinet starts with a coherent overview before deeper workflows", () => {
  for (const section of ["First screen: teacher workspace overview", "Profile readiness", "Workspace navigation", "Recent activity"]) {
    assert.ok(spec.includes(section), "missing cabinet section: " + section);
  }
  for (const item of ["Overview", "My profile", "Subjects", "Schedule", "Lessons", "Messages", "Notifications", "Public profile"]) {
    assert.ok(spec.includes(item), "missing navigation item: " + item);
  }
});

test("teacher verification and public publication remain separate from profile completion", () => {
  assert.match(spec, /Profile completion[\s\S]*Verification[\s\S]*Publication/);
  assert.match(spec, /teacher_verification_status/);
  assert.match(spec, /teacher consent, verification, moderator approval, and published state/);
  assert.match(spec, /A verified teacher is not automatically public/);
});

test("cabinet does not trust client-side role claims or leak private profile fields", () => {
  assert.match(spec, /Never infer a teacher role from a self-declared global persona or localStorage value/);
  assert.match(spec, /Never trust a role name in localStorage/);
  for (const field of ["qualifications", "resume_storage_path", "avatar_storage_path"]) {
    assert.ok(spec.includes(field), "missing private field boundary: " + field);
  }
  assert.match(spec, /never query that private table using the anonymous key/i);
});

test("unimplemented areas cannot be represented as live features or fabricated metrics", () => {
  assert.match(spec, /visibly marked “Keyingi bosqichda” or omitted/);
  assert.match(spec, /honest empty state/);
  assert.match(spec, /Do not show fake counts, demo messages, invented students, sample lessons/);
  assert.match(spec, /This contract is not a claim that any of these screens or workflows are already live/);
});

test("cabinet implementation remains gated by staging and security checks", () => {
  assert.match(spec, /Resolve the staging preflight in PR #258/);
  assert.match(spec, /owner-isolation tests/);
  assert.match(spec, /separate approval before production migrations or deployment/);
});
