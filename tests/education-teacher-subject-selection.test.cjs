const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const spec = fs.readFileSync(path.join(root, "docs/education-teacher-subject-selection.md"), "utf8");

test("teacher subject selection uses the public active education taxonomy", () => {
  assert.match(spec, /education_subject_categories/);
  assert.match(spec, /education_subjects/);
  assert.match(spec, /active categories and active subjects/);
});

test("teacher subject selection preserves the existing text-array compatibility boundary", () => {
  assert.match(spec, /subjects text\[\]/);
  assert.match(spec, /NOT a normalized foreign-key relationship/);
  assert.match(spec, /not a foreign key/);
});

test("teacher subject selection constrains unique values and count", () => {
  assert.match(spec, /1–20 subjects/);
  assert.match(spec, /Prevent duplicate selections/);
  assert.match(spec, /1–20 unique values/);
});

test("teacher subject selection does not expose private profile or server-controlled fields", () => {
  for (const field of ["qualifications", "resume paths", "email", "phone", "auth user ID", "verification state", "moderator notes"]) {
    assert.ok(spec.includes(field), "privacy contract must exclude " + field);
  }
  assert.match(spec, /must not write to the public teacher projection/);
});

test("teacher subject selection does not claim persistence before trusted server verification", () => {
  assert.match(spec, /Do not claim profile save/);
  assert.match(spec, /staging-tested/);
  assert.match(spec, /No production query, migration, deployment, or merge is authorized/);
});
