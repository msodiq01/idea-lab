"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const page = fs.readFileSync(path.join(__dirname, "../education.html"), "utf8");

test("public education page keeps HTML script tags balanced", () => {
  const openings = page.match(/<script\b/gi) || [];
  const closings = page.match(/<\/script>/gi) || [];
  assert.equal(openings.length, closings.length, "Har bir script tegi to‘g‘ri yopilishi kerak");
});

test("public education discovery page does not require client scripts to browse", () => {
  const scripts = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 0, "Ochiq tanishuv sahifasi kabinet yoki auth skriptlariga bog‘liq bo‘lmasligi kerak");
  assert.match(page, /href="#yonalishlar"/);
  assert.match(page, /href="#imkoniyatlar"/);
});
