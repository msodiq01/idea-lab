"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const page = fs.readFileSync(path.join(__dirname, "..", "education.html"), "utf8");

test("education sidebar destinations resolve to real page anchors", () => {
  const hrefs = [...page.matchAll(/<a\\b[^>]*href="#([^"]+)"[^>]*>/g)].map(match => match[1]);
  const ids = new Set([...page.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]));
  for (const href of hrefs) assert.ok(ids.has(href), "missing sidebar or in-page target #" + href);
});

test("each education area is an independent page view", () => {
  const expected = [
    "home", "cabinet", "teacher-dashboard", "teacher-sessions", "teacher-students",
    "open-lessons", "my-lessons", "schedule", "teachers", "videos", "courses",
    "create", "tests", "messages", "science", "how-it-works"
  ];
  const pages = [...page.matchAll(/data-education-page="([^"]+)"/g)].map(match => match[1]);
  for (const name of expected) assert.ok(pages.includes(name), "missing independent page: " + name);
  assert.ok(page.includes('id="ustoz-kabinet" data-teacher-section hidden data-education-page="teacher-dashboard"'));
});

test("page router hides unrelated pages and enforces role-specific page access", () => {
  assert.match(page, /node\\.hidden = node\\.dataset\\.educationPage !== page \\|\\| !roleAllowed/);
  assert.match(page, /role === "teacher"/);
  assert.match(page, /role === "student"/);
  assert.match(page, /idea:education-workspace-ready/);
  assert.match(page, /popstate/);
});

test("education navigation is responsive and keeps the shared sidebar", () => {
  assert.match(page, /class="edu-sidebar"/);
  assert.match(page, /@media\\(max-width:760px\\)[\\s\\S]*?edu-sidebar/);
  assert.match(page, /data-education-page="home"/);
});
