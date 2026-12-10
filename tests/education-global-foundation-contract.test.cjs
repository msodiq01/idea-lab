const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const docPath = path.join(__dirname, "..", "docs", "IDEA-LAB-GLOBAL-EDUCATION-FOUNDATION.md");
const architecture = fs.readFileSync(docPath, "utf8");

test("IDEA LAB Global foundation records the approved product decisions", () => {
  assert.match(architecture, /free introductory video/i);
  assert.match(architecture, /bookable free live trial/i);
  assert.match(architecture, /Teachers can create groups; learners can also create study groups/i);
  assert.match(architecture, /request withdrawal/i);
});

test("foundation defines secure booking, ledger and payout boundaries", () => {
  assert.match(architecture, /immutable double-entry journal/i);
  assert.match(architecture, /idempotency key/i);
  assert.match(architecture, /single transaction/i);
  assert.match(architecture, /Never accept a client-supplied balance/i);
  assert.match(architecture, /payout_requests/i);
  assert.match(architecture, /No service-role key is shipped to the browser/i);
});

test("foundation keeps AI formative and separates private data", () => {
  assert.match(architecture, /AI-generated formative feedback/i);
  assert.match(architecture, /Teacher dashboards receive appropriate learning summaries/i);
  assert.match(architecture, /All private tables use RLS/i);
  assert.match(architecture, /No staging or production database migration/i);
});

test("foundation includes global timezone and localization contracts", () => {
  assert.match(architecture, /IANA timezone/i);
  assert.match(architecture, /Store locale \(BCP 47\)/i);
  assert.match(architecture, /Use UTC timestamps/i);
});

const directoryPage = fs.readFileSync(path.join(__dirname, "..", "education-teachers.html"), "utf8");
const teacherProfilePage = fs.readFileSync(path.join(__dirname, "..", "education-teacher.html"), "utf8");
const teacherProfileScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-profile.js"), "utf8");
const directoryScript = fs.readFileSync(path.join(__dirname, "..", "assets", "education-teacher-directory.js"), "utf8");
const directoryMigration = fs.readFileSync(path.join(__dirname, "..", "supabase", "migrations", "20261210190000_idea_lab_education_public_teacher_directory.sql"), "utf8");
const educationLanding = fs.readFileSync(path.join(__dirname, "..", "education.html"), "utf8");

test("public teacher directory is discoverable and uses the narrow published-only RPC", () => {
  assert.match(educationLanding, /education-teachers\.html/);
  assert.match(directoryPage, /teacherFilters/);
  assert.match(directoryPage, /education-teacher-directory\.js/);
  assert.match(directoryScript, /idea_lab_list_public_education_teachers/);
  assert.match(directoryScript, /p_limit: PAGE_SIZE/);
  assert.match(directoryScript, /education-teacher\.html\?id=/);
  assert.match(directoryMigration, /security definer/i);
  assert.match(directoryMigration, /set search_path = ''/i);
  assert.match(directoryMigration, /l\.status = 'published'/);
  assert.match(directoryMigration, /l\.published_at is not null/);
});

test("public teacher directory does not expose private identity or fake trust signals", () => {
  assert.doesNotMatch(directoryMigration, /email|phone|user_id.*jsonb_build_object/i);
  assert.doesNotMatch(directoryScript, /service_role|access_token|refresh_token/i);
  assert.match(directoryPage, /shaxsi tekshirilgan, ochiq profili moderator tomonidan tasdiqlangan/);
  assert.match(directoryPage, /Reyting va sharhlar faqat tasdiqlangan darslarda qatnashish/);
  assert.match(directoryMigration, /no internal owner ID or private workflow data/i);
});

test("directory bounds input and paginates without fabricating teachers", () => {
  assert.match(directoryMigration, /p_limit < 1 or p_limit > 48/);
  assert.match(directoryMigration, /p_offset < 0 or p_offset > 10000/);
  assert.match(directoryMigration, /char_length\(v_search\) > 80/);
  assert.match(directoryScript, /Bu qidiruv bo‘yicha hozircha ochiq katalogga kiritilgan o‘qituvchi topilmadi/);
  assert.match(directoryScript, /teachers\.forEach/);
});

test("teacher directory database fixture covers verified publication and private-field isolation", () => {
  const integration = fs.readFileSync(path.join(__dirname, "education-teacher-directory.integration.sql"), "utf8");
  assert.match(integration, /Public Mathematics Teacher/);
  assert.match(integration, /Unverified Physics Teacher/);
  assert.match(integration, /No Published Lesson Teacher/);
  assert.match(integration, /Private owner\/contact data leaked/);
  assert.match(integration, /pagination metadata is inconsistent/);
});

test("public teacher detail page uses only the safe profile RPC", () => {
  assert.match(teacherProfilePage, /education-teacher-profile\.js/);
  assert.match(teacherProfilePage, /teacherProfile/);
  assert.match(teacherProfileScript, /idea_lab_get_public_education_teacher/);
  assert.match(teacherProfileScript, /p_teacher_public_id: teacherId/);
  assert.match(teacherProfileScript, /Tekshiruvdan o‘tgan profil/);
  assert.match(directoryMigration, /idea_lab_get_public_education_teacher/);
  assert.match(directoryMigration, /p.teacher_verified = true/);
  assert.match(directoryMigration, /p.teacher_consent_at is not null/);
  assert.match(directoryMigration, /l.status = 'published'/);
  assert.doesNotMatch(teacherProfileScript, /service_role|access_token|refresh_token/i);
});
