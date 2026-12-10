const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const docPath = path.join(__dirname, "..", "docs", "IDEA-LAB-GLOBAL-EDUCATION-FOUNDATION.md");
const architecture = fs.readFileSync(docPath, "utf8");

test("IDEA LAB Global foundation records the approved product decisions", () => {
  assert.match(architecture, /free introductory video/i);
  assert.match(architecture, /bookable free live trial/i);
  assert.match(architecture, /Teachers can create groups; learners can also create study groups/i);
  assert.match(architecture, /request withdrawal/i);
});

test("foundation defines secure booking, ledger and payout boundaries", () => {
  assert.match(architecture, /immutable double-entry journal/i);
  assert.match(architecture, /idempotency key/i);
  assert.match(architecture, /single transaction/i);
  assert.match(architecture, /Never accept a client-supplied balance/i);
  assert.match(architecture, /payout_requests/i);
  assert.match(architecture, /No service-role key is shipped to the browser/i);
});

test("foundation keeps AI formative and separates private data", () => {
  assert.match(architecture, /AI-generated formative feedback/i);
  assert.match(architecture, /Teacher dashboards receive appropriate learning summaries/i);
  assert.match(architecture, /All private tables use RLS/i);
  assert.match(architecture, /No staging or production database migration/i);
});

test("foundation includes global timezone and localization contracts", () => {
  assert.match(architecture, /IANA timezone/i);
  assert.match(architecture, /Store locale \(BCP 47\)/i);
  assert.match(architecture, /Use UTC timestamps/i);
});
