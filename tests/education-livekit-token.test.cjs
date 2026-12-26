"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const fn = fs.readFileSync(path.join(root, "supabase/functions/education-livekit-token/index.ts"), "utf8");
const config = fs.readFileSync(path.join(root, "supabase/config.toml"), "utf8");

test("live classroom token endpoint requires gateway JWT verification and validates the user session", () => {
  assert.ok(config.includes("[functions.education-livekit-token]"));
  assert.ok(config.includes("verify_jwt = true"));
  assert.ok(fn.includes("supabase.auth.getUser(accessToken)"));
  assert.ok(fn.includes("Authorization: authorization"));
  assert.ok(fn.includes("isUuid(sessionId)"));
});

test("only published sessions and authorized participants can receive room tokens", () => {
  assert.ok(fn.includes('session.status !== "published"'));
  assert.ok(fn.includes("session.teacher_id === user.id"));
  assert.ok(fn.includes("teacher_verification_status"));
  assert.ok(fn.includes('user.app_metadata?.education_teacher_pilot === true'));
  assert.ok(fn.includes('.eq("status", "confirmed")'));
  assert.ok(fn.includes("Faqat tasdiqlangan o‘quvchilar darsxonaga kira oladi"));
  assert.ok(fn.includes("!profile"));
});

test("student tokens are subscribe-only and teacher publishing is restricted to class media", () => {
  assert.ok(fn.includes("canSubscribe: true"));
  assert.ok(fn.includes("canPublish: isTeacher"));
  assert.ok(fn.includes("canPublishData: isTeacher"));
  assert.ok(fn.includes("canPublishSources: isTeacher"));
  assert.ok(fn.includes('["camera", "microphone", "screen_share", "screen_share_audio"]'));
  assert.doesNotMatch(fn, /roomAdmin:\\s*true|roomRecord:\\s*true|roomCreate:\\s*true/);
});

test("room tokens use stable session-scoped pseudonymous identities", () => {
  assert.ok(fn.includes("async function createParticipantIdentity(sessionId: string, userId: string, secret: string)"));
  assert.ok(fn.includes('sessionId + ":" + userId'));
  assert.ok(fn.includes("identity: await createParticipantIdentity(session.id, user.id, livekitApiSecret)"));
  assert.ok(!fn.includes("identity: crypto.randomUUID()"));
  assert.ok(fn.includes('ttl: "10m"'));
  assert.ok(fn.includes('name: isTeacher ? "O‘qituvchi" : "O‘quvchi"'));
  assert.ok(fn.includes('"Cache-Control": "no-store"'));
  assert.ok(!fn.includes("LIVEKIT_API_SECRET") || !fs.readFileSync(path.join(root, "education.html"), "utf8").includes("LIVEKIT_API_SECRET"));
});

test("room access is time-bounded, uses validated schedules, and requires secure WSS", () => {
  assert.ok(fn.includes("isWithinEducationSessionWindow(session.starts_at, session.duration_minutes)"));
  assert.ok(fn.includes('Deno.env.get("LIVEKIT_API_SECRET")'));
  assert.ok(fn.includes('Deno.env.get("LIVEKIT_API_KEY")'));
  assert.ok(fn.includes('livekitSocketUrl.protocol !== "wss:"'));
});

test("session window helper rejects malformed schedules and enforces both boundaries", async () => {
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
