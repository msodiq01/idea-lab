"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const classroom = fs.readFileSync(path.join(root, "assets/education-live-classroom.js"), "utf8");
const sessions = fs.readFileSync(path.join(root, "assets/education-sessions.js"), "utf8");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const gateway = fs.readFileSync(path.join(root, "supabase/functions/education-livekit-token/index.ts"), "utf8");

test("education page loads the live classroom module after session management", () => {
  assert.match(page, /assets\/education-sessions\.js/);
  assert.match(page, /assets\/education-live-classroom\.js/);
  assert.ok(page.indexOf("assets/education-live-classroom.js") > page.indexOf("assets/education-sessions.js"));
});

test("classroom obtains a short-lived token from the protected Supabase function", () => {
  assert.match(classroom, /functions\.invoke\("education-livekit-token"/);
  assert.match(classroom, /body: \{ sessionId \}/);
  assert.match(gateway, /ttl: "10m"/);
  assert.match(gateway, /session\.status !== "published"/);
});

test("disconnect removes every remote video tile and cancels pending joins", () => {
  assert.match(classroom, /tile\.dataset\.icTile\.startsWith\(participant\.sid \+ "-"\)/);
  assert.match(classroom, /let joinGeneration = 0/);
  assert.match(classroom, /const attempt = \+\+joinGeneration/);
  assert.match(classroom, /attempt !== joinGeneration/);
});

test("only teachers receive media controls; learners remain view-only", () => {
  assert.match(classroom, /activeRole === "teacher"/);
  assert.match(classroom, /activeRole = data\.role/);
  assert.match(classroom, /data\.role !== "teacher" && data\.role !== "student"/);
  assert.doesNotMatch(classroom, /activeRole = role === "teacher"/);
  assert.match(classroom, /icMic.*hidden = false/);
  assert.match(classroom, /icCamera.*hidden = false/);
  assert.match(classroom, /icShare.*hidden = false/);
  assert.match(classroom, /faqat tomosha qilish/);
  assert.match(gateway, /canPublish: isTeacher/);
  assert.match(gateway, /canPublishData: isTeacher/);
});

test("switching sessions disconnects the previous room before creating another", () => {
  assert.match(classroom, /const previousRoom = room;[\s\S]*room = null;[\s\S]*await previousRoom\.disconnect\(\)/);
  assert.match(classroom, /if \(attempt !== joinGeneration\) return;[\s\S]*ensureDialog\(\)/);
});

test("classroom supports remote tracks, participant updates, and clean disconnect", () => {
  for (const event of ["TrackSubscribed", "TrackUnsubscribed", "ParticipantConnected", "ParticipantDisconnected"]) {
    assert.ok(classroom.includes("RoomEvent." + event), "missing " + event);
  }
  assert.match(classroom, /attemptRoom\.disconnect\(\)/);
  assert.match(classroom, /setScreenShareEnabled/);
});

test("only published teacher lessons and confirmed learner enrollments expose classroom entry", () => {
  assert.match(sessions, /mode === "teacher" && row\.status === "published"/);
  assert.match(sessions, /row\.status === "confirmed" && session\?\.status === "published"/);
  assert.match(sessions, /IDEA_EDU_CLASSROOM\.open\(row\.id, "teacher"\)/);
  assert.match(sessions, /IDEA_EDU_CLASSROOM\.open\(session\.id, "student"\)/);
});

test("closing a classroom invalidates stale joins without unlocking a newer join", () => {
  assert.match(classroom, /joining = false;/);
  assert.match(classroom, /if \(attempt === joinGeneration\) joining = false/);
  assert.match(classroom, /body: \{ sessionId \}/);
  assert.match(classroom, /if \(attempt !== joinGeneration\) return;[\s\S]*const \{ Room, RoomEvent, Track \}/);
  assert.match(classroom, /room !== attemptRoom/);
});

test("reconnect events update classroom state and unexpected disconnect resets controls", () => {
  assert.match(classroom, /RoomEvent\.Reconnecting/);
  assert.match(classroom, /RoomEvent\.Reconnected/);
  assert.match(classroom, /Sinfxonadan uzildingiz\. Qayta kirish uchun darsni qayta oching\./);
  assert.match(classroom, /function resetControls\(\)/);
  assert.match(classroom, /function clearClassroomMedia\(\)/);
  assert.match(classroom, /removeAllListeners\(\)/);
});

test("remote participant disconnect removes audio media elements", () => {
  assert.match(classroom, /audio\.dataset\.icParticipantSid = participant\.sid/);
  assert.match(classroom, /element\.dataset\.icParticipantSid === participant\.sid/);
  assert.match(classroom, /element\.srcObject = null/);
});

test("browser classroom and session scripts parse as valid JavaScript", () => {
  assert.doesNotThrow(() => new vm.Script(classroom, { filename: "education-live-classroom.js" }));
  assert.doesNotThrow(() => new vm.Script(sessions, { filename: "education-sessions.js" }));
});
