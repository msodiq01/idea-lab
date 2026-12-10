"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const html = fs.readFileSync(path.join(__dirname, "..", "teacher-cabinet.html"), "utf8");
const profileScriptStart = html.indexOf('const form=document.getElementById("teacher-profile-review-form")');
assert.notEqual(profileScriptStart, -1, "teacher profile form script must exist");

const handlerStart = html.indexOf('form.addEventListener("submit",async event=>{', profileScriptStart);
const handlerEnd = html.indexOf("\n  });\n  loadProfile();", handlerStart);
assert.notEqual(handlerStart, -1, "teacher profile submit handler must exist");
assert.notEqual(handlerEnd, -1, "teacher profile submit handler must have a stable end");

const handler = html.slice(handlerStart, handlerEnd);

test("teacher profile save always restores the submit button after server or network errors", () => {
  assert.match(handler, /try\s*\{[\s\S]*saveEducationTeacherProfile/);
  assert.match(handler, /catch\s*\(error\)/);
  assert.match(handler, /Profilni saqlashda tarmoq yoki server xatosi/);
  assert.match(handler, /finally\s*\{[\s\S]*saveButton\.disabled=false/);
});

test("teacher profile save does not show a successful preview when the server rejects the save", () => {
  assert.match(handler, /if\(!saved\.ok\)[\s\S]*?return;/);
  assert.match(handler, /if\(!saved\.ok\)[\s\S]*?return;[\s\S]*preview\.hidden=false/);
});
