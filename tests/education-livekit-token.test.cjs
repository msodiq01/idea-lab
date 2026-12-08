"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const fn = fs.readFileSync(path.join(__dirname, "..", "supabase/functions/education-livekit-token/index.ts"), "utf8");
const config = fs.readFileSync(path.join(__dirname, "..", "supabase/config.toml"), "utf8");

test("live classroom token endpoint requires gateway JWT verification and validates the user session", () => {
  assert.match(config, /\[functions\.education-livekit-token\][\s\S]*?verify_jwt = true/);
  assert.match(fn, /supabase\.auth\.getUser\(accessToken\)/);
  assert.match(fn, /Authorization: authorization/);
  assert.match(fn, /isUuid\(sessionId\)/);
});

test("only published sessions can issue a room token", () => {
  assert.match(fn, /session\.status !== "published"/);
  assert.match(fn, /session\.teacher_id === user\.id/);
  assert.match(fn, /teacher_verification_status/);
  assert.match(fn, /status", "confirmed"/);
});

test("student tokens are subscribe-only and teacher publishing is restricted to class media", () => {
  assert.match(fn, /canSubscribe: true/);
  assert.match(fn, /canPublish: isTeacher/);
  assert.match(fn, /canPublishData: isTeacher/);
  assert.ok(fn.includes("canPublishSources: isTeacher"));
  assert.ok(fn.includes('["camera", "microphone", "screen_share", "screen_share_audio"] as Parameters'));
  assert.doesNotMatch(fn, /roomAdmin:\s*true|roomRecord:\s*true|roomCreate:\s*true/);
});

test("room tokens are short-lived and do not expose personal identifiers", () => {
  assert.match(fn, /identity: crypto\.randomUUID\(\)/);
  assert.match(fn, /ttl: "10m"/);
  assert.match(fn, /name: isTeacher \? "O‘qituvchi" : "O‘quvchi"/);
  assert.match(fn, /Cache-Control.*no-store/);
  assert.doesNotMatch(fn, /LIVEKIT_API_SECRET.*education\.html/);
});

test("room access is time-bounded and server secrets stay in environment variables", () => {
  assert.match(fn, /startsAt - 15 \* 60_000/);
  assert.match(fn, /endsAt \+ 15 \* 60_000/);
  assert.match(fn, /Deno\.env\.get\("LIVEKIT_API_SECRET"\)/);
  assert.match(fn, /Deno\.env\.get\("LIVEKIT_API_KEY"\)/);
});
