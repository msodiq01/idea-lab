"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");

test("teacher cabinet exposes a weekly availability navigation section", () => {
  assert.match(html, /id="availabilityNav"/);
  assert.match(html, /href="#availability-panel"/);
  assert.match(html, /id="availability-panel"/);
  assert.match(html, /id="availability-days"/);
});

test("weekly availability includes all seven days and the declared Tashkent timezone", () => {
  for (const day of ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"]) {
    assert.ok(html.includes(day), "Missing weekday: " + day);
  }
  assert.match(html, /Asia\/Tashkent/);
  assert.match(html, /UTC\+05:00/);
});

test("weekly availability validates 24-hour times, ordering, and overlapping intervals", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const scheduleScript = scripts.find(source => source.includes("function validate(dayKey,slot)"));
  assert.ok(scheduleScript, "weekly availability controller script is missing");
  assert.match(scheduleScript, /\^\(\[01\]\\d\|2\[0-3\]\):\[0-5\]\\d\$/);
  assert.match(scheduleScript, /if\(end<=start\)/);
  assert.match(scheduleScript, /start<toMinutes\(other\.end\)&&end>toMinutes\(other\.start\)/);
  assert.match(scheduleScript, /slots\.length>=6/);
});

test("weekly availability provides add/remove controls and accessible validation states", () => {
  assert.match(html, /Vaqt qo‘shish/);
  assert.match(html, /Olib tashlash/);
  assert.match(html, /aria-invalid/);
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /role="status"/);
});

test("weekly availability controller exposes state to a separate persistence gateway and is not a booking calendar", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const scheduleScript = scripts.find(source => source.includes("function validate(dayKey,slot)"));
  assert.ok(scheduleScript);
  assert.match(scheduleScript, /const schedule=new Map\(/);
  assert.doesNotMatch(scheduleScript, /IDEALAB_DATA|IDEALAB_AUTH|supabase|education_profiles|\.insert\(|\.update\(|\.upsert\(/);
  assert.match(html, /hali band qilingan darslar jadvali emas/);
  assert.match(html, /id="save-teacher-settings"/);
  assert.match(html, /saveEducationTeacherSettings/);
  assert.match(scheduleScript, /IDEALAB_TEACHER_GET_AVAILABILITY/);
  assert.match(scheduleScript, /IDEALAB_TEACHER_SET_AVAILABILITY/);
});

test("all inline scripts in the teacher cabinet parse successfully", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim())
    .filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => {
    assert.doesNotThrow(() => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index }));
  });
});

const dataGateway = fs.readFileSync(path.join(root, "assets", "idea-data.js"), "utf8");

test("shared teacher settings gateway accepts valid HH:MM times and rejects malformed values", () => {
  const validators = Array.from(
    dataGateway.matchAll(/const validTime = time => typeof time === "string" && \/[^;]+?\/.test\(time\);/g),
    match => match[0].replace(/^const validTime = /, "").replace(/;$/, "")
  );
  assert.equal(validators.length, 2, "both settings read and save validators must be covered");
  const checks = validators.map(source => vm.runInNewContext("(" + source + ")"));
  for (const valid of ["00:00", "09:30", "23:59"]) {
    checks.forEach(check => assert.equal(check(valid), true, "expected valid time: " + valid));
  }
  for (const invalid of ["24:00", "9:30", "12:60", "ab:cd", "09:3a"]) {
    checks.forEach(check => assert.equal(check(invalid), false, "expected invalid time: " + invalid));
  }
});
