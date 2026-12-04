const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "job-map.html"), "utf8");
const script = fs.readFileSync(path.join(root, "assets/idea-job-map-page.js"), "utf8");
const styles = fs.readFileSync(path.join(root, "assets/idea-job-map-page.css"), "utf8");

test("standalone job map exposes region, district and sort controls", () => {
  assert.match(html, /id="jobMapRegion"/);
  assert.match(html, /id="jobMapDistrict"/);
  assert.match(html, /id="jobMapSort"/);
  assert.match(html, /id="jobMapVacancyList"/);
});

test("distance sort starts only after a visitor selects a point on the map", () => {
  assert.match(script, /function setOrigin\(point\)/);
  assert.match(script, /map\.on\("click",event=>\{if\(!choosingOrigin\)return;setOrigin/);
  assert.match(script, /function distanceKm\(job\)/);
  assert.match(script, /if\(sort==="nearest"&&origin\)/);
  assert.match(script, /nearest\.disabled=!active/);
  assert.doesNotMatch(script, /navigator\.geolocation/);
});

test("distance is calculated only for vacancies with exact coordinates", () => {
  assert.match(script, /if\(!origin\|\|job\.latitude===null\|\|job\.longitude===null\)return null/);
  assert.match(script, /Aniq koordinata yo‘q — masofa hisoblanmadi/);
  assert.match(script, /Tanlangan nuqtadan /);
});

test("changing region resets its dependent district filter", () => {
  assert.match(script, /function setRegion\(name,move\)\{selectedRegion=name\|\|"";selectedDistrict=""/);
  assert.match(script, /selectedDistrict="";if\(sortSelect\)sortSelect\.value="newest";setRegion/);
});

test("job map district and distance controls use the premium map theme", () => {
  assert.match(styles, /\.jm-sidebar-filters/);
  assert.match(styles, /\.jm-origin-button/);
  assert.match(styles, /\.jm-distance-value/);
});
