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

test("Teacher's own video list uses the scoped RPC; deletion still checks row ownership", () => {
  const ownListStart = script.indexOf("async function loadOwnVideos");
  const ownListEnd = script.indexOf("\n  async function init()", ownListStart);
  const ownList = script.slice(ownListStart, ownListEnd);
  assert.match(ownList, /\.rpc\("idea_lab_list_my_education_intro_videos"\)/);
  assert.doesNotMatch(ownList, /teacher_id/);
  assert.match(script, /\.delete\(\)\.eq\("id", row\.id\)\.eq\("teacher_id", userId\)/);
});

test("The video feed reads only published rows and embeds via privacy-enhanced YouTube host", () => {
  assert.match(script, /\.eq\("status", "published"\)/);
  assert.match(script, /https:\/\/www\.youtube-nocookie\.com\/embed\//);
  assert.match(script, /loading = "lazy"/);
  assert.match(script, /referrerPolicy = "strict-origin-when-cross-origin"/);
});

test("Published introduction videos load for signed-out visitors", () => {
  const publicRead = script.indexOf('.eq("status", "published")');
  const sessionGate = script.indexOf('if (!sessionResult.data || !sessionResult.data.session) return;');
  assert.ok(publicRead >= 0 && sessionGate > publicRead, "Public feed must load before the signed-in teacher gate");
});
