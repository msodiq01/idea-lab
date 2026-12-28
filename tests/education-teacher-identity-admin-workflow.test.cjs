const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");

test("teacher cabinet submits identity request through the authenticated owner RPC", () => {
  const html = read("teacher-cabinet.html");
  const script = read("assets/education-teacher-identity.js");
  assert.match(html, /id="teacher-identity-panel"/);
  assert.match(html, /assets\/education-teacher-identity\.js/);
  assert.match(html, /faqat arizani navbatga yuboradi/i);
  assert.match(script, /idea_lab_submit_my_education_teacher_identity_verification/);
  assert.match(script, /idea_lab_get_my_education_teacher_identity_review/);
  assert.match(script, /Super Admin tekshiruv navbatida ko‘rinadi/);
});

test("identity submission only enters pending; only Super Admin can decide", () => {
  const migration = read("supabase/migrations/20261230100000_idea_lab_education_teacher_identity_admin_workflow.sql");
  const edge = read("supabase/functions/idea-admin-api/index.ts");
  assert.match(migration, /teacher_verification_status='pending'/);
  assert.doesNotMatch(migration, /set\s+teacher_verification_status\s*=\s*'verified'/i);
  assert.match(edge, /decision==="approve"\?\["pending"\]/);
  assert.match(edge, /teacher_verification_reviewed_by:auth\.user\.id/);
});

test("Super Admin queue is limited to submitted or previously verified identity records", () => {
  const edge = read("supabase/functions/idea-admin-api/index.ts");
  assert.match(edge, /\.in\("teacher_verification_status",\["pending","verified"\]\)/);
});
