"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/tests.yml"), "utf8");
const sql = fs.readFileSync(path.join(root, "tests/education-private-profile.integration.sql"), "utf8");
test("disposable PostgreSQL CI applies and exercises the private education profile migration", () => {
  assert.match(workflow, /20261208120000_idea_app_education_profiles\\.sql/);
  assert.match(workflow, /education-private-profile\\.integration\\.sql/);
  assert.match(sql, /set local role authenticated/i);
  assert.match(sql, /request\\.jwt\\.claim\\.sub/i);
});
test("private education profile integration test covers owner isolation and protected verification", () => {
  assert.match(sql, /teacher one can read another user profile/i);
  assert.match(sql, /teacher two can read another user profile/i);
  assert.match(sql, /owner could not update own profile/i);
  assert.match(sql, /browser role unexpectedly changed teacher verification/i);
  assert.match(sql, /anon unexpectedly has SELECT/i);
  assert.match(sql, /rollback;/i);
});
