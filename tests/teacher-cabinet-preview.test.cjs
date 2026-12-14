"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "..", "teacher-cabinet.html"), "utf8");

test("teacher cabinet preview is clearly marked as disconnected and does not query or persist data", () => {
  assert.match(html, /Interfeys ko‘rib chiqish uchun/);
  assert.match(html, /ma’lumotlar bazasiga ulanmagan/);
  assert.doesNotMatch(html, /supabase\.createClient|from\(['"]education_profiles|localStorage|sessionStorage|fetch\(/i);
});

test("teacher cabinet preview includes the agreed workspace navigation in order", () => {
  const labels = ["Umumiy ko‘rinish", "Mening profilim", "Fanlar", "Dars jadvali", "Darslar", "Xabarlar", "Bildirishnomalar", "Ommaviy profil"];
  let last = -1;
  for (const label of labels) {
    const next = html.indexOf(label, last + 1);
    assert.ok(next > last, "missing or out-of-order navigation item: " + label);
    last = next;
  }
});

test("teacher cabinet preview has honest unknown and empty states, no fake counters", () => {
  assert.match(html, /Profil holatini aniqlab bo‘lmadi/);
  assert.match(html, /Faoliyat tarixi hali mavjud emas/);
  assert.doesNotMatch(html, /\b\d+\s*(o‘quvchi|dars|reyting|so‘m)\b/i);
});

test("teacher cabinet preview is responsive and accessible", () => {
  assert.match(html, /name="viewport"/);
  assert.match(html, /aria-label="Kabinet navigatsiyasi"/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /@media\(max-width:420px\)/);
  assert.match(html, /prefers-reduced-motion/);
});

test("teacher cabinet links the profile section and next-step action to the non-persistent form preview", () => {
  assert.match(html, /href="teacher-profile\.html"/);
  assert.match(html, /Mening profilim · ko‘rib chiqish/);
  assert.match(html, /Profil formasini ko‘rish/);
});

 
test("teacher cabinet shell assets are separated by real HTML line breaks", () => {
  assert.equal(html.includes(String.raw\`\n\`), false);
  assert.ok(html.includes('assets/idea-shell.css'));
  assert.ok(html.includes('assets/idea-shell.js'));
});
 
test("teacher cabinet shell assets are separated by real HTML line breaks", () => {
  assert.equal(html.includes("\\n"), false);
  assert.ok(html.includes("assets/idea-shell.css"));
  assert.ok(html.includes("assets/idea-shell.js"));
});
