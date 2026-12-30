const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const shellCss = fs.readFileSync(path.join(root, "assets/idea-shell.css"), "utf8");
const shellJs = fs.readFileSync(path.join(root, "assets/idea-shell.js"), "utf8");

test("premium design layer includes responsive and reduced-motion support", () => {
  assert.ok(shellCss.includes("IDEA LAB Premium Experience"));
  assert.ok(shellCss.includes("#il-global .il-brand"));
  assert.ok(shellCss.includes("@media(max-width:640px)"));
  assert.ok(shellCss.includes("prefers-reduced-motion:reduce"));
});

test("global shell reports partial backend integration honestly", () => {
  assert.ok(shellJs.includes("Server ulangan · ayrim bo‘limlar demo"));
  assert.ok(shellJs.includes("Bu sahifada server ulanishi tasdiqlanmadi"));
});

test("authentication page keeps its dedicated header without duplicate app navigation", () => {
  assert.ok(shellJs.includes('if(["auth.html","admin.html","admin-login.html","supplier-reviewer.html","supplier-verification-admin.html"].includes(current)) return;'));
});

test("quick create action points to the real project form anchor", () => {
  assert.ok(shellJs.includes("index.html#create-project"));
});

test("application pages use the correct shell for their product area", () => {
  const pages = fs.readdirSync(root).filter((name) => name.endsWith(".html") && name !== "auth.html" && name !== "super-admin.html");
  assert.ok(pages.length >= 30, "expected the platform page inventory to be present");
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), "utf8");
    const isEducation = /<body[^>]*data-module=["']education["']/.test(html);
    if (isEducation) {
      assert.ok(
        html.includes("assets/education-design-system.css") ||
        html.includes("assets/education-home-experience.css") ||
        html.includes("assets/education-course-workspace.css") ||
        /<style[\s>]/i.test(html),
        page + " must use the dedicated Education design layer"
      );
      assert.ok(html.includes("<header") || html.includes("education-workspace-header"), page + " must provide its own Education navigation");
      assert.ok(!html.includes("assets/idea-shell.css"), page + " must not mix the global marketplace shell stylesheet into Education");
    } else {
      assert.ok(html.includes("assets/idea-shell.css"), page + " must load the shared IDEA LAB shell stylesheet");
      assert.ok(html.includes("assets/idea-shell.js"), page + " must load shared navigation");
    }
  }
});

test("specialist vacancy route points to the actual vacancy section", () => {
  const specialists = fs.readFileSync(path.join(root, "specialists.html"), "utf8");
  const teams = fs.readFileSync(path.join(root, "teams.html"), "utf8");
  assert.ok(specialists.includes("teams.html#career-section"));
  assert.ok(teams.includes('id="career-section"'));
  assert.ok(!specialists.includes("jobs.html"));
});

test("admin and staff pages do not receive public global navigation", () => {
  assert.match(shellJs, /admin-login\.html/);
  assert.match(shellJs, /supplier-verification-admin\.html/);
  assert.doesNotMatch(shellJs, /Tekshiruvchi kabineti|Tekshiruv boshqaruvi/);
});

test("Super Admin is a separate private control plane without the public shell", () => {
  const page = fs.readFileSync(path.join(root, "super-admin.html"), "utf8");
  assert.doesNotMatch(page, /assets\/idea-shell\.css|assets\/idea-shell\.js/);
  assert.match(page, /PRIVATE CONTROL PLANE/);
  assert.match(page, /action:"claim_super_admin"/);
});
