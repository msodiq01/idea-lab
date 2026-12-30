"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const sql = fs.readFileSync(path.join(root, "supabase/migrations/20261208120000_idea_app_education_profiles.sql"), "utf8");
const access = fs.readFileSync(path.join(root, "assets/idea-access.js"), "utf8");

test("education landing page is publicly viewable without forcing a learner or teacher cabinet", () => {
  assert.match(page, /Bilim olami/);
  assert.match(page, /Ko‘rish uchun ro‘yxatdan o‘tish shart emas/);
  assert.doesNotMatch(page, /educationGate|gateLogin|gateRole|gateProfile|auth\.getSession\(\)/);
  assert.match(page, /assets\/education-design-system\.css/);
  assert.doesNotMatch(page, /assets\/idea-shell\.css/, "Education uses its own design layer instead of the global IDEA LAB shell stylesheet");
  assert.match(page, /assets\/idea-shell\.js/);
  assert.doesNotMatch(page, /IDEALAB_AUTH|idea-auth\.js|auth\.getSession\(\)/);
  assert.match(access, /page==="education\.html"\)return/);
  assert.doesNotMatch(page, /body:not\(\.education-ready\).*display:none/i);
});

test("public education navigation exposes discovery sections before authentication", () => {
  for (const id of ["yonalishlar", "imkoniyatlar", "katalog", "ilmfan"]) {
    assert.match(page, new RegExp('id="' + id + '"'));
  }
  assert.match(page, /href="#yonalishlar"/);
  assert.match(page, /href="#imkoniyatlar"/);
  assert.match(page, /href="#ilmfan"/);
  assert.ok(page.includes("auth.html?next=education-role.html"));
});

test("public catalogue does not fabricate teacher profiles, courses, or activity metrics", () => {
  assert.match(page, /Haqiqiy darslar va ustozlar/);
  assert.match(page, /id="publishedLessonGrid"/);
  assert.match(page, /Faqat moderator tasdiqlagan darslar ko‘rsatiladi/);
  assert.doesNotMatch(page, /Namuna profil|Matematika ustozlari|Dasturlash mutaxassislari|Ingliz tili ustozlari/);
  assert.doesNotMatch(page, /demoSubmit|data-demo|localStorage/);
  assert.equal((page.match(/class="direction"/g) || []).length, 6);
  assert.doesNotMatch(page, /<a class="direction"/, "Unconnected subject cards must not pretend to navigate to a live catalogue");
});

test("education profile table keeps own-row RLS and non-editable teacher verification", () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /user_id = \(select auth\.uid\(\)\)/i);
  assert.match(sql, /teacher_verification_status text not null default 'unverified'/i);
  assert.doesNotMatch(sql, /grant update \([\s\S]*?teacher_verification_status/i);
  assert.match(sql, /primary key \(user_id, role\)/i);
  assert.match(sql, /role in \('student','teacher'\)/i);
});

test("education profile migration does not grant anonymous access or public profile reads", () => {
  assert.match(sql, /revoke all on table idea_app\.education_profiles from public, anon, authenticated/i);
  assert.doesNotMatch(sql, /to anon/i);
  assert.match(sql, /for select to authenticated[\s\S]*?user_id = \(select auth\.uid\(\)\)/i);
});
