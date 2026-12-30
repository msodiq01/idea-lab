"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "teacher-cabinet.html"), "utf8");

test("teacher cabinet shows the staged server-backed profile and settings state", () => {
  assert.match(html, /Profil, dars sozlamalari va darslar serverda saqlanadi/);
  assert.doesNotMatch(html, /staging bazasiga qo‘llanmaguncha bu sozlamalar saqlanmaydi/);
  assert.match(html, /Darslarim/);
  assert.match(html, /getEducationTeacherProfile/);
  assert.match(html, /saveEducationTeacherProfile/);
  assert.match(html, /getEducationTeacherSettings/);
  assert.match(html, /saveEducationTeacherSettings/);
  assert.match(html, /teacher-lessons-panel/);
  assert.match(html, /getEducationTeacherLessons/);
  assert.match(html, /saveEducationTeacherLesson/);
  assert.match(html, /archiveEducationTeacherLesson/);
  assert.match(html, /submitEducationTeacherLesson/);
  assert.match(html, /teacher-moderation-panel/);
  assert.match(html, /reviewEducationTeacherLesson/);
  assert.match(html, /E’lon qilish/);
  assert.match(html, /Tuzatishga qaytarish/);
  assert.match(html, /Ochiq katalogda ko‘rinishi o‘qituvchi profilingizning nashr holatiga ham bog‘liq/);
  assert.match(html, /id="teacherModerationNav" hidden/);
  assert.match(html, /moderationNav\.hidden=false/);
  assert.match(html, /education\.html#katalog/);
  assert.doesNotMatch(html, /supabase\.createClient|from\(['"]education_profiles|localStorage|sessionStorage|fetch\(/i);
});

test("teacher cabinet preview includes the agreed workspace navigation in order", () => {
  const labels = ["Umumiy ko‘rinish", "Mening profilim", "Fanlar", "Tillar", "Dars formatlari", "Dars jadvali", "Bepul sinov darslari", "Tanishuv videosi", "Darslarim", "So‘rovlar va xabarlar", "Bildirishnomalar · keyingi bosqich", "Ommaviy profil"];
  let last = -1;
  for (const label of labels) {
    const next = html.indexOf(label, last + 1);
    assert.ok(next > last, "missing or out-of-order navigation item: " + label);
    last = next;
  }
});

test("teacher cabinet preview has honest unknown and empty states, no fake counters", () => {
  assert.match(html, /Profil ma’lumotlari serverdan yuklanmoqda/);
  assert.match(html, /Hozircha bo‘sh vaqt belgilanmagan/);
  assert.doesNotMatch(html, /\b\d+\s*(o‘quvchi|dars|reyting|so‘m)\b/i);
});

test("teacher cabinet preview is responsive and accessible", () => {
  assert.match(html, /name="viewport"/);
  assert.match(html, /aria-label="Kabinet navigatsiyasi"/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /@media\(max-width:420px\)/);
  assert.match(html, /prefers-reduced-motion/);
});
