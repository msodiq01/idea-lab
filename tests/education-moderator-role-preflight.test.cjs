const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const sql = fs.readFileSync(
  path.join(root, "supabase/verification/education-moderator-role-preflight.sql"),
  "utf8",
);
const doc = fs.readFileSync(
  path.join(root, "docs/education-moderator-role-preflight.md"),
  "utf8",
);

test("education moderator preflight is read-only and does not disclose account identifiers", () => {
  assert.match(sql, /information_schema\.columns/i);
  assert.match(sql, /pg_policies/i);
  assert.match(sql, /role_table_grants/i);
  assert.match(sql, /count\(\*\)::bigint as assignment_count/i);
  assert.match(sql, /where role in \('admin', 'moderator'\)/i);
  assert.match(sql, /pg_get_functiondef/i);
  assert.match(sql, /pg_get_triggerdef/i);
  assert.doesNotMatch(sql, /\b(insert|update|delete|alter|drop|create|grant|revoke)\s+/i);
  assert.doesNotMatch(sql, /select\s+(?:user_id|email)\b/i);
});

test("education moderator workflow explicitly blocks parallel role systems and production changes", () => {
  assert.match(doc, /public\.user_roles/);
  assert.match(doc, /must not create a parallel moderator table/i);
  assert.match(doc, /staging/i);
  assert.match(doc, /No production migration, deployment, or role assignment/i);
  assert.match(doc, /explicit teacher consent/i);
  assert.match(doc, /append-only audit/i);
  assert.match(doc, /historical status/i);
  assert.match(doc, /Never weaken the server-side role check/i);
});
