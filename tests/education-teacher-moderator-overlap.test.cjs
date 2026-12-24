"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

test("teacher-owned lesson transitions are checked before moderator permissions", () => {
  const migration = fs.readFileSync(
    path.join(root, "supabase/migrations/20261224150000_idea_lab_education_teacher_moderator_overlap.sql"),
    "utf8"
  );
  const ownerBranch = migration.indexOf("if old.teacher_user_id=v_actor then");
  const moderatorBranch = migration.indexOf("if v_is_moderator then");
  assert.ok(ownerBranch >= 0 && moderatorBranch > ownerBranch);
  assert.match(migration, /current_setting\('idea_lab\.auto_publish',true\)='on'/i);
  assert.match(migration, /old\.status='submitted' and new\.status='draft'/i);
  assert.match(migration, /old\.status in \('draft','needs_changes'\)[\s\S]*?new\.status in \('draft','submitted','archived'\)/i);
  assert.match(migration, /Invalid moderator lesson transition/);
  assert.match(migration, /security invoker/i);
  assert.doesNotMatch(migration, /security definer/i);
});
