"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-home-experience.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "assets/education-home-experience.css"), "utf8");

test("Education discovery page exposes a real open-group preview", () => {
  assert.match(page, /id="educationHomeGroups"/);
  assert.match(page, /id="educationHomeGroupCards"/);
  assert.match(page, /id="educationHomeGroupsStatus"/);
  assert.match(page, /href="education-courses\.html"/);
});

test("home group discovery script parses and calls the existing public cohort RPC", () => {
  assert.doesNotThrow(() => new vm.Script(script));
  assert.match(script, /idea_lab_list_public_education_course_groups/);
  assert.match(script, /p_limit:\s*12/);
  assert.match(script, /data\.items/);
  assert.match(script, /education-courses\.html/);
});

test("group previews render server data as text and use HTTPS-only teacher avatars", () => {
  assert.match(script, /textContent/);
  assert.match(script, /safeAvatar\(group\.teacher_avatar_url\)/);
  assert.doesNotMatch(script, /innerHTML\s*=/);
  assert.match(script, /member_count/);
  assert.match(script, /schedule_rules/);
});

test("group preview has responsive desktop and mobile layouts", () => {
  assert.match(styles, /\.education-home-group-grid\s*\{[^}]*repeat\(3/);
  assert.match(styles, /@media\(max-width:850px\)/);
  assert.match(styles, /@media\(max-width:600px\)/);
});
