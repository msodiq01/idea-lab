/* IDEA LAB Education — public teacher directory.
 * Public data comes only from the narrow, published-lesson-backed RPC.
 * Never request user IDs, email addresses, phone numbers or private review fields.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const grid = $("teacherGrid");
  const status = $("directoryStatus");
  const count = $("resultCount");
  const form = $("teacherFilters");
  const search = $("teacherSearch");
  const subject = $("subjectFilter");
  const previous = $("previousPage");
  const next = $("nextPage");
  const pageLabel = $("pageLabel");
  const reset = $("resetFilters");
  if (!grid || !status || !form || !search || !subject) return;

  const PAGE_SIZE = 12;
  let client = null;
  let offset = 0;
  let total = 0;
  let requestNumber = 0;

  const initialQuery = new URLSearchParams(window.location.search).get("q") || "";
  if (initialQuery) search.value = initialQuery.slice(0, 80);

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  const initials = (name) => {
    const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    return parts.slice(0, 2).map((part) => Array.from(part)[0] || "").join("").toUpperCase() || "U";
  };

  function renderTeacher(teacher) {
    const card = node("article", "teacher");
    const top = node("div", "teacher-top");
    const avatar = node("div", "avatar", initials(teacher.display_name));
    const avatarUrl = String(teacher.avatar_public_url || "");
    if (avatarUrl.startsWith("https://")) {
      const image = document.createElement("img");
      image.src = avatarUrl;
      image.alt = "";
      image.loading = "lazy";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      avatar.replaceChildren(image);
    }
    top.append(avatar);
    const identity = node("div");
    identity.append(
      node("h3", "", teacher.display_name || "O‘qituvchi"),
      node("div", "meta", teacher.experience_years === null || teacher.experience_years === undefined
        ? "Tajriba: ko‘rsatilmagan"
        : Number(teacher.experience_years) === 0
          ? "Tajriba: yangi ustoz"
          : "Tajriba: " + Number(teacher.experience_years) + " yil")
    );
    top.append(identity);
    card.append(top);

    card.append(node("span", "trust", "Shaxsi va profili tasdiqlangan"));
    const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    const chips = node("div", "chips");
    subjects.slice(0, 7).forEach((slug) => chips.append(node("span", "chip", slug)));
    if (subjects.length > 7) chips.append(node("span", "chip", "+" + (subjects.length - 7)));
    card.append(chips);

    if (teacher.biography) card.append(node("p", "", teacher.biography));

    const formatLabels = { individual: "Individual", group: "Guruh", both: "Individual va guruh" };
    const format = formatLabels[teacher.lesson_format] || "Dars formati ko‘rsatilmagan";
    card.append(node("p", "meta", "Dars formati: " + format));

    const languageLabels = {
      uz: "O‘zbek", ru: "Русский", en: "English", tr: "Türkçe",
      ar: "العربية", es: "Español", fr: "Français", de: "Deutsch",
      zh: "中文", ja: "日本語", ko: "한국어"
    };
    const languages = Array.isArray(teacher.teaching_languages)
      ? teacher.teaching_languages.map((code) => {
          const base = String(code).toLowerCase().split("-")[0];
          return languageLabels[base] || code;
        }).join(", ")
      : "";
    if (languages) card.append(node("p", "meta", "Tillar: " + languages));

    const foot = node("div", "teacher-foot");
    foot.append(
      node("span", "", Number(teacher.published_lesson_count || 0) + " ta ochiq dars"),
      node("span", "", "IDEA LAB Education")
    );
    card.append(foot);

    const profileLink = node("a", "profile-link", "O‘qituvchi profilini ko‘rish →");
    profileLink.href = "education-teacher.html?id=" + encodeURIComponent(String(teacher.teacher_id || ""));
    card.append(profileLink);
    return card;
  }

  function updatePagination() {
    const page = Math.floor(offset / PAGE_SIZE) + 1;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    pageLabel.textContent = page + " / " + pages;
    previous.disabled = offset <= 0;
    next.disabled = offset + PAGE_SIZE >= total;
  }

  async function loadDirectory() {
    if (!client) return;
    const thisRequest = ++requestNumber;
    status.textContent = "O‘qituvchilar katalogi yuklanmoqda…";
    grid.replaceChildren(node("div", "empty", "Ma’lumotlar yuklanmoqda…"));
    count.textContent = "Tekshirilmoqda…";

    try {
      const { data, error } = await client.rpc("idea_lab_list_public_education_teachers", {
        p_search: search.value.trim() || null,
        p_subject_slug: subject.value || null,
        p_limit: PAGE_SIZE,
        p_offset: offset
      });
      if (thisRequest !== requestNumber) return;
      if (error) throw error;

      const payload = data && typeof data === "object" ? data : {};
      const teachers = Array.isArray(payload.items) ? payload.items : [];
      total = Number.isFinite(Number(payload.total)) ? Number(payload.total) : teachers.length;
      grid.replaceChildren();

      if (!teachers.length) {
        grid.append(node("div", "empty", "Bu qidiruv bo‘yicha hozircha ochiq katalogga kiritilgan o‘qituvchi topilmadi."));
        count.textContent = "0 ta natija";
        status.textContent = "Katalog tekshirildi. Qidiruv so‘zini yoki fan filtrini o‘zgartirib ko‘ring.";
      } else {
        teachers.forEach((teacher) => grid.append(renderTeacher(teacher)));
        const from = offset + 1;
        const to = offset + teachers.length;
        count.textContent = total + " ta o‘qituvchi · " + from + "–" + to;
        status.textContent = "Faqat tekshiruvdan o‘tgan, ochiq profili tasdiqlangan va kamida bitta darsi nashr qilingan ustozlar ko‘rsatilmoqda.";
      }
      updatePagination();
    } catch (_) {
      if (thisRequest !== requestNumber) return;
      grid.replaceChildren(node("div", "empty", "O‘qituvchilar katalogini hozir yuklab bo‘lmadi. Birozdan keyin qayta urinib ko‘ring."));
      count.textContent = "Katalog vaqtincha mavjud emas";
      status.textContent = "Server bilan bog‘lanishda xatolik yuz berdi.";
      total = 0;
      updatePagination();
    }
  }

  async function loadSubjects() {
    try {
      const { data, error } = await client.schema("idea_app")
        .from("education_subjects")
        .select("slug,name_uz")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(100);
      if (error || !Array.isArray(data)) return;
      data.forEach((item) => {
        if (!item.slug || !item.name_uz) return;
        const option = document.createElement("option");
        option.value = item.slug;
        option.textContent = item.name_uz;
        subject.append(option);
      });
    } catch (_) {
      // Search remains available even if the optional subject list is unavailable.
    }
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    offset = 0;
    loadDirectory();
  });
  reset.addEventListener("click", () => {
    search.value = "";
    subject.value = "";
    offset = 0;
    loadDirectory();
  });
  previous.addEventListener("click", () => {
    offset = Math.max(0, offset - PAGE_SIZE);
    loadDirectory();
  });
  next.addEventListener("click", () => {
    if (offset + PAGE_SIZE < total) {
      offset += PAGE_SIZE;
      loadDirectory();
    }
  });

  async function init() {
    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || !config.url || !config.anonKey || !sdk || typeof sdk.createClient !== "function") {
      status.textContent = "Katalog bazasi ulanmagan. Keyinroq qayta urinib ko‘ring.";
      grid.replaceChildren(node("div", "empty", "Ta’lim katalogi konfiguratsiyasi topilmadi."));
      count.textContent = "Ulanish mavjud emas";
      return;
    }

    client = sdk.createClient(config.url, config.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    });
    await loadSubjects();
    await loadDirectory();
  }

  init();
})();
