"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const doc = fs.readFileSync(path.join(root, "docs/education-staging-readiness.md"), "utf8");

test("Education staging runbook records isolated staging and synthetic-data safeguards", () => {
  assert.match(doc, /separate Supabase project/i);
  assert.match(doc, /synthetic test accounts/i);
  assert.match(doc, /Do not copy production user records/i);
  assert.match(doc, /Staging project: created, confirmed, and healthy/i);
});
test("runbook distinguishes the legacy public baseline from the Education-only chain", () => {
  assert.match(doc, /65 SQL files/i);
  assert.match(doc, /supabase\/schema\.sql/);
  assert.match(doc, /20261115_security_hardening\.sql/);
  assert.match(doc, /public\.user_roles/);
  assert.match(doc, /narrower dependency chain/i);
  assert.match(doc, /20261116120000_idea_app_identity_organizations\.sql/);
  assert.match(doc, /20261208233000_idea_lab_public_education_subject_catalog_rpc\.sql/);
});
test("runbook protects private teacher data and moderator authority", () => {
  assert.match(doc, /owner-scoped policies/i);
  assert.match(doc, /no SELECT access/i);
  assert.match(doc, /do not have UPDATE permission on `teacher_verification_status`/i);
  assert.match(doc, /not owner IDs or moderation-state columns/i);
  assert.match(doc, /Do not invent a parallel role table/i);
});
test("runbook records successful staging application and remaining acceptance gates", () => {
  assert.match(doc, /all five applied successfully/i);
  assert.match(doc, /6 active categories and 30 active subjects/i);
  assert.match(doc, /two-user owner-isolation tests remain pending/i);
  assert.match(doc, /Storage uploads, teacher submission, moderator decisions, merges, and deployment: not enabled or performed/i);
});
test("runbook blocks CLI migration deployment while remote history differs from repository filenames", () => {
  assert.match(doc, /generated remote versions/i);
  assert.match(doc, /Do not run `supabase db push`/i);
  assert.match(doc, /migration-history synchronization is resolved/i);
  assert.match(doc, /Do not manually edit `supabase_migrations\.schema_migrations`/i);
});
test("runbook never treats disposable CI PostgreSQL as staging", () => {
  assert.match(doc, /disposable PostgreSQL database/i);
  assert.match(doc, /not evidence that staging has been migrated/i);
});
test("runbook does not include production project references or credential literals", () => {
  assert.doesNotMatch(doc, /hfxkiudvlmibpffrppzc/);
  assert.doesNotMatch(doc, /service_role\s*[:=]\s*['"][^'"]+['"]/i);
  assert.doesNotMatch(doc, /postgres(?:ql)?:\/\/[^\s]+/i);
});
