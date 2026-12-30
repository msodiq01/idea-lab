"use strict";
(() => {
  const byId = (id) => document.getElementById(id);
  const amount = byId("uzsAmount");
  const result = byId("calcResult");
  const caption = byId("calcCaption");
  const icInput = byId("icAmount");
  const balanceNode = byId("walletBalance");
  const equivalentNode = byId("walletEquivalent");
  const statusNode = byId("walletStatus");
  const historyNode = byId("walletTransactions");
  const historyButton = byId("historyButton");  const topupButton = byId("topupButton");  const topupStatus = byId("topupStatus");

  const fmt = (value) => new Intl.NumberFormat("uz-UZ", { maximumFractionDigits: 0 }).format(value);

  function calculate() {
    const uzs = Number(amount && amount.value);
    if (!Number.isSafeInteger(uzs) || uzs < 1000 || uzs > 1000000000 || uzs % 1000 !== 0) {
      result.textContent = "—";
      icInput.value = "";
      caption.textContent = "1 000 dan 1 000 000 000 so‘mgacha, 1 000 ga bo‘linadigan miqdor kiriting.";
      return;
    }
    const coins = uzs / 1000;
    result.textContent = fmt(coins) + " IC";
    icInput.value = fmt(coins) + " IC";
    caption.textContent = fmt(uzs) + " so‘m / 1 000 = " + fmt(coins) + " IC";
  }

  function showEmpty(message) {
    historyNode.replaceChildren();
    const node = document.createElement("div");
    node.className = "wallet-empty";
    node.textContent = message;
    historyNode.appendChild(node);
  }

  function renderTransactions(rows) {
    historyNode.replaceChildren();
    if (!rows || rows.length === 0) {
      showEmpty("Hozircha tranzaksiyalar mavjud emas. Bu test hamyonida boshlang‘ich balans 0 IC.");
      return;
    }
    const labels = {
      test_topup: "Test hisob to‘ldirish",
      service_charge: "Xizmat uchun to‘lov",
      refund: "Xizmat to‘lovi qaytarildi",
      admin_adjustment: "Hisob tuzatishi"
    };
    for (const row of rows) {
      const item = document.createElement("article");
      item.className = "wallet-transaction";
      const icon = document.createElement("div");
      icon.className = "wallet-transaction-icon";
      icon.textContent = row.direction === "credit" ? "+" : "−";
      const main = document.createElement("div");
      main.className = "wallet-transaction-main";
      const title = document.createElement("div");
      title.className = "wallet-transaction-title";
      title.textContent = labels[row.transaction_type] || "IDEA COIN operatsiyasi";
      const date = document.createElement("div");
      date.className = "wallet-transaction-date";
      const parsedDate = new Date(row.created_at);
      date.textContent = Number.isNaN(parsedDate.getTime()) ? "" : parsedDate.toLocaleString("uz-UZ");
      main.append(title, date);
      const value = document.createElement("div");
      value.className = "wallet-transaction-amount";
      value.textContent = (row.direction === "credit" ? "+" : "−") + fmt(Number(row.amount_ic)) + " IC";
      item.append(icon, main, value);
      historyNode.appendChild(item);
    }
  }

  function renderTopups(rows) {
    const root = byId("walletTopupOrders");
    if (!root) return;
    root.replaceChildren();
    if (!rows || rows.length === 0) {
      const node = document.createElement("div");
      node.className = "wallet-empty";
      node.textContent = "Hozircha hisobni to‘ldirish buyurtmalari yo‘q.";
      root.appendChild(node);
      return;
    }
    const statuses = {
      created: "Kutilmoqda · test buyurtma",
      paid: "To‘langan",
      failed: "Muvaffaqiyatsiz",
      expired: "Muddati tugagan",
      cancelled: "Bekor qilingan",
      refunded: "Qaytarilgan"
    };
    for (const row of rows) {
      const item = document.createElement("article");
      item.className = "wallet-transaction";
      const icon = document.createElement("div");
      icon.className = "wallet-transaction-icon";
      icon.textContent = "＋";
      const main = document.createElement("div");
      main.className = "wallet-transaction-main";
      const title = document.createElement("div");
      title.className = "wallet-transaction-title";
      title.textContent = fmt(Number(row.amount_uzs)) + " so‘m · " + fmt(Number(row.amount_ic)) + " IC";
      const date = document.createElement("div");
      date.className = "wallet-transaction-date";
      const parsedDate = new Date(row.created_at);
      date.textContent = (statuses[row.status] || "Holat: " + String(row.status || "noma’lum")) +
        (Number.isNaN(parsedDate.getTime()) ? "" : " · " + parsedDate.toLocaleString("uz-UZ"));
      main.append(title, date);
      const badge = document.createElement("div");
      badge.className = "wallet-transaction-amount";
      badge.textContent = "TEST";
      item.append(icon, main, badge);
      root.appendChild(item);
    }
  }

  async function loadTopupOrders(client) {
    const root = byId("walletTopupOrders");
    if (!root) return;
    try {
      const response = await client.from("wallet_my_topups")
        .select("id,amount_uzs,amount_ic,status,created_at")
        .order("created_at", { ascending: false })
        .limit(10);
      if (response.error) throw response.error;
      renderTopups(response.data || []);
    } catch (_) {
      const node = document.createElement("div");
      node.className = "wallet-empty";
      node.textContent = "Hisobni to‘ldirish buyurtmalarini yuklab bo‘lmadi.";
      root.replaceChildren(node);
    }
  }

  async function loadWallet() {
    if (amount) {
      amount.addEventListener("input", calculate);
      calculate();
    }
    if (historyButton) {
      historyButton.addEventListener("click", () => {
        byId("walletHistory").scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    const auth = window.IDEALAB_AUTH;
    if (!auth) {
      balanceNode.textContent = "— IC";
      equivalentNode.textContent = "Akkaunt xizmati yuklanmadi.";
      statusNode.textContent = "Hamyon ma’lumotlarini yuklash imkoni bo‘lmadi.";
      showEmpty("Tranzaksiyalarni ko‘rish uchun akkaunt xizmati kerak.");
      return;
    }

    const clientReady = auth.getClient()
      ? { ok: true }
      : auth.configure(window.IDEALAB_CONFIG, window.supabase);
    if (!clientReady.ok) {
      balanceNode.textContent = "— IC";
      equivalentNode.textContent = "Backend bilan bog‘lanib bo‘lmadi.";
      statusNode.textContent = "Hamyon hozircha mavjud emas. Keyinroq qayta urinib ko‘ring.";
      showEmpty("Hamyon backend’i bilan bog‘lanib bo‘lmadi.");
      return;
    }

    const sessionResult = await auth.getSession();
    const session = sessionResult && sessionResult.ok && sessionResult.data && sessionResult.data.session;
    if (!session || !session.user || !session.user.id) {
      balanceNode.textContent = "— IC";
      equivalentNode.textContent = "Kirish talab qilinadi.";
      statusNode.textContent = "Hamyonni ko‘rish uchun IDEA LAB akkauntingizga kiring.";
      showEmpty("Akkauntga kirganingizdan keyin operatsiyalar ko‘rinadi.");
      return;
    }

    const client = auth.getClient();
    if (topupButton) {
      topupButton.disabled = false;
      topupButton.addEventListener("click", async () => {
        const amountUzs = Number(amount && amount.value);
        if (!Number.isSafeInteger(amountUzs) || amountUzs < 1000 || amountUzs > 1000000000 || amountUzs % 1000 !== 0) {
          if (topupStatus) topupStatus.textContent = "To‘g‘ri summani kiriting: 1 000 so‘mdan boshlab, 1 000 ga karrali.";
          return;
        }
        if (!window.crypto || typeof window.crypto.randomUUID !== "function") {
          if (topupStatus) topupStatus.textContent = "Brauzer xavfsiz so‘rov identifikatorini yaratolmadi. Sahifani HTTPS orqali oching.";
          return;
        }
        topupButton.disabled = true;
        if (topupStatus) topupStatus.textContent = "Test buyurtmasi yaratilmoqda…";
        try {
          const { data, error } = await client.functions.invoke("idea-coin-topup-intent", {
            body: { amountUzs, idempotencyKey: window.crypto.randomUUID() }
          });
          if (error) throw error;
          if (!data || !data.ok || !data.topup) throw new Error("TOPUP_RESPONSE_INVALID");
          const amountText = fmt(Number(data.topup.amount_uzs));
          const coinText = fmt(Number(data.topup.amount_ic));
          if (topupStatus) topupStatus.textContent = "TEST BUYURTMA YARATILDI · " + amountText + " so‘m = " + coinText + " IC. Pul yechilmadi, hamyon balansi o‘zgarmadi.";
          statusNode.textContent = "Test to‘lov buyurtmasi yaratildi. Haqiqiy to‘lov amalga oshirilmagan.";
          await loadTopupOrders(client);
        } catch (error) {
          if (topupStatus) topupStatus.textContent = "Test buyurtmasini yaratib bo‘lmadi. Akkaunt sessiyasi va internet aloqasini tekshirib, qayta urinib ko‘ring.";
        } finally {
          topupButton.disabled = false;
        }
      });
    }
    const summaryResult = await client.from("wallet_my_summary")
      .select("user_id,wallet_id,balance_ic,account_status,environment")
      .maybeSingle();
    if (summaryResult.error) {
      balanceNode.textContent = "— IC";
      equivalentNode.textContent = "Balansni yuklashda xatolik.";
      statusNode.textContent = "Hamyon ma’lumotlari olinmadi. Iltimos, keyinroq qayta urinib ko‘ring.";
      showEmpty("Balans ma’lumotlari hozircha olinmadi.");
      return;
    }
    const account = summaryResult.data;
    if (!account || account.user_id !== session.user.id) {
      balanceNode.textContent = "0 IC";
      equivalentNode.textContent = "Hozircha hamyon operatsiyalari mavjud emas.";
      statusNode.textContent = "Ushbu akkaunt uchun IDEA COIN hisobi hali yaratilmagan.";
      showEmpty("Hamyon hisobi yaratilgach, operatsiyalar shu yerda ko‘rinadi.");
      return;
    }

    const walletIdNode = byId("walletId");
    if (walletIdNode) walletIdNode.textContent = "Wallet ID: " + String(account.wallet_id || "biriktirilmagan");
    const balance = Number(account.balance_ic);
    if (!Number.isSafeInteger(balance) || balance < 0) {
      balanceNode.textContent = "— IC";
      equivalentNode.textContent = "Balans ma’lumotini tekshirib bo‘lmadi.";
      statusNode.textContent = "Balans qiymati xavfsiz formatda emas.";
      showEmpty("Balansni ko‘rsatish vaqtincha to‘xtatildi.");
      return;
    }

    balanceNode.textContent = fmt(balance) + " IC";
    equivalentNode.textContent = fmt(balance * 1000) + " so‘m hisob-kitob qiymatida · TEST";
    statusNode.textContent = "Shaxsiy test hamyoningiz yuklandi. Haqiqiy pul kiritish va IC sarflash funksiyalari hali o‘chiq.";

    const transactionsResult = await client.from("wallet_my_transactions")
      .select("id,direction,transaction_type,amount_ic,description,created_at")
      .order("created_at", { ascending: false })
      .limit(20);
    if (transactionsResult.error) {
      showEmpty("Tranzaksiyalar tarixini yuklab bo‘lmadi.");
      return;
    }
    renderTransactions(transactionsResult.data || []);
    await loadTopupOrders(client);
  }

  loadWallet().catch(() => {
    balanceNode.textContent = "— IC";
    equivalentNode.textContent = "Hamyon ma’lumotlari yuklanmadi.";
    statusNode.textContent = "Hamyon bilan bog‘lanishda kutilmagan xatolik yuz berdi.";
    showEmpty("Tranzaksiyalar hozircha ko‘rinmayapti.");
  });
})();
