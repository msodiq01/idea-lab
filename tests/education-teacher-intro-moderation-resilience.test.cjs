"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(
  path.resolve(__dirname, "../assets/education-teacher-intro-moderation.js"),
  "utf8"
);

test("teacher intro moderation script parses", () => {
  assert.doesNotThrow(() => new vm.Script(source));
});

test("moderation queue offers retry after RPC and network failures", () => {
  assert.match(source, /function showRetry\(/);
  assert.match(source, /showRetry\("Server bilan bog‘lanib bo‘lmadi/);
  assert.match(source, /showRetry\("Video tekshiruv navbatini olish muvaffaqiyatsiz/);
  assert.match(source, /button\.addEventListener\("click"/);
  assert.match(source, /await retryAction\(\)/);
});

test("moderator permission lookup failures can be retried without exposing the queue to unauthorized users", () => {
  assert.match(source, /showRetry\("Moderator ruxsatini serverdan tekshirib bo‘lmadi\.", init\)/);
  assert.match(source, /if \(access\.data !== true\) return;/);
  assert.match(source, /panel\.hidden = false/);
});

test("queue retries do not bypass server-side moderator checks", () => {
  assert.match(source, /idea_lab_list_pending_education_teacher_intro_videos/);
  assert.match(source, /isEducationModerator\(\)/);
  assert.doesNotMatch(source, /service_role|access_token|refresh_token/i);
});
