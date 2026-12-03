"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "../wallet.html"), "utf8");

test("IDEA COIN wallet displays the approved project exchange rate and service price", () => {
  assert.match(html, /1 IC = 1 000 so‘m/);
  assert.match(html, /10 IC · 10 000 so‘m/);
  assert.match(html, /Rad etilgan vakansiya[\s\S]*?10 IC qaytarish/);
});

test("wallet prototype keeps real-money actions disabled and does not create a fake balance", () => {
  assert.match(html, /TEST LOYIHA · REAL PUL EMAS/);
  assert.match(html, /id="topupButton"[^>]*disabled/);
  assert.match(html, /id="historyButton"[^>]*disabled/);
  assert.match(html, /HAMYON BALANSI[\s\S]*?— IC/);
  assert.match(html, /hech qanday mablag‘ yaratilmagan yoki yechilmagan/);
});

test("wallet does not expose peer-to-peer transfers or cash-out", () => {
  assert.match(html, /Foydalanuvchilararo o‘tkazma[\s\S]*?O‘chirilgan/);
  assert.match(html, /Hamyonni naqdlashtirish[\s\S]*?Hozircha mavjud emas/);
  assert.doesNotMatch(html, /transferToUser|sendCoin|cashOut/);
});

test("wallet calculator script parses and converts UZS to IC using the approved rate", () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0][1]));
  assert.match(scripts[0][1], /const coins=uzs\/1000/);
});
