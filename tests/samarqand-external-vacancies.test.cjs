"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const source = fs.readFileSync(path.join(root, "assets/idea-external-vacancies.js"), "utf8");
const context = { window: {} };
vm.runInNewContext(source, context, { filename: "idea-external-vacancies.js" });
const listings = context.window.IDEALAB_EXTERNAL_VACANCIES;
const samarqand = listings.filter(job => job.region === "Samarqand viloyati");

test("Samarqand regional external vacancies are included in the career catalogue", () => {
  assert.ok(samarqand.length >= 30, "Samarqand entries should include the existing and newly sourced listings");
});

test("new Samarqand listings include public contact numbers and source links", () => {
  const sourced = samarqand.filter(job => job.date === "Manba 04.12.2026 kuni tekshirildi" || job.date.startsWith("Manba 04.12.2026"));
  assert.ok(sourced.length >= 22);
  assert.ok(sourced.every(job => Array.isArray(job.contacts) && job.contacts.length > 0));
  assert.ok(sourced.every(job => /^https:\/\//.test(job.source)));
});

test("Samarqand sourced listings remain clearly marked as external and not independently verified", () => {
  const sourced = samarqand.filter(job => job.date.startsWith("Manba 04.12.2026"));
  assert.ok(sourced.every(job => /tasdiqlanmagan|tasdiqlang|aniqlashtiring/i.test(job.details)));
  assert.ok(sourced.every(job => job.region === "Samarqand viloyati"));
});
