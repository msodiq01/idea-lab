"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-videos.js"), "utf8");
const storyScript = fs.readFileSync(path.join(root, "assets/education-home-experience.js"), "utf8");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261228120000_idea_lab_education_public_intro_video_catalogue.sql"), "utf8");

test("Education page loads the teacher video module and exposes the form/feed", () => {
  assert.match(page, /id="videoDarslar"/);
  assert.match(page, /id="teacherVideoForm"/);
  assert.match(page, /id="introVideoFeed"/);
  assert.match(page, /id="introVideoConsent"/);
  assert.match(page, /assets\/education-videos\.js/);
});

test("Teacher video browser module parses as JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(script));
  assert.doesNotThrow(() => new vm.Script(storyScript));
});

test("Video module embeds only the server-generated allowlisted YouTube/Vimeo hosts", () => {
  assert.match(script, /www\.youtube-nocookie\.com/);
  assert.match(script, /player\.vimeo\.com/);
  assert.match(script, /function safeEmbed/);
  assert.match(script, /loading = "lazy"/);
  assert.match(storyScript, /referrerPolicy = "strict-origin-when-cross-origin"/);
  assert.match(storyScript, /frame\.allowFullscreen = true/);
  assert.doesNotMatch(script, /innerHTML\s*=/);
});

test("Teacher submission uses the existing consent-checked moderation RPC", () => {
  assert.match(script, /idea_lab_submit_my_education_teacher_intro_video/);
  assert.match(script, /p_teacher_consent:\s*true/);
  assert.match(script, /introVideoConsent/);
  assert.doesNotMatch(script, /\.from\("education_intro_videos"\)/);
  assert.doesNotMatch(script, /status:\s*["']approved["']/);
});

test("Teacher reads and archives videos through the existing owner-scoped RPCs", () => {
  assert.match(script, /idea_lab_get_my_education_teacher_intro_video/);
  assert.match(script, /idea_lab_archive_my_education_teacher_intro_video/);
  assert.doesNotMatch(script, /teacher_id/);
});

test("Public feed uses a safe RPC before the signed-in teacher gate", () => {
  assert.match(script, /idea_lab_list_public_education_intro_videos/);
  const publicRead = script.indexOf("async function loadPublicVideos");
  const sessionGate = script.indexOf("if (!session) return;");
  assert.ok(publicRead >= 0 && sessionGate > publicRead);
  assert.match(migration, /m\.status = 'approved'/i);
});

test("Teacher form limits match the server-side existing video contract", () => {
  assert.match(page, /introVideoTitle[^>]*minlength="5"[^>]*maxlength="100"/i);
  assert.match(page, /introVideoDescription[^>]*maxlength="500"/i);
  assert.match(page, /introVideoConsent[^>]*type="checkbox"[^>]*required/i);
});
