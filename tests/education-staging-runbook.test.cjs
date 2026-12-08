"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const doc = fs.readFileSync(path.join(root, "docs/education-staging-setup-and-preflight.md"), "utf8");
const sql = fs.readFileSync(path.join(root, "supabase/verification/education-moderator-role-preflight.sql"), "utf8");

test("staging runbook separates staging from production and prohibits sharing secrets", () => {
  assert.match(doc, /separate Supabase project/i);
  assert.match(doc, /hfxkiudvlmibpffrppzc/);
  assert.match(doc, /Do not import production users/i);
  assert.match(doc, /Do not paste service-role keys/i);
  assert.match(doc, /No production migration, deployment, merge/i);
});

test("staging runbook uses read-only schema checks and clear preflight gates", () => {
  assert.match(doc, /to_regclass\('idea_app\.education_profiles'\)/);
  assert.match(doc, /education-moderator-role-preflight\.sql/);
  assert.match(doc, /owner-only RLS/i);
  assert.match(doc, /explicitly consents/i);
  assert.match(sql, /to_regclass\('public\.user_roles'\)/);
  assert.match(sql, /reports? that fact|is absent in this staging database/i);
  assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|create|grant|revoke)\s+/i);
});

test("disposable PostgreSQL CI exercises moderator preflight with and without the role table", () => {
  const workflow = fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8");
  assert.match(workflow, /Verify moderator preflight with absent and synthetic role table/);
  assert.match(workflow, /-f supabase\/verification\/education-moderator-role-preflight\.sql/);
  assert.match(workflow, /CREATE TABLE public\.user_roles/);
});
