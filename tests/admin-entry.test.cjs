const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const routes = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
const login = fs.readFileSync(path.join(root, "admin-login.html"), "utf8");
const dashboard = fs.readFileSync(path.join(root, "admin.html"), "utf8");

test("admin entry points are separate and are not linked into public navigation", () => {
  assert.ok(routes.rewrites.some((item) => item.source === "/admin" && item.destination === "/admin-login.html"));
  assert.ok(routes.rewrites.some((item) => item.source === "/admin/panel" && item.destination === "/admin.html"));
  assert.ok(routes.rewrites.some((item) => item.source === "/supplier-reviewer.html" && item.destination === "/admin"));
  assert.ok(routes.rewrites.some((item) => item.source === "/supplier-verification-admin.html" && item.destination === "/admin/panel"));
  assert.match(login, /name="robots"|name="robots"/i);
  assert.ok(routes.headers.some((item) => item.source === "/admin" && item.headers.some((header) => header.key === "X-Robots-Tag")));
  const shell = fs.readFileSync(path.join(root, "assets", "idea-shell.js"), "utf8");
  const worker = fs.readFileSync(path.join(root, "sw.js"), "utf8");
  assert.doesNotMatch(shell, /Tekshiruvchi kabineti|Tekshiruv boshqaruvi/);
  assert.match(worker, /Restricted staff\/admin pages must never enter the public offline cache/);
  assert.doesNotMatch(worker, /"\.\/supplier-reviewer\.html"|"\.\/supplier-verification-admin\.html"/);
});

test("admin login requires server-side authorization before opening the panel", () => {
  assert.match(login, /signInWithPassword/);
  assert.match(login, /functions\.invoke\("idea-admin-api"/);
  assert.match(login, /admin_gate_role/);
  assert.match(login, /location\.replace\("\/super-admin"\)/);
  assert.match(dashboard, /functions\.invoke\("idea-admin-api",\{body:\{action:"overview"\}\}\)/);
  const superAdminPage = fs.readFileSync(path.join(root, "super-admin.html"), "utf8");
  assert.match(login, /action:"claim_super_admin"/);
  assert.match(login, /location\.replace\("\/super-admin"\)/);
  assert.match(dashboard, /location\.replace\("\/super-admin"\)/);
  assert.match(superAdminPage, /action:"claim_super_admin"/);
});

test("admin credentials and service-role secrets are not embedded in the page", () => {
  assert.doesNotMatch(login, /service_role|SUPABASE_SERVICE_ROLE_KEY|sb_secret_/i);
  assert.match(login, /type="password"/);
});

test("admin login inline JavaScript parses without syntax errors", () => {
  const inlineScript = login.slice(login.lastIndexOf("<script>") + "<script>".length, login.lastIndexOf("</script>"));
  assert.ok(inlineScript.length > 0);
  assert.doesNotThrow(() => new vm.Script(inlineScript));
});

test("verified allowlisted Super Admin is routed to a private isolated control plane", () => {
  const authPage = fs.readFileSync(path.join(root, "auth.html"), "utf8");
  const edge = fs.readFileSync(path.join(root, "supabase", "functions", "idea-admin-api", "index.ts"), "utf8");
  const panel = fs.readFileSync(path.join(root, "super-admin.html"), "utf8");
  assert.match(authPage, /action:"claim_super_admin"/);
  assert.match(authPage, /location\.replace\("\/super-admin"\)/);
  assert.match(edge, /email_confirmed_at/);
  assert.match(edge, /muhammadsodiqabdymajitov81@gmail\.com/);
  assert.match(edge, /role:"super_admin"/);
  assert.match(panel, /action:"claim_super_admin"/);
  assert.doesNotMatch(panel, /assets\/idea-shell\.css|assets\/idea-shell\.js|href="profile\.html"/);
  assert.ok(routes.rewrites.some((item) => item.source === "/super-admin" && item.destination === "/super-admin.html"));
  assert.ok(routes.headers.some((item) => item.source === "/super-admin" && item.headers.some((header) => header.key === "Cache-Control" && header.value === "no-store")));
});

test("Super Admin requires a one-time Gmail code and shared password before privileged actions", () => {
  const panel = fs.readFileSync(path.join(root, "super-admin.html"), "utf8");
  const edge = fs.readFileSync(path.join(root, "supabase", "functions", "idea-admin-api", "index.ts"), "utf8");
  const migration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261228000000_super_admin_two_factor.sql"), "utf8");
  const sessionMigration = fs.readFileSync(path.join(root, "supabase", "migrations", "20261228020000_super_admin_session_binding.sql"), "utf8");
  assert.match(panel, /adminCode/);
  assert.match(panel, /sharedAdminPassword/);
  assert.match(panel, /countdown\(60\)/);
  assert.match(panel, /admin_2fa_verify/);
  assert.match(edge, /admin_2fa_start/);
  assert.match(edge, /admin_2fa_verify/);
  assert.match(edge, /admin_2fa_set_password/);
  assert.match(edge, /Date\.now\(\).*60000/);
  assert.match(edge, /iterations:210000/);
  assert.match(edge, /super_admin_access/);
  assert.match(edge, /admin_gate_role/);
  assert.match(edge, /roles.some\(\(r:any\)=>r.role==="super_admin"\)/);
  assert.match(migration, /enable row level security/i);
  assert.match(migration, /revoke all .* from anon, authenticated/i);
  assert.match(sessionMigration, /session_id text/i);
  const inline = panel.slice(panel.lastIndexOf("<script>") + "<script>".length, panel.lastIndexOf("</script>"));
  assert.doesNotThrow(() => new vm.Script(inline));
});
