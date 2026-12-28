const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const routes = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
const login = fs.readFileSync(path.join(root, "admin-login.html"), "utf8");
const dashboard = fs.readFileSync(path.join(root, "admin.html"), "utf8");

test("admin entry points are separate and are not linked into public navigation", () => {
  assert.ok(routes.rewrites.some((item) => item.source === "/admin" && item.destination === "/admin-login.html"));
  assert.ok(routes.rewrites.some((item) => item.source === "/admin/panel" && item.destination === "/admin.html"));
  assert.match(login, /name="robots"|name="robots"/i);
  assert.ok(routes.headers.some((item) => item.source === "/admin" && item.headers.some((header) => header.key === "X-Robots-Tag")));
});

test("admin login requires server-side authorization before opening the panel", () => {
  assert.match(login, /signInWithPassword/);
  assert.match(login, /functions\.invoke\("idea-admin-api"/);
  assert.match(login, /check\?\.ok/);
  assert.match(login, /location\.replace\("\/admin\/panel"\)/);
  assert.match(dashboard, /functions\.invoke\("idea-admin-api",\{body:\{action:"overview"\}\}\)/);
});

test("admin credentials and service-role secrets are not embedded in the page", () => {
  assert.doesNotMatch(login, /service_role|SUPABASE_SERVICE_ROLE_KEY|sb_secret_/i);
  assert.match(login, /type="password"/);
});
