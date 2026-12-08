"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const page = fs.readFileSync(path.join(__dirname, "..", "education.html"), "utf8");

test("education workspace keeps the brand, cabinet entry and home link in the top bar", () => {
  const header = page.match(/<header class="topbar">([\s\S]*?)<\/header>/)?.[1] || "";
  assert.match(header, /class="brand"/);
  assert.match(header, /class="back" href="index\.html"/);
  assert.match(header, /id="openEducationCabinet"/);
  assert.doesNotMatch(header, /Ustozlar|Kurslar|Qanday ishlaydi/);
});

test("education sidebar exposes the main learner workspace destinations", () => {
  const sidebar = page.match(/<aside class="edu-sidebar"[\s\S]*?<\/aside>/)?.[0] || "";
  for (const id of ["top", "kabinet", "ochiq-darslar", "darslar", "jadval", "ustozlar", "videoDarslar", "kurslar", "testlar", "xabarlar", "ilmfan"]) {
    assert.match(sidebar, new RegExp('href="#' + id + '"'));
    assert.match(page, new RegExp('id="' + id + '"'));
  }
});

test("workspace dashboard is populated from the selected saved education profile", () => {
  assert.match(page, /function enterWorkspace\(role\)/);
  assert.match(page, /profiles\.find\(item=>item\.role===role\)/);
  assert.match(page, /workspaceName/);
  assert.match(page, /workspaceSubjects/);
  assert.match(page, /workspaceStatus/);
});

test("sidebar navigation has responsive mobile layout and active-link feedback", () => {
  assert.match(page, /@media\(max-width:760px\)[\s\S]*?edu-sidebar/);
  assert.ok(page.includes("document.querySelectorAll(\".edu-side-nav a\").forEach"));
  assert.match(page, /edu-side-nav a'\)\.forEach\(link=>link\.addEventListener\('click'/);
});

test("learner lesson, schedule and open-session panels are connected to live data containers", () => {
  for (const id of ["darslar", "studentEnrollmentsList", "jadval", "studentScheduleList", "ochiq-darslar", "openSessionsList"]) {
    assert.ok(page.includes('id="' + id + '"'), "missing education panel: " + id);
  }
  assert.ok(page.includes('id="testlar"') && page.includes("test yoki topshiriq biriktirilmagan"));
  assert.ok(page.includes('id="xabarlar"') && page.includes("Hozircha yangi xabarlar yo‘q"));
});;;

test("teacher and student workspaces expose only their role-specific navigation", () => {
  assert.match(page, /data-teacher-only hidden/);
  assert.match(page, /data-student-only/);
  assert.match(page, /document\.querySelectorAll\("\[data-teacher-only\]"\)[\s\S]*?link\.hidden=!teacher/);
  assert.match(page, /document\.querySelectorAll\("\[data-student-only\]"\)[\s\S]*?link\.hidden=teacher/);
  assert.match(page, /id="teacherWorkspace" hidden/);
  assert.match(page, /id="ustoz-darslar" data-teacher-section hidden/);
  assert.match(page, /id="ustoz-oquvchilar" data-teacher-section hidden/);
  assert.match(page, /teacher_verification_status/);
});

test("teacher dashboard connects real session and enrollment management without exposing contact details", () => {
  assert.match(page, /Faol mashg‘ulotlar · ulanish kutilmoqda/);
  assert.match(page, /O‘quvchilar · ulanish kutilmoqda/);
  assert.match(page, /id="educationSessionForm"/);
  assert.match(page, /id="teacherSessionsList"/);
  assert.match(page, /id="teacherStudentsList"/);
  assert.match(page, /Telefon raqami va boshqa shaxsiy aloqa ma’lumotlari/);
});

test("learner cabinet shows profile, learning goal, languages, availability and real lesson counters", () => {
  for (const id of [
    "workspaceAvatar", "workspaceLevel", "workspaceGoal", "workspaceLanguages",
    "workspaceAvailability", "workspaceBio", "studentConfirmedCount",
    "studentPendingCount", "studentAvailableCount", "studentNextLesson"
  ]) assert.ok(page.includes('id="' + id + '"'), "missing learner cabinet field: " + id);
  assert.match(page, /student-cabinet-links/);
  assert.match(page, /Tasdiqlangan darslar/);
  assert.match(page, /Javob kutilayotgan so‘rovlar/);
});

test("learner cabinet metrics come from Supabase enrollment and published-session records", () => {
  const sessions = fs.readFileSync(path.join(__dirname, "..", "assets/education-sessions.js"), "utf8");
  assert.match(sessions, /confirmedCount: confirmed\.length/);
  assert.match(sessions, /pendingCount: mine\.filter\(\(row\) => row\.status === "pending"\)\.length/);
  assert.match(sessions, /availableCount: available\.length/);
  assert.match(sessions, /nextLesson: upcoming\[0\] \|\| null/);
  assert.match(sessions, /idea:education-student-summary/);
  assert.match(page, /idea:education-student-summary/);
  assert.match(page, /title\.textContent = data\.nextLesson\.title/);
});
