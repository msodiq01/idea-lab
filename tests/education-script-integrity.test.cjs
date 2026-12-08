"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const page = fs.readFileSync(path.join(__dirname, "../education.html"), "utf8");

test("education page has balanced, valid script tags", () => {
  const openings = page.match(/<script\\b/gi) || [];
  const closings = page.match(/<\\/script>/gi) || [];
  assert.equal(openings.length, closings.length, "Har bir script tegi to‘g‘ri yopilishi kerak");
  assert.doesNotMatch(page, /<\\\\\\/script>/i, "HTML ichida escape qilingan script yopilishi qolmasligi kerak");
});

test("all inline education scripts pass JavaScript syntax parsing", () => {
  const scripts = [...page.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
  assert.ok(scripts.length >= 2, "Ta’lim sahifasining inline skriptlari topilishi kerak");
  for (const [index, match] of scripts.entries()) {
    if (match[1].trim()) assert.doesNotThrow(() => new vm.Script(match[1]), `Inline script #${index + 1} sintaksisi`);
  }
});
