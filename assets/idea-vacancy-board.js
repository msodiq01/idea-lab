/* IDEA LAB — independent vacancy board.
   This board is deliberately separate from the legacy Career renderer so a
   rendering failure in the old section cannot blank the public vacancy list. */
(() => {
  "use strict";
  const root = document.getElementById("ilVacancyBoard");
  if (!root) return;
  const list = root.querySelector("#ilVacancyBoardList");
  const summary = root.querySelector("#ilVacancyBoardSummary");
  const search = root.querySelector("#ilVacancyBoardSearch");
  const region = root.querySelector("#ilVacancyBoardRegion");
  const sort = root.querySelector("#ilVacancyBoardSort");
  const clean = value => String(value ?? "").trim();
  let internal = [];
  const external = Array.isArray(window.IDEALAB_EXTERNAL_VACANCIES)
    ? window.IDEALAB_EXTERNAL_VACANCIES : [];

  function addText(parent, tag, value, className) {
    const el = document.createElement(tag);
    el.textContent = clean(value);
    if (className) el.className = className;
    parent.append(el);
    return el;
  }
  function safeLink(value) {
    try {
      const url = new URL(value, location.href);
      return ["http:", "https:", "tel:"].includes(url.protocol) ? url.href : "";
    } catch (_) { return ""; }
  }
  function makeCard(item) {
    const card = document.createElement("article");
    card.className = "il-vacancy-board-card";
    const top = document.createElement("div");
    top.className = "il-vacancy-board-card-top";
    addText(top, "span", item.kind === "internal" ? "IDEA LAB e’loni" : "Tashqi manba", "il-vacancy-board-tag");
    if (item.date) addText(top, "span", "Joylangan: " + item.date, "il-vacancy-board-date");
    card.append(top);
    addText(card, "h3", item.title);
    const meta = document.createElement("div");
    meta.className = "il-vacancy-board-meta";
    [item.place, item.pay, item.schedule].filter(Boolean).forEach(v => addText(meta, "span", v));
    card.append(meta);
    if (item.details) addText(card, "p", item.details, "il-vacancy-board-description");
    if (item.kind === "external") {
      addText(card, "p", "E’lon manbadan olindi. Vakansiya hali faol ekanini, maosh va ish shartlarini ish beruvchi bilan albatta tasdiqlang.", "il-vacancy-board-disclaimer");
      const actions = document.createElement("div");
      actions.className = "il-vacancy-board-actions";
      (item.contacts || []).forEach(phone => {
        const href = safeLink("tel:" + String(phone).replace(/[^0-9+]/g, ""));
        if (!href) return;
        const a = document.createElement("a"); a.className = "il-vacancy-board-action"; a.href = href; a.textContent = "Bog‘lanish"; actions.append(a);
      });
      if (item.telegram) {
        const a = document.createElement("a"); a.className = "il-vacancy-board-action"; a.href = "https://t.me/" + encodeURIComponent(item.telegram); a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Telegram"; actions.append(a);
      }
      const source = safeLink(item.source);
      if (source) { const a = document.createElement("a"); a.className = "il-vacancy-board-action secondary"; a.href = source; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "Asl e’lon"; actions.append(a); }
      card.append(actions);
    } else {
      addText(card, "p", "IDEA LAB orqali joylangan vakansiya.", "il-vacancy-board-disclaimer");
      const actions = document.createElement("div"); actions.className = "il-vacancy-board-actions";
      const a = document.createElement("a"); a.className = "il-vacancy-board-action"; a.href = "#career-section"; a.textContent = "Ariza berish bo‘limiga o‘tish";
      a.addEventListener("click", () => {
        window.setTimeout(() => {
          const legacy = document.querySelector('#jobList .card');
          const target = Array.from(document.querySelectorAll("#jobList .card")).find(n => n.querySelector("h3")?.textContent === item.title);
          const button = target?.querySelector(".career-apply-action");
          if (button) button.click();
          else if (!legacy) document.getElementById("career-section")?.scrollIntoView({behavior:"smooth"});
        }, 250);
      });
      actions.append(a); card.append(actions);
    }
    return card;
  }
  function render() {
    const q = clean(search?.value).toLocaleLowerCase("uz-UZ");
    const r = clean(region?.value).toLocaleLowerCase("uz-UZ");
    let entries = [
      ...external.map(job => ({kind:"external",title:clean(job.title),place:clean(job.place),pay:clean(job.pay),schedule:clean(job.schedule),details:clean(job.details),date:clean(job.date),contacts:job.contacts||[],telegram:job.telegram,source:job.source})),
      ...internal.filter(job => job && !["rejected","pending_review","draft"].includes(job.status)).map(job => ({
        kind:"internal", title:clean(job.title), place:[job.region_label,job.district_label,job.location_label].filter(Boolean).join(" · "),
        pay:clean(job.salary_label)||"Maosh kelishiladi", schedule:clean(job.schedule_label)||clean(job.employment_type),
        details:clean(job.description), date:job.published_at ? new Date(job.published_at).toLocaleDateString("uz-UZ") : ""
      }))
    ];
    entries = entries.filter(item => [item.title,item.place,item.pay,item.schedule,item.details].join(" ").toLocaleLowerCase("uz-UZ").includes(q)
      && (!r || item.place.toLocaleLowerCase("uz-UZ").includes(r)));
    if (sort?.value === "title") entries.sort((a,b)=>a.title.localeCompare(b.title,"uz"));
    else if (sort?.value === "newest") entries.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
    list.replaceChildren();
    if (!entries.length) {
      addText(list,"p","Hozircha mos vakansiya topilmadi. Qidiruvni tozalang yoki keyinroq qayta tekshiring.","il-vacancy-board-empty");
    } else {
      const fragment = document.createDocumentFragment();
      entries.forEach(item=>fragment.append(makeCard(item)));
      list.append(fragment);
    }
    summary.textContent = entries.length + " ta vakansiya ko‘rsatildi · " + external.length + " ta tashqi manba e’loni";
  }
  [search,region,sort].forEach(el=>el?.addEventListener(el===sort?"change":"input",render));
  async function loadInternal() {
    const data = window.IDEALAB_DATA;
    if (!data || typeof data.listPublicJobPosts !== "function") { render(); return; }
    try {
      const result = await data.listPublicJobPosts({limit:100,offset:0});
      if (result?.ok && Array.isArray(result.data)) internal = result.data;
    } catch (_) { /* External records remain available independently. */ }
    render();
  }
  render();
  loadInternal();
})();