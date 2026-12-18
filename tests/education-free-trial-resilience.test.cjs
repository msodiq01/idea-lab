"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, "assets", name), "utf8");

test("teacher free-trial UI recovers from network failures", () => {
  const source = read("education-teacher-free-trials.js");
  assert.match(source, /async function loadSlots\(\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)/);
  assert.match(source, /catch\s*\(_\)\s*\{[\s\S]*?cancel\.disabled = false/);
  assert.match(source, /finally\s*\{\s*createButton\.disabled = false/);
  assert.match(source, /tarmoq xatosi/i);
});

test("student booking history and cancellation recover from network failures", () => {
  const source = read("education-student-free-trials.js");
  assert.match(source, /async function loadBookings\(client\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)/);
  assert.match(source, /catch\s*\(_\)\s*\{[\s\S]*?cancel\.disabled = false/);
  assert.match(source, /init\(\)\.catch/);
});

test("teacher intro-video loading and archive actions recover from network failures", () => {
  const source = read("education-teacher-intro-video.js");
  assert.match(source, /async function load\(\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)/);
  assert.match(source, /catch\s*\(_\)\s*\{[\s\S]*?archive\.disabled = false/);
  assert.match(source, /finally\s*\{\s*submitButton\.disabled = false/);
});

test("moderator queue and review actions recover from network failures", () => {
  const source = read("education-teacher-intro-moderation.js");
  assert.match(source, /async function loadQueue\(\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)/);
  assert.match(source, /catch\s*\(_\)\s*\{[\s\S]*?approve\.disabled = false/);
  assert.match(source, /catch\s*\(_\)\s*\{[\s\S]*?reject\.disabled = false/);
  assert.match(source, /init\(\)\.catch/);
});


test("teacher and learner trial history errors expose a real retry control", () => {
  const teacher = read("education-teacher-free-trials.js");
  const student = read("education-student-free-trials.js");
  assert.match(teacher, /function showSlotsLoadError\([\s\S]*?retry\.addEventListener\("click", \(\) =>[\s\S]*?loadSlots\(\)/);
  assert.match(student, /function showBookingsLoadError\(client, message\)[\s\S]*?retry\.addEventListener\("click", \(\) =>[\s\S]*?loadBookings\(client\)/);
  assert.match(teacher, /showSlotsLoadError\("Server bilan bog‘lanib bo‘lmadi/);
  assert.match(student, /showBookingsLoadError\(client, "Ma’lumot vaqtincha mavjud emas\."/);
});


test("public teacher profile keeps its content available when optional RPCs fail", () => {
  const source = read("education-teacher-public-detail.js");
  assert.match(source, /async function loadIntroVideo\(client, teacherId\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)[\s\S]*?return;/);
  assert.match(source, /function showTrialSlotsError\(client, teacherId\)[\s\S]*?retry\.addEventListener\("click"/);
  assert.match(source, /async function loadTrialSlots\(client, teacherId\)[\s\S]*?try\s*\{[\s\S]*?catch\s*\(_\)[\s\S]*?showTrialSlotsError\(client, teacherId\)/);
});
