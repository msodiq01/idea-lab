/* IDEA LAB — clear trust labels and separate vacancy source filters. */
(() => {
  "use strict";
  const list = document.getElementById("jobList");
  const summary = document.getElementById("jobResultSummary");
  if (!list || !summary) return;

  const labels = [
    { id: "all", title: "Barcha e’lonlar" },
    { id: "verified", title: "Ish beruvchi tasdiqlagan" },
    { id: "platform", title: "IDEA LAB e’lonlari" },
    { id: "external", title: "Tashqi manbadan" }
  ];
  let active = "all";
  const controls = document.createElement("section");
  controls.className = "il-vacancy-trust-filter";
  controls.setAttribute("aria-label", "Vakansiya manbasi va tasdiq holati");
  const heading = document.createElement("div");
  heading.className = "il-vacancy-trust-heading";
  const title = document.createElement("strong");
  title.textContent = "E’lon manbasini tanlang";
  const hint = document.createElement("span");
  hint.textContent = "Tasdiqlangan vakansiya va tashqi manbadagi e’lonlar alohida ko‘rsatiladi.";
  heading.append(title, hint);
  const buttons = document.createElement("div");
  buttons.className = "il-vacancy-trust-buttons";
  const counts = new Map();
  labels.forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "il-vacancy-trust-button";
    button.dataset.trustFilter = item.id;
    button.setAttribute("aria-pressed", String(item.id === active));
    const text = document.createElement("span");
    text.textContent = item.title;
    const count = document.createElement("small");
    count.textContent = "0";
    button.append(text, count);
    button.addEventListener("click", () => {
      active = item.id;
      apply();
    });
    buttons.append(button);
    counts.set(item.id, count);
  });
  controls.append(heading, buttons);
  summary.insertAdjacentElement("afterend", controls);

  const empty = document.createElement("p");
  empty.className = "il-vacancy-trust-empty";
  empty.hidden = true;
  empty.textContent = "Bu turdagi vakansiya hozircha topilmadi. Boshqa manba turini tanlang.";
  list.insertAdjacentElement("afterend", empty);

  function kindOf(card) {
    if (card.dataset.ilExternalVacancy === "true") return "external";
    if (card.dataset.ilEmployerConfirmed === "true") return "verified";
    return "platform";
  }

  function addTrustBadge(card, kind) {
    let group = card.querySelector(":scope > .il-vacancy-trust-badges");
    if (!group) {
      group = document.createElement("div");
      group.className = "il-vacancy-trust-badges";
      card.insertBefore(group, card.firstElementChild);
    }
    group.replaceChildren();
    const badge = document.createElement("span");
    badge.className = "il-vacancy-trust-badge is-" + kind;
    const note = document.createElement("small");
    if (kind === "external") {
      badge.textContent = "Tashqi manbadan";
      note.textContent = "Holatni asl e’londa tekshiring";
    } else if (kind === "verified") {
      badge.textContent = "Ish beruvchi tasdiqlagan";
      note.textContent = "Tasdiq IDEA LAB moderatorida qayd etilgan";
    } else {
      badge.textContent = "IDEA LAB e’loni";
      note.textContent = "Ish beruvchi tasdig‘i alohida qayd etilmagan";
    }
    group.append(badge, note);
  }

  function apply() {
    const cards = Array.from(list.children).filter(node => node.classList.contains("card"));
    const totals = { all: cards.length, verified: 0, platform: 0, external: 0 };
    cards.forEach(card => {
      const kind = kindOf(card);
      totals[kind] += 1;
      addTrustBadge(card, kind);
      card.hidden = active !== "all" && active !== kind;
      card.classList.toggle("is-trust-filter-hidden", active !== "all" && active !== kind);
    });
    labels.forEach(item => {
      const button = buttons.querySelector('[data-trust-filter="' + item.id + '"]');
      if (!button) return;
      button.setAttribute("aria-pressed", String(active === item.id));
      button.classList.toggle("is-active", active === item.id);
      const count = counts.get(item.id);
      if (count) count.textContent = String(totals[item.id]);
    });
    const visible = active === "all" ? cards.length : totals[active];
    empty.hidden = visible > 0;
    if (active === "verified" && visible === 0) {
      empty.textContent = "Ish beruvchi bilan bevosita tasdiqlangan vakansiya hozircha yo‘q. Boshqa e’lonlar umumiy katalogda ko‘rinadi.";
    } else if (active === "external" && visible === 0) {
      empty.textContent = "Tashqi manbadan olingan vakansiya hozircha topilmadi.";
    } else {
      empty.textContent = "Bu turdagi vakansiya hozircha topilmadi. Boshqa manba turini tanlang.";
    }
  }

  const observer = new MutationObserver(apply);
  observer.observe(list, { childList: true });
  apply();
})();
