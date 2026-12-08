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
  assert.match(doc, /Staging project: created and confirmed/i);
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
  assert.match(doc, /owner-only row access/i);
  assert.match(doc, /cannot write `teacher_verification_status`/i);
  assert.match(doc, /qualifications, resume paths/i);
  assert.match(doc, /moderator-approved, consented teacher profiles/i);
  assert.match(doc, /no substitute role system/i);
});
test("runbook never treats disposable CI PostgreSQL as staging", () => {
  assert.match(doc, /disposable PostgreSQL database/i);
  assert.match(doc, /not evidence that staging has been migrated/i);
  assert.match(doc, /Teacher verification submission: intentionally disabled/i);
});
test("runbook does not include production project references or credential literals", () => {
  assert.doesNotMatch(doc, /hfxkiudvlmibpffrppzc/);
  assert.doesNotMatch(doc, /service_role\s*[:=]\s*['"][^'"]+['"]/i);
  assert.doesNotMatch(doc, /postgres(?:ql)?:\/\/[^\s]+/i);
});
