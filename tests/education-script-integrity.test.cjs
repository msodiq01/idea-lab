"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const page = fs.readFileSync(path.join(__dirname, "../education.html"), "utf8");

test("education page keeps HTML script tags balanced", () => {
  const openings = page.match(/<script\\b/gi) || [];
  const closings = page.match(/<\\/script>/gi) || [];
  assert.equal(openings.length, closings.length, "Har bir script tegi to‘g‘ri yopilishi kerak");
});

test("public education discovery uses shared navigation without inline application scripts", () => {
  const scripts = [...page.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
  assert.equal(scripts.length, 1, "Faqat umumiy navigatsiya skripti yuklanishi kerak");
  assert.equal(scripts[0][1].trim(), "", "Ochiq katalogda auth yoki kabinet inline logikasi bo‘lmasligi kerak");
  assert.match(page, /assets\\/idea-shell\\.css/);
  assert.match(page, /assets\\/idea-shell\\.js/);
});
