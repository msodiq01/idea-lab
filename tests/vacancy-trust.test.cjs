"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");

const page = read("career.html");
const trust = read("assets/idea-vacancy-trust.js");
const server = read("assets/idea-careers-server.js");
const data = read("assets/idea-data.js");
const external = read("assets/idea-external-vacancies.js");
const migration = read("supabase/migrations/20261205120000_idea_app_vacancy_trust_labels.sql");

test("vacancy trust assets are loaded and parse", () => {
  assert.match(page, /idea-vacancy-trust\.css/);
  assert.match(page, /idea-vacancy-trust\.js/);
  assert.doesNotThrow(() => new vm.Script(trust));
});

test("public vacancy cards separate employer-confirmed, platform, and external origins", () => {
  for (const label of ["Barcha e’lonlar", "Ish beruvchi tasdiqlagan", "IDEA LAB e’lonlari", "Tashqi manbadan"]) {
    assert.ok(trust.includes(label), "missing trust filter: " + label);
  }
  assert.match(server, /node\.dataset\.ilEmployerConfirmed=job\.employer_confirmed_at\?/);
  assert.match(external, /dataset\.ilExternalVacancy/);
  assert.match(trust, /dataset\.ilExternalVacancy/);
});

test("moderator confirmation is separate from publication approval", () => {
  assert.match(server, /Ish beruvchi tasdig‘ini qayd etish/);
  assert.match(server, /setJobEmployerConfirmation\(/);
  assert.match(data, /idea_lab_set_job_employer_confirmation/);
  assert.match(migration, /role in \('admin','moderator'\)/i);
  assert.match(migration, /employer_confirmed_at/);
  assert.match(migration, /employer_confirmation_note/);
});

test("public view exposes confirmation time but not private moderator audit details", () => {
  const publicView = migration.split("create or replace view public.idea_lab_public_job_directory")[1].split("grant select on public.idea_lab_public_job_directory")[0];
  assert.match(publicView, /j\.employer_confirmed_at/);
  assert.doesNotMatch(publicView, /employer_confirmed_by|employer_confirmation_note/);
});

test("external cards do not republish contact details without explicit permission", () => {
  assert.match(external, /job\.contact_public_consent === true/);
  assert.match(external, /kontakt ma’lumoti manbadan ko‘chirilmagan/);
});
