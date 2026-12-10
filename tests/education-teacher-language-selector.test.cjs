"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");

test("teacher cabinet exposes a separate language section and navigation link", () => {
  assert.match(html, /id="languagesNav"/);
  assert.match(html, /href="#languages-panel"/);
  assert.match(html, /id="languages-panel"/);
  assert.match(html, /id="language-list"/);
  assert.match(html, /id="language-search"/);
});

test("teacher language selector includes localized common language options", () => {
  for (const label of ["O‘zbek tili", "Rus tili", "Ingliz tili", "Turk tili", "Arab tili", "Xitoy tili"]) {
    assert.ok(html.includes(label), "Missing language option: " + label);
  }
  assert.match(html, /const options=\[/);
});

test("teacher language selector enforces ten unique in-memory selections", () => {
  assert.match(html, /const selected=new Map\(\)/);
  assert.match(html, /selected\.size<10/);
  assert.match(html, /selected\.has\(code\)/);
  assert.match(html, /10 ta til tanlandi/);
});

test("teacher language selector provides search, remove, and accessible selection states", () => {
  assert.match(html, /aria-pressed/);
  assert.match(html, /aria-label="Tanlangan tillar"/);
  assert.match(html, /aria-label",label\+" ni olib tashlash"/);
  assert.match(html, /addEventListener\("input",render\)/);
});

test("teacher language selector does not write to Supabase or profile tables", () => {
  const languageScript = html.split("<script>").slice(1).map(part => part.split("</script>")[0]).find(source => source.includes("const options=["));
  assert.ok(languageScript);
  assert.doesNotMatch(languageScript, /IDEALAB_DATA|IDEALAB_AUTH|education_profiles|\.insert\(|\.update\(|\.upsert\(/);
  assert.match(html, /Tanlov hozircha serverga yuborilmaydi/);
});

test("teacher language selector inline JavaScript is syntactically valid", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index }));
  });
});
