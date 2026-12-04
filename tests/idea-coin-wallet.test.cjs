"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "../wallet.html"), "utf8");
const client = fs.readFileSync(path.join(__dirname, "../assets/idea-coin-wallet.js"), "utf8");

test("IDEA COIN wallet displays the approved exchange rate and vacancy service price", () => {
  assert.match(html, /1 IC = 1 000 so‘m/);
  assert.match(html, /10 IC · 10 000 so‘m/);
  assert.match(html, /Rad etilgan vakansiya[\s\S]*?10 IC qaytarish/);
});

test("wallet uses real signed-in user's read-only balance and transaction views", () => {
  assert.match(html, /id="walletBalance"/);
  assert.match(html, /id="walletTransactions"/);
  assert.match(client, /from\("wallet_my_summary"\)/);
  assert.match(client, /from\("wallet_my_transactions"\)/);
  assert.match(html, /id="walletTopupOrders"/);
  assert.match(client, /from\("wallet_my_topups"\)/);
  assert.match(client, /function renderTopups\(rows\)/);
  assert.match(client, /account\.user_id !== session\.user\.id/);
});

test("wallet prototype does not enable real-money topups or peer-to-peer transfers", () => {
  assert.match(html, /TEST LOYIHA · REAL PUL EMAS/);
  assert.match(html, /id="topupButton"[^>]*disabled/);
  assert.match(html, /Foydalanuvchilararo o‘tkazma[\s\S]*?O‘chirilgan/);
  assert.match(html, /Hamyonni naqdlashtirish[\s\S]*?Hozircha mavjud emas/);
  assert.doesNotMatch(client, /transferToUser|sendCoin|cashOut|\.insert\(|\.update\(|\.upsert\(|\.rpc\(/);
});

test("wallet calculator uses the approved 1,000 UZS to 1 IC rate", () => {
  assert.doesNotThrow(() => new vm.Script(client));
  assert.match(client, /const coins = uzs \/ 1000/);
  assert.match(client, /uzs % 1000 !== 0/);
});
