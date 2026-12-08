"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261208200000_idea_app_education_subject_catalog.sql"), "utf8");
const page = fs.readFileSync(path.join(root, "education.html"), "utf8");
const client = fs.readFileSync(path.join(root, "assets/education-catalog.js"), "utf8");
const docs = fs.readFileSync(path.join(root, "docs/education-subject-catalog.md"), "utf8");

test("education subject catalogue creates separate category and subject tables", () => {
  assert.match(migration, /create table if not exists idea_app\.education_subject_categories/i);
  assert.match(migration, /create table if not exists idea_app\.education_subjects/i);
  assert.match(migration, /references idea_app\.education_subject_categories\(id\)/i);
  assert.match(migration, /unique \(category_id, slug\)/i);
});

test("public catalogue uses RLS and only exposes active category and subject metadata", () => {
  assert.match(migration, /alter table idea_app\.education_subject_categories enable row level security/i);
  assert.match(migration, /alter table idea_app\.education_subjects enable row level security/i);
  assert.match(migration, /for select to anon, authenticated[\s\S]*?using \(is_active = true\)/i);
  assert.match(migration, /is_active = true[\s\S]*?c\.is_active = true/i);
  assert.match(migration, /grant select \([\s\S]*?icon_key, sort_order, is_active\s*\)[\s\S]*?to anon, authenticated/i);
  assert.doesNotMatch(migration, /grant (insert|update|delete)[\s\S]*?to (anon|authenticated)/i);
});

test("taxonomy is localized and seeded with six categories and thirty subjects", () => {
  for (const column of ["name_uz", "name_ru", "name_en", "description_uz", "description_ru", "description_en"]) {
    assert.match(migration, new RegExp(column));
  }
  for (const slug of ["exact-sciences", "languages", "it-technology", "social-humanities", "creative-design", "professional-skills"]) {
    assert.ok(migration.includes("'" + slug + "'"), "Missing category " + slug);
    assert.ok(page.includes('data-slug="' + slug + '"'), "Missing fallback category " + slug);
  }
  const subjectSeed = migration.slice(migration.indexOf("insert into idea_app.education_subjects"));
  assert.equal((subjectSeed.match(/\('(?:exact-sciences|languages|it-technology|social-humanities|creative-design|professional-skills)'/g) || []).length, 30);
});

test("public page loads the anonymous catalogue client without forcing authentication", () => {
  assert.match(page, /supabase-js@2\.119\.0/);
  assert.match(page, /assets\/idea-config\.js/);
  assert.match(page, /assets\/education-catalog\.js/);
  assert.match(page, /id="directionGrid"/);
  assert.match(page, /id="catalogStatus"/);
  assert.doesNotMatch(page, /IDEALAB_AUTH|auth\.getSession\(\)/);
});

test("catalogue renderer uses safe text nodes and does not read private profile data", () => {
  assert.doesNotThrow(() => new vm.Script(client), "Catalogue JavaScript syntax must be valid");
  assert.match(client, /document\.createElement/);
  assert.match(client, /textContent/);
  assert.doesNotMatch(client, /innerHTML|education_profiles|auth\.getSession|localStorage/);
  assert.match(client, /persistSession: false/);
  assert.match(client, /from\("education_subject_categories"\)/);
  assert.match(client, /from\("education_subjects"\)/);
});

test("catalogue documentation keeps courses and teacher listings separate from taxonomy", () => {
  assert.match(docs, /Course and teacher listings will be separate/);
  assert.match(docs, /No production migration is applied/);
});
