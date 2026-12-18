const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationsDir = path.join(__dirname, "..", "supabase", "migrations");

test("Supabase migration version prefixes are unique", () => {
  const files = fs.readdirSync(migrationsDir).filter((name) => name.endsWith(".sql"));
  const byVersion = new Map();

  for (const file of files) {
    const match = file.match(/^(\d{8}|\d{14})_.+\.sql$/);
    assert.ok(match, "Migration filename must begin with a 14-digit version: " + file);
    const version = match[1];
    const entries = byVersion.get(version) || [];
    entries.push(file);
    byVersion.set(version, entries);
  }

  const duplicates = [...byVersion.entries()].filter(([, entries]) => entries.length > 1);
  assert.deepEqual(duplicates, [], "Migration version prefixes must be unique");
});
