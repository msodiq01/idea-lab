"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "teacher-cabinet.html"), "utf8");

test("teacher profile review is reachable from the cabinet navigation", () => {
  assert.match(html, /id="profileReviewNav"/);
  assert.match(html, /href="#profile-review-panel"/);
  assert.match(html, /id="profile-review-panel"/);
});
test("teacher profile fields follow the private profile schema limits", () => {
  assert.match(html, /name="display_name"[^>]*minlength="2" maxlength="100"[^>]*required/);
  assert.match(html, /name="experience_years"[^>]*min="0" max="60" step="1"[^>]*required/);
  assert.match(html, /name="teaching_method"[^>]*minlength="2" maxlength="300"[^>]*required/);
  assert.match(html, /name="bio"[^>]*maxlength="600"/);
  assert.match(html, /name="qualifications"[^>]*minlength="2" maxlength="1500"[^>]*required/);
});
test("review separates public-candidate information from private qualifications", () => {
  assert.match(html, /id="teacher-public-preview"/);
  assert.match(html, /id="teacher-private-preview"/);\n  assert.match(html, /teaching_languages/);
  assert.match(html, /Malaka va ta’lim ma’lumoti/);
  assert.match(html, /Malaka matni, hujjatlar va shaxsiy ma’lumotlar avtomatik ravishda ommaga chiqarilmaydi/);
});
test("verification submission remains disabled and publication consent is separate", () => {
  assert.match(html, /Tekshiruvga yuborish — server funksiyasi kutilmoqda/);
  assert.match(html, /Tekshiruv holati serverdan olinmagan/);
  assert.match(html, /alohida rozilik/);\n  assert.match(html, /languages.length>8/);\n  assert.match(html, /publicFormats.length===2\?"both"/);\n  assert.match(html, /Ommaviy dars formati/);
});
test("profile review stays in page memory and makes no private profile or Supabase writes", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.match(reviewScript, /event\.preventDefault\(\)/);
  assert.doesNotMatch(reviewScript, /IDEALAB_DATA|IDEALAB_AUTH|supabase|education_profiles|\.insert\(|\.update\(|\.upsert\(|fetch\(/);
  assert.match(html, /Ma’lumotlar faqat ushbu sahifa xotirasida/);
  assert.match(html, /Ma’lumotlar serverga yuborilmadi va saqlanmadi/);
});
test("profile review uses safe text nodes rather than HTML injection", () => {
  const scripts = html.split("<script>").slice(1).map(part => part.split("</script>")[0]);
  const reviewScript = scripts.find(source => source.includes("teacher-profile-review-form"));
  assert.ok(reviewScript);
  assert.match(reviewScript, /document\.createElement\("dt"\)/);
  assert.match(reviewScript, /document\.createElement\("dd"\)/);
  assert.match(reviewScript, /\.textContent=/);
  assert.doesNotMatch(reviewScript, /innerHTML/);
});
test("all inline scripts in the teacher cabinet parse successfully", () => {
  const scripts = html.split("<script").slice(1)
    .map(chunk => chunk.split("</script>")[0].replace(/^[^>]*>/, "").trim()).filter(Boolean);
  assert.ok(scripts.length > 0);
  scripts.forEach((source, index) => assert.doesNotThrow(
    () => new vm.Script(source, { filename: "teacher-cabinet.html#inline-" + index })
  ));
});
