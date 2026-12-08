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
  assert.ok(fn.includes('["camera", "microphone", "screen_share", "screen_share_audio"]'));
  assert.doesNotMatch(fn, /roomAdmin:\s*true|roomRecord:\s*true|roomCreate:\s*true/);
});

test("room tokens use a stable session-scoped pseudonymous identity", () => {
  assert.match(fn, /async function createParticipantIdentity\(sessionId: string, userId: string, secret: string\)/);
  assert.match(fn, /crypto\.subtle\.importKey\([\s\S]*?name: "HMAC", hash: "SHA-256"/);
  assert.match(fn, /sessionId \+ ":" \+ userId/);
  assert.match(fn, /identity: await createParticipantIdentity\(session\.id, user\.id, livekitApiSecret\)/);
  assert.doesNotMatch(fn, /identity: crypto\.randomUUID\(\)/);
  assert.match(fn, /ttl: "10m"/);
  assert.match(fn, /name: isTeacher \? "O‘qituvchi" : "O‘quvchi"/);
  assert.match(fn, /Cache-Control.*no-store/);
  assert.doesNotMatch(fn, /LIVEKIT_API_SECRET.*education\.html/);
});

test("production LiveKit endpoint must use secure WSS", () => {
  assert.match(fn, /livekitSocketUrl\.protocol !== "wss:"/);
  assert.doesNotMatch(fn, /\/\^wss\?:/);
});

test("room access is time-bounded and server secrets stay in environment variables", () => {
  assert.match(fn, /startsAt - 15 \* 60_000/);
  assert.match(fn, /endsAt \+ 15 \* 60_000/);
  assert.match(fn, /Deno\.env\.get\("LIVEKIT_API_SECRET"\)/);
  assert.match(fn, /Deno\.env\.get\("LIVEKIT_API_KEY"\)/);
});

test("invalid lesson durations and non-finite end times cannot open the classroom window", () => {
  assert.match(fn, /const durationMinutes = Number\(session\.duration_minutes\)/);
  assert.match(fn, /!Number\.isFinite\(durationMinutes\)/);
  assert.match(fn, /durationMinutes <= 0/);
  assert.match(fn, /!Number\.isFinite\(endsAt\)/);
  assert.match(fn, /now < opensAt \|\| now > closesAt/);
});

test("session window helper rejects invalid schedules and enforces both time boundaries", async () => {
  const { isWithinEducationSessionWindow } = await import("../supabase/functions/_shared/education-session-window.mjs");
  const start = Date.parse("2026-12-08T10:00:00.000Z");
  const duration = 60;
  assert.equal(isWithinEducationSessionWindow("not-a-date", duration, start), false);
  assert.equal(isWithinEducationSessionWindow(start, null, start), false);
  assert.equal(isWithinEducationSessionWindow(start, 0, start), false);
  assert.equal(isWithinEducationSessionWindow(start, -1, start), false);
  assert.equal(isWithinEducationSessionWindow(start, "invalid", start), false);
  assert.equal(isWithinEducationSessionWindow(start, duration, start - 15 * 60_000), true);
  assert.equal(isWithinEducationSessionWindow(start, duration, start - 15 * 60_000 - 1), false);
  assert.equal(isWithinEducationSessionWindow(start, duration, start + 75 * 60_000), true);
  assert.equal(isWithinEducationSessionWindow(start, duration, start + 75 * 60_000 + 1), false);
});
