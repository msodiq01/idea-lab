"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "career.html"), "utf8");
const renderer = fs.readFileSync(path.join(root, "assets/idea-careers-server.js"), "utf8");
const external = fs.readFileSync(path.join(root, "assets/idea-external-vacancies.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "assets/idea-vacancy-reader.css"), "utf8");

test("vacancy search exposes clear keyword and Samarqand district filters", () => {
  assert.match(html, /id="jobSearch"/);
  assert.match(html, /id="jobLocationFilter"/);
  assert.match(html, /Samarqand shahri/);
  assert.match(html, /Urgut tumani/);
  assert.match(html, /Jomboy tumani/);
  assert.match(html, /id="jobClearFilters"/);
});

test("vacancy search includes category, salary, employment and newest sorting", () => {
  assert.match(html, /id="jobCategoryFilter"/);
  assert.match(html, /id="jobSalaryFilter"/);
  assert.match(html, /id="jobFilter"/);
  assert.match(html, /value="newest">Eng yangi e’lonlar/);
  assert.match(renderer, /categoryOf/);
  assert.match(renderer, /publishedTime/);
  assert.match(renderer, /jobClearFilters/);
});

test("vacancy cards keep long descriptions collapsed and make contact prominent", () => {
  assert.match(external, /il-vacancy-details/);
  assert.match(external, /il-vacancy-call/);
  assert.match(external, /Asl e’lon va manba/);
  assert.match(renderer, /il-vacancy-description/);
});

test("vacancy reader styles adapt to mobile screens", () => {
  assert.match(html, /idea-vacancy-reader\.css/);
  assert.match(styles, /@media\(max-width:620px\)/);
  assert.match(styles, /\.il-vacancy-call/);
});
