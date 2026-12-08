"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/education-videos.js"), "utf8");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261208160000_idea_app_education_intro_videos.sql"), "utf8");

test("Education page loads the teacher video module and exposes its form/feed", () => {
  assert.match(page, /id="videoDarslar"/);
  assert.match(page, /id="teacherVideoForm"/);
  assert.match(page, /id="introVideoFeed"/);
  assert.match(page, /assets\/education-videos\.js/);
});

test("Teacher video browser module parses as JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(script));
});

test("Video module accepts only known YouTube URL forms and validated IDs", () => {
  assert.match(script, /youtube\.com|youtu\.be/);
  assert.match(script, /\^\[A-Za-z0-9_-\]\{11\}\$/);
  assert.match(script, /youtube-nocookie\.com\/embed/);
  assert.doesNotMatch(script, /innerHTML\s*=/);
});

test("Teacher submissions send metadata and video ID only; moderation remains server-controlled", () => {
  assert.match(script, /youtube_video_id:\s*youtubeVideoId/);
  assert.doesNotMatch(script, /status:\s*["']published["']/);
  assert.doesNotMatch(script, /teacher_id:\s*user\.id/);
  assert.match(migration, /status\s+text\s+not null default 'pending'/i);
  assert.match(migration, /grant insert \(title, description, subject, youtube_video_id\)/i);
});

test("The video feed reads only published rows and embeds via privacy-enhanced YouTube host", () => {
  assert.match(script, /\.eq\("status", "published"\)/);
  assert.match(script, /https:\/\/www\.youtube-nocookie\.com\/embed\//);
  assert.match(script, /loading = "lazy"/);
  assert.match(script, /referrerPolicy = "strict-origin-when-cross-origin"/);
});

test("public video feed is queried for guests before private teacher submissions are loaded", () => {
  assert.match(script, /const user = sessionResult\.ok[\s\S]*?\? sessionResult\.data\.session\.user[\s\S]*?: null/);
  assert.match(script, /const publicResult = await db\.from\("education_intro_videos"\)/);
  assert.match(script, /if \(!user\) return;[\s\S]*?from\("education_profiles"\)/);
});
