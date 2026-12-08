"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const doc = fs.readFileSync(path.join(root, "docs/education-staging-readiness.md"), "utf8");

test("Education staging runbook requires a separate project and synthetic data", () => {
  assert.match(doc, /completely separate Supabase project/i);
  assert.match(doc, /synthetic test accounts/i);
  assert.match(doc, /Do not copy production user records/i);
});
test("runbook blocks migration writes until full inventory and review", () => {
  assert.match(doc, /Inventory every file under `supabase\/migrations\//);
  assert.match(doc, /Do not run `supabase db push`, `supabase db reset`, `supabase migration repair`/);
  assert.match(doc, /dry-run is not authorization to apply/i);
});
test("runbook protects private teacher data and moderator authority", () => {
  assert.match(doc, /owner-only row access/i);
  assert.match(doc, /cannot update verification status/i);
  assert.match(doc, /qualifications\/document fields/i);
  assert.match(doc, /moderator approval, and teacher-consent requirements/i);
  assert.match(doc, /Do not assume a moderator account exists/i);
});
test("runbook never treats disposable CI PostgreSQL as staging", () => {
  assert.match(doc, /disposable PostgreSQL database/i);
  assert.match(doc, /not a Supabase staging project/i);
  assert.match(doc, /Teacher verification submission: intentionally disabled/i);
});
test("runbook does not include production project references or credential literals", () => {
  assert.doesNotMatch(doc, /hfxkiudvlmibpffrppzc/);
  assert.doesNotMatch(doc, /service_role\s*[:=]\s*['"][^'"]+['"]/i);
  assert.doesNotMatch(doc, /postgres(?:ql)?:\/\/[^\s]+/i);
});
