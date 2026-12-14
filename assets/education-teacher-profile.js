/* IDEA LAB Education — private teacher profile save/load.
 * Writes are restricted to the isolated Vercel preview + staging Supabase project.
 * The production domain and any non-preview host are fail-closed.
 */
(() => {
  "use strict";
  const form = document.getElementById("profileForm");
  const result = document.getElementById("formResult");
  const optionsRoot = document.getElementById("subjectOptions");
  const saveButton = document.getElementById("saveProfileButton");
  if (!form || !result || !optionsRoot || !saveButton) return;

  const STAGING_URL = "https://qyvoukgucxazdqxndptg.supabase.co";
  const host = window.location && window.location.hostname ? window.location.hostname : "";
  const previewHost = /^idea-lab-preview-[a-z0-9-]+\.vercel\.app$/i.test(host);
  const config = window.IDEALAB_CONFIG;
  const safeStaging = previewHost &&
    window.IDEALAB_ENVIRONMENT === "staging" &&
    config && config.environment === "staging" && config.url === STAGING_URL;
  let client = null;
  let catalogueReady = false;
  let sessionUser = null;

  const show = (message, kind) => {
    result.className = "result show " + (kind === "ok" ? "ok" : "error");
    result.textContent = message;
  };
  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const locale = ["uz", "ru", "en"].includes(document.documentElement.lang)
    ? document.documentElement.lang : "uz";
  const localized = (row, key) => row[key + "_" + locale] || row[key + "_uz"] || row[key + "_en"] || "";

  function renderSubjects(categories, subjects, selected = []) {
    const byCategory = new Map();
    subjects.forEach(subject => {
      const list = byCategory.get(subject.category_id) || [];
      list.push(subject);
      byCategory.set(subject.category_id, list);
    });
    const groups = categories.map(category => {
      const section = make("section", "subject-group");
      const heading = make("strong", "", localized(category, "name"));
      const checks = make("div", "checks");
      (byCategory.get(category.id) || []).forEach(subject => {
        const label = make("label", "");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.name = "subjects";
        input.value = subject.slug;
        input.checked = selected.includes(subject.slug);
        input.addEventListener("change", () => {
          const checked = optionsRoot.querySelectorAll('input[name="subjects"]:checked').length;
          optionsRoot.setAttribute("aria-invalid", String(checked < 1 || checked > 20));
        });
        label.append(input, document.createTextNode(" " + localized(subject, "name")));
        checks.append(label);
      });
      section.append(heading, checks);
      return section;
    });
    optionsRoot.replaceChildren(...groups);
    catalogueReady = subjects.length > 0;
    if (!catalogueReady) {
      optionsRoot.append(make("span", "help", "Hozircha faol fanlar topilmadi."));
    }
  }

  async function loadCatalogue() {
    const db = client.schema("idea_app");
    const [categoryResult, subjectResult] = await Promise.all([
      db.from("education_subject_categories")
        .select("id,name_uz,name_ru,name_en,sort_order")
        .eq("is_active", true).order("sort_order", { ascending: true }).limit(20),
      db.from("education_subjects")
        .select("id,category_id,slug,name_uz,name_ru,name_en,sort_order")
        .eq("is_active", true).order("sort_order", { ascending: true }).limit(200)
    ]);
    if (categoryResult.error || subjectResult.error) throw new Error("catalogue");
    return { categories: categoryResult.data || [], subjects: subjectResult.data || [] };
  }

  async function loadProfile() {
    const response = await client.rpc("idea_lab_get_my_education_teacher_profile");
    if (response.error) throw new Error("profile");
    const profile = response.data;
    if (!profile) return;
    document.getElementById("displayName").value = profile.display_name || "";
    document.getElementById("bio").value = profile.bio || "";
    document.getElementById("languages").value = profile.languages || "";
    document.getElementById("experience").value = profile.experience_years ?? "";
    document.getElementById("method").value = profile.teaching_method || "";
    document.getElementById("qualifications").value = profile.qualifications || "";
    [["bio","bioCount",600],["method","methodCount",300],["qualifications","qualCount",1500]].forEach(([fieldId,countId,max]) => {
      const field = document.getElementById(fieldId);
      document.getElementById(countId).textContent = field.value.length + " / " + max;
    });
    return Array.isArray(profile.subjects) ? profile.subjects : [];
  }

  async function save(payload, output) {
    if (!safeStaging || !client) {
      show("Xavfsizlik sababli saqlash o‘chirildi: bu sahifa faqat alohida staging preview’da ishlaydi. Ma’lumot yuborilmadi.", "error");
      return;
    }
    if (!sessionUser) {
      show("Saqlash uchun staging akkauntiga kiring. Kirish sahifasiga o‘tish: auth.html?next=teacher-profile.html", "error");
      return;
    }
    if (!catalogueReady) {
      show("Fanlar katalogi yuklanmadi. Hozircha saqlash mumkin emas.", "error");
      return;
    }
    saveButton.disabled = true;
    saveButton.textContent = "Saqlanmoqda…";
    try {
      const response = await client.rpc("idea_lab_save_my_education_teacher_profile", {
        p_display_name: payload.display_name,
        p_subjects: payload.subjects,
        p_experience_years: payload.experience_years,
        p_teaching_method: payload.teaching_method,
        p_qualifications: payload.qualifications,
        p_bio: payload.bio,
        p_languages: payload.languages
      });
      if (response.error) {
        show("Profil saqlanmadi. Kiritilgan fanlar va maydonlarni tekshirib, qayta urinib ko‘ring.", "error");
        return;
      }
      show("Profil staging bazasida shaxsiy tarzda saqlandi. U ommaviy katalogga chiqarilmadi va moderator tasdig‘isiz e’lon qilinmaydi.", "ok");
    } catch (_) {
      show("Saqlash vaqtida aloqa xatosi yuz berdi. Ma’lumotlar holatini qayta tekshiring.", "error");
    } finally {
      saveButton.disabled = false;
      saveButton.textContent = "Staging’da saqlash";
    }
  }

  window.IDEA_EDUCATION_TEACHER_PROFILE = Object.freeze({ save });

  async function init() {
    if (!safeStaging || !window.supabase || typeof window.supabase.createClient !== "function") {
      saveButton.textContent = "Saqlash staging’da mavjud";
      show("Bu manzil staging preview emas. Profilni saqlash xavfsizlik sababli o‘chirilgan; hech qanday ma’lumot yuborilmadi.", "error");
      return;
    }
    const auth = window.IDEALAB_AUTH;
    if (!auth || !auth.configure(config, window.supabase).ok) {
      show("Staging Auth xizmatini ishga tushirib bo‘lmadi. Ma’lumot yuborilmadi.", "error");
      return;
    }
    client = auth.getClient();
    try {
      const sessionResult = await client.auth.getSession();
      if (sessionResult.error) throw new Error("session");
      sessionUser = sessionResult.data && sessionResult.data.session && sessionResult.data.session.user
        ? sessionResult.data.session.user : null;
      const catalogue = await loadCatalogue();
      const selected = sessionUser ? await loadProfile() : [];
      renderSubjects(catalogue.categories, catalogue.subjects, selected || []);
      if (!sessionUser) {
        show("Fanlar katalogi tayyor. Profilni saqlash uchun staging akkauntiga kiring: auth.html?next=teacher-profile.html", "error");
        return;
      }
      show("Staging akkaunti faol. Profil ma’lumotlari shaxsiy jadvalda saqlanadi.", "ok");
    } catch (_) {
      show("Staging profil xizmatini yuklab bo‘lmadi. Hech qanday ma’lumot saqlanmadi.", "error");
    }
  }

  form.addEventListener("submit", () => {
    if (!safeStaging) return;
    if (!sessionUser) {
      show("Saqlash uchun staging akkauntiga kiring: auth.html?next=teacher-profile.html", "error");
    }
  });
  init();
})();
