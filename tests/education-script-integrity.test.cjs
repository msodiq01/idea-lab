"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const page = fs.readFileSync(path.join(__dirname, "../education.html"), "utf8");

test("education page keeps HTML script tags balanced", () => {
  const openings = page.match(/<script\b/gi) || [];
  const closings = page.match(/<\/script>/gi) || [];
  assert.equal(openings.length, closings.length, "Har bir script tegi to‘g‘ri yopilishi kerak");
});

test("public education catalogue loads ordered external scripts and no inline application logic", () => {
  const scripts = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 5, "SDK, public config, catalogue client, shared shell, and teacher video module should load");
  for (const [index, match] of scripts.entries()) {
    assert.equal(match[1].trim(), "", "External script #" + (index + 1) + " must not contain inline code");
  }
  assert.ok(page.indexOf("/api/supabase-sdk.js") < page.indexOf("assets/idea-config.js"));
  assert.ok(page.indexOf("assets/idea-config.js") < page.indexOf("assets/education-catalog.js"));
  assert.ok(page.indexOf("assets/education-catalog.js") < page.indexOf("assets/idea-shell.js"));
  assert.ok(page.indexOf("assets/education-videos.js") < page.indexOf("assets/idea-shell.js"));
  assert.match(page, /id="directionGrid"/);
  assert.match(page, /id="catalogStatus"/);
});
