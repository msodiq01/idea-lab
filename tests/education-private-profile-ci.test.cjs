"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8");
const sql = fs.readFileSync(path.join(root, "tests/education-private-profile.integration.sql"), "utf8");
test("disposable PostgreSQL CI applies and exercises the private education profile migration", () => {
  assert.ok(workflow.includes("20261208120000_idea_app_education_profiles.sql"));
  assert.ok(workflow.includes("education-private-profile.integration.sql"));
  assert.ok(sql.toLowerCase().includes("set local role authenticated"));
  assert.ok(sql.includes("request.jwt.claim.sub"));
});
test("private education profile integration test covers owner isolation and protected verification", () => {
  assert.ok(sql.includes("teacher one can read another user profile"));
  assert.ok(sql.includes("teacher two can read another user profile"));
  assert.ok(sql.includes("owner could not update own profile"));
  assert.ok(sql.includes("browser role unexpectedly changed teacher verification"));
  assert.ok(sql.includes("anon unexpectedly has SELECT"));
  assert.ok(sql.toLowerCase().includes("rollback;"));
});
