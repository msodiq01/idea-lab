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
  assert.match(script, /selectedDistrict="";if\(districtSelect\)districtSelect\.value="";if\(map\?\.getLayer\("jm-admin-selected-district"\)\)map\.setFilter/ );
  assert.match(script, /setRegion\("",false\);clearOrigin\(\)/);
});

test("job map district and distance controls use the premium map theme", () => {
  assert.match(styles, /\.jm-sidebar-filters/);
  assert.match(styles, /\.jm-origin-button/);
  assert.match(styles, /\.jm-distance-value/);
});


test("exact vacancy pins are clustered by the map source at overview zooms", () => {
  assert.match(script, /cluster:true,clusterMaxZoom:13,clusterRadius:48/);
  assert.match(script, /jm-job-clusters/);
  assert.match(script, /jm-job-cluster-count/);
  assert.match(script, /getClusterExpansionZoom/);
  assert.match(script, /jm-job-points/);
});

test("cluster data contains only vacancies with exact latitude and longitude", () => {
  assert.match(script, /items\.filter\(j=>j\.latitude!==null&&j\.longitude!==null\)/);
  assert.match(script, /source\.setData\(jobFeatureCollection\(items\)\)/);
});

test("administrative district and province boundary overlays use credited geoBoundaries sources", () => {
  assert.match(script, /function addAdministrativeBoundaries\(\)/);
  assert.match(script, /geoBoundaries-UZB-ADM2_simplified\.geojson/);
  assert.match(script, /geoBoundaries-UZB-ADM1_simplified\.geojson/);
  assert.match(script, /jm-admin-district-outline/);
  assert.match(script, /jm-admin-region-outline/);
  assert.match(script, /Ma’muriy chegaralar: geoBoundaries/);
  assert.match(script, /Bu chegara ish joyining aniq manzili emas/);
  assert.match(script, /api\/current\/gbOpen/);
});

test("clicking a district boundary filters the vacancy list and highlights that district", () => {
  assert.match(script, /jm-admin-selected-district/);
  assert.match(script, /selectedDistrict=name/);
  assert.match(script, /districtSelect\.value=name/);
  assert.match(script, /renderList\(\);renderMarkers\(\)/);
  assert.match(script, /mos e’lon topildi/);
  assert.match(script, /setFilter\("jm-admin-selected-district"/);
});


test("Uzbekistan map drills down from province counts to district counts by zoom", () => {
  assert.match(script, /center:\[64\.5853,41\.3775\],zoom:5\.1/);
  assert.match(script, /selectedCountry="UZB"/);
  assert.match(script, /if\(zoom<8\.4\)/);
  assert.match(script, /if\(zoom>=8\.4\)/);
  assert.match(script, /jm-region-marker/);
  assert.match(script, /jm-district-marker/);
  assert.match(script, /loadDistrictCountBoundaries/);
  assert.ok(script.includes('api/current/gbOpen/"+country+"/ADM2/'));
});

test("district-level filtering accepts localized and source boundary district names", () => {
  assert.match(script, /function matchesSelectedDistrict\(job\)/);
  assert.match(script, /area\.includes\(chosen\)\|\|chosen\.includes\(area\)/);
});

test("only employer-provided exact coordinates become building-level job pins", () => {
  assert.match(script, /function jobFeatureCollection\(items\)/);
  assert.match(script, /items\.filter\(j=>j\.latitude!==null&&j\.longitude!==null\)/);
  assert.match(script, /Tuman markazi taxminiy/);
  assert.match(script, /Aniq koordinata yo‘q — masofa hisoblanmadi/);
});

test("opening an exact job pin zooms to building-level map detail", () => {
  assert.match(script, /zoom:17\.2,pitch:Math\.max\(map\.getPitch\(\),45\)/);
  assert.match(script, /items\.filter\(j=>j\.latitude!==null&&j\.longitude!==null\)/);
});

test("job map is limited to Uzbekistan and loads its province and district boundaries", () => {
  assert.match(script, /countryCode:"UZB",countryName:"O‘zbekiston"/);
  assert.match(script, /selectedCountry="UZB";selectedCountryName="O‘zbekiston"/);
  assert.doesNotMatch(script, /function loadCountryMarkerPoints\(\)/);
  assert.ok(script.includes('api/current/gbOpen/"+country+"/ADM1/'));
  assert.ok(script.includes('api/current/gbOpen/"+country+"/ADM2/'));
  assert.match(html, /O‘ZBEKISTON ISH XARITASI/);
  assert.doesNotMatch(html, /GLOBAL CAREER MAP/);
});

test("Uzbekistan region and district selections filter the public vacancy list", () => {
  assert.match(script, /selectedCountry="UZB"/);
  assert.match(script, /!selectedCountry\|\|j\.countryCode===selectedCountry/);
  assert.match(script, /j\.regionInfo\?\.name===selectedRegion\|\|j\.region===selectedRegion/);
  assert.match(script, /countryName,region,district/);
});


test("vacancy cards distinguish exact employer coordinates from text-only workplace addresses", () => {
  assert.match(script, /jm-pin-status is-exact/);
  assert.match(script, /jm-pin-status is-text/);
  assert.match(script, /Xaritada aniq nuqta mavjud/);
  assert.match(script, /Matnli manzil — aniq xarita nuqtasi kiritilmagan/);
  assert.match(html, /tuman, mahalla yoki ko‘cha/);
});


test("Toshkent city and Tashkent region are resolved separately without short-alias collisions", () => {
  assert.match(script, /const exact=regions\.find\(r=>normalize\(r\.name\)===t\|\|r\.aliases\.some\(a=>normalize\(a\)===t\)\)/);
  assert.match(script, /filter\(item=>item\.alias\.length>=6&&t\.includes\(item\.alias\)\)/);
  assert.match(script, /sort\(\(a,b\)=>b\.alias\.length-a\.alias\.length\)/);
});


test("workplace street and mahalla text are searchable but never mislabeled as district data", () => {
  assert.match(script, /location:loc,areaLabel:district,address:/);
  assert.match(script, /location:place,areaLabel:"",address:/);
  assert.match(script, /const area=normalize\(job\.district\|\|job\.areaLabel\);const chosen=normalize\(selectedDistrict\);/);
  assert.match(script, /const area=normalize\(job\.district\|\|job\.areaLabel\);return area&&/);
  assert.match(script, /j\.location,j\.address/);
});

test("region marker can fall back to the loaded administrative boundary center", () => {
  assert.match(script, /if\(!center\)\{const feature=regionBoundaryFeatures\.find/);
});
