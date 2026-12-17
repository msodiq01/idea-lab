"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261217120000_idea_lab_education_teacher_intro_auto_approval.sql"), "utf8");
const ui = fs.readFileSync(path.join(root, "assets/education-teacher-intro-video.js"), "utf8");
const integration = fs.readFileSync(path.join(root, "tests/education-teacher-intro-video.integration.sql"), "utf8");

test("teacher intro videos are automatically approved without impersonating a moderator", () => {
  assert.match(migration, /status='auto_approved'/);
  assert.match(migration, /reviewed_by=null/);
  assert.match(migration, /published_at=now\(\)/);
  assert.match(migration, /where status='pending'/);
  assert.match(migration, /m\.status in \('approved','auto_approved'\)/);
  assert.match(migration, /archive_my_education_teacher_intro_video/);
  assert.match(migration, /status in \('pending','approved','auto_approved'\)/);
  assert.match(migration, /archive it before replacing/);
});

test("automatic approval preserves URL and teacher-consent checks in the existing submit RPC", () => {
  assert.match(integration, /https:\/\/evil\.example/);
  assert.match(integration, /'No consent video'/);
  assert.match(integration, /submitted->>'status'<>'auto_approved'/);
  assert.match(integration, /immediately public/);
  assert.match(integration, /moderator queue/);
});

test("teacher cabinet clearly displays automatic approval and keeps archive controls", () => {
  assert.match(ui, /auto_approved: "Avtomatik tasdiqlangan; profil e’lon qilingach ko‘rinadi"/);
  assert.match(ui, /video\.status === "auto_approved"/);
  assert.match(ui, /Video avtomatik tasdiqlandi\. Ommaviy profilda faqat profilingiz tekshirilib, tasdiqlanib va e’lon qilingandan keyin ko‘rinadi/);
  assert.match(ui, /idea_lab_archive_my_education_teacher_intro_video/);
});
