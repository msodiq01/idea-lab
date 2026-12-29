"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const config = fs.readFileSync(path.join(root, "supabase", "config.toml"), "utf8");
const runbook = fs.readFileSync(path.join(root, "supabase", "verification", "supplier-verification-staging-runbook.md"), "utf8");

test("sensitive Edge Functions keep Supabase gateway JWT verification enabled", () => {
  assert.match(config, /\[functions\.supplier-verification-admin\]\s*verify_jwt\s*=\s*true/);
  assert.match(config, /\[functions\.supplier-verification-evidence\]\s*verify_jwt\s*=\s*true/);
  assert.match(config, /\[functions\.education-livekit-token\][\s\S]*?verify_jwt\s*=\s*false/);
});

test("staging deployment commands target the explicit staging project and do not disable JWT verification", () => {
  assert.match(runbook, /supabase functions deploy supplier-verification-evidence --project-ref "\$STAGING_PROJECT_REF"/);
  assert.match(runbook, /supabase functions deploy supplier-verification-admin --project-ref "\$STAGING_PROJECT_REF"/);
  const deployCommands = runbook.split(/\r?\n/).filter((line) => /^\s*supabase functions deploy /.test(line));
  assert.equal(deployCommands.length, 2, "only the two reviewed Edge Functions should be deployed by this runbook");
  assert.ok(deployCommands.every((line) => !line.includes("--no-verify-jwt")));
  assert.match(runbook, /Do not use `--no-verify-jwt`/);
});
