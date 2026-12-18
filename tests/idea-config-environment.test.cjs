"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync("assets/idea-config.js", "utf8");

test("IDEA LAB Vercel Preview uses the isolated staging Supabase project", () => {
  const window = { location: { hostname: "idea-lab-preview-ab12cd3-msodiq01.vercel.app" } };
  vm.runInNewContext(source, { window });
  assert.equal(window.IDEALAB_ENVIRONMENT, "staging");
  assert.equal(window.IDEALAB_CONFIG.environment, "staging");
  assert.equal(window.IDEALAB_CONFIG.url, "https://qyvoukgucxazdqxndptg.supabase.co");
  assert.ok(Object.isFrozen(window.IDEALAB_CONFIG));
});

test("production host keeps the production Supabase project", () => {
  const window = { location: { hostname: "ideallab.uz" } };
  vm.runInNewContext(source, { window });
  assert.equal(window.IDEALAB_ENVIRONMENT, "production");
  assert.equal(window.IDEALAB_CONFIG.environment, "production");
  assert.equal(window.IDEALAB_CONFIG.url, "https://hfxkiudvlmibpffrppzc.supabase.co");
});

test("GitHub Pages host does not accidentally point to staging", () => {
  const window = { location: { hostname: "msodiq01.github.io" } };
  vm.runInNewContext(source, { window });
  assert.equal(window.IDEALAB_ENVIRONMENT, "production");
  assert.equal(window.IDEALAB_CONFIG.url, "https://hfxkiudvlmibpffrppzc.supabase.co");
});

test("unrecognized preview hosts do not match the staging allowlist", () => {
  const window = { location: { hostname: "random-preview.vercel.app" } };
  vm.runInNewContext(source, { window });
  assert.equal(window.IDEALAB_ENVIRONMENT, "production");
  assert.equal(window.IDEALAB_CONFIG.url, "https://hfxkiudvlmibpffrppzc.supabase.co");
});
