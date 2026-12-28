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
  assert.match(page, /\/api\/supabase-sdk\.js\?v=/);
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


const lessonCatalogueMigration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261210181000_idea_lab_education_public_lesson_catalogue.sql"), "utf8"
);

test("education landing page renders only the public approved lesson catalogue", () => {
  assert.match(page, /id="publishedLessonGrid"/);
  assert.match(page, /id="lessonCatalogStatus"/);
  assert.match(client, /idea_lab_list_published_education_lessons/);
  assert.match(page, /Faqat moderator tasdiqlagan darslar ko‘rsatiladi/);
  assert.match(client, /lesson\.description/);
});

test("public lesson catalogue is invoker-secured and exposes only published safe fields", () => {
  assert.match(lessonCatalogueMigration, /status='published' and published_at is not null/i);
  assert.match(lessonCatalogueMigration, /for select to anon, authenticated[\s\S]*?using \(status='published' and published_at is not null\)/i);
  assert.match(lessonCatalogueMigration, /security invoker/i);
  assert.match(lessonCatalogueMigration, /grant select \([\s\S]*?published_at\s*\)[\s\S]*?on idea_app\.education_teacher_lessons to anon, authenticated/i);
  assert.match(lessonCatalogueMigration, /revoke all on function public\.idea_lab_list_published_education_lessons[\s\S]*?grant execute[\s\S]*?to anon,authenticated/i);
  assert.doesNotMatch(lessonCatalogueMigration, /teacher_user_id|moderation_note|reviewed_by/i);
});

const publicTeacherEligibilityMigration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261211100000_idea_lab_education_catalogue_requires_public_teacher.sql"), "utf8"
);

test("effective public lesson catalogue requires verified consented published teacher profiles", () => {
  assert.match(publicTeacherEligibilityMigration, /education_teacher_is_public\(p_teacher_user_id uuid\)/i);
  for (const condition of ["publication_state = 'published'", "teacher_verified = true", "moderator_approved_at is not null", "teacher_consent_at is not null", "published_at is not null"]) {
    assert.ok(publicTeacherEligibilityMigration.includes(condition), "Missing public teacher condition: " + condition);
  }
  assert.match(publicTeacherEligibilityMigration, /create policy education_teacher_lessons_public_published_read[\s\S]*?education_teacher_is_public\(teacher_user_id\)/i);
  assert.match(publicTeacherEligibilityMigration, /create or replace function public\.idea_lab_list_published_education_lessons[\s\S]*?security definer/i);
  assert.match(publicTeacherEligibilityMigration, /'lesson_id',l\.id[\s\S]*?'published_at',l\.published_at/i);
  assert.doesNotMatch(publicTeacherEligibilityMigration, /'teacher_user_id'|'moderation_note'|'reviewed_by'/i);
  assert.match(publicTeacherEligibilityMigration, /revoke all on function idea_private\.education_teacher_is_public\(uuid\)[\s\S]*?grant execute[\s\S]*?to anon, authenticated/i);
});

const lessonTeacherLinksMigration = fs.readFileSync(
  path.join(root, "supabase/migrations/20261211110000_idea_lab_education_catalogue_teacher_links.sql"), "utf8"
);

test("public lesson cards include a safe link to the approved public teacher profile", () => {
  assert.match(lessonTeacherLinksMigration, /profile\.public_id as teacher_public_id/i);
  assert.match(lessonTeacherLinksMigration, /profile\.display_name as teacher_display_name/i);
  assert.match(lessonTeacherLinksMigration, /join idea_app\.education_teacher_public_profiles profile/i);
  assert.match(lessonTeacherLinksMigration, /idea_private\.education_teacher_is_public\(lesson\.teacher_user_id\)/i);
  assert.match(lessonTeacherLinksMigration, /'teacher_public_id', l\.teacher_public_id/i);
  assert.match(lessonTeacherLinksMigration, /'teacher_display_name', l\.teacher_display_name/i);
  assert.doesNotMatch(lessonTeacherLinksMigration, /'teacher_user_id'|'moderation_note'|'reviewed_by'/i);
  assert.match(client, /teacher_public_id/);
  assert.match(client, /education-teacher\.html\?id=/);
  assert.match(client, /teacher_display_name/);
  assert.match(page, /lesson-teacher-link:focus-visible/);
});

test("public lesson catalogue exposes a retry action after RPC or network failure", () => {
  assert.match(client, /function showLessonCatalogError\(client, message\)/);
  assert.match(client, /make\("button", "btn btn-secondary", "Qayta yuklash"\)/);
  assert.match(client, /response\.error\)[\s\S]*?showLessonCatalogError/);
  assert.match(client, /catch \(_\)[\s\S]*?showLessonCatalogError/);
});
