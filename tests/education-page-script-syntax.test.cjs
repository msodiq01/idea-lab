"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const pagePath = path.join(__dirname, "..", "education.html");
const html = fs.readFileSync(pagePath, "utf8");

test("all inline JavaScript blocks in the Education page parse successfully", () => {
  const blocks = [];
  const pattern = /<script\\b([^>]*)>([\\s\\S]*?)<\\/script\\s*>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    if (/\\bsrc\\s*=/.test(match[1])) continue;
    const source = match[2].trim();
    if (source) blocks.push(source);
  }

  assert.ok(blocks.length > 0, "expected at least one inline script block");
  blocks.forEach((source, index) => {
    assert.doesNotThrow(
      () => new vm.Script(source, { filename: "education.html:inline-script-" + (index + 1) }),
      "inline script " + (index + 1) + " must be valid JavaScript"
    );
  });
});
