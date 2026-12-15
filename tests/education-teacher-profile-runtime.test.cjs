"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const script = fs.readFileSync(
  path.join(__dirname, "..", "assets", "education-teacher-profile.js"),
  "utf8"
);

function element() {
  return {
    textContent: "",
    className: "",
    disabled: false,
    listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; }
  };
}

test("production host fails closed and never creates a Supabase client or calls a write RPC", async () => {
  const nodes = {
    profileForm: element(),
    formResult: element(),
    subjectOptions: element(),
    saveProfileButton: element()
  };
  let clientCreations = 0;
  let rpcCalls = 0;
  const window = {
    location: { hostname: "ideallab.uz" },
    IDEALAB_ENVIRONMENT: "production",
    IDEALAB_CONFIG: {
      environment: "production",
      url: "https://hfxkiudvlmibpffrppzc.supabase.co"
    },
    supabase: {
      createClient() {
        clientCreations += 1;
        return { rpc() { rpcCalls += 1; } };
      }
    },
    IDEALAB_AUTH: {
      configure() { return { ok: true }; },
      getClient() { return { rpc() { rpcCalls += 1; } }; }
    }
  };
  const context = {
    window,
    document: {
      getElementById(id) { return nodes[id] || element(); },
      documentElement: { lang: "uz" }
    },
    console,
    Map,
    Promise,
    Object,
    String,
    Array,
    Error
  };

  vm.runInNewContext(script, context);
  await window.IDEA_EDUCATION_TEACHER_PROFILE.save({
    display_name: "Test Teacher",
    subjects: ["mathematics"],
    experience_years: 1,
    teaching_method: "Individual",
    qualifications: "Test qualification",
    bio: "",
    languages: ""
  });

  assert.equal(clientCreations, 0, "production must not initialize a staging client");
  assert.equal(rpcCalls, 0, "production must never call profile RPCs");
  assert.match(nodes.formResult.textContent, /Ma’lumot yuborilmadi/);
});
