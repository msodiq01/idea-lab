/* IDEA LAB Education — public teacher profile detail.
 * Uses a fixed RPC projection; never requests private teacher account data.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const status = $("profileStatus");
  const profile = $("teacherProfile");
  const lessonSection = $("lessonSection");
  const notice = $("nextStepNotice");
  if (!status || !profile || !lessonSection) return;

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  const initials = (name) => String(name || "").trim().split(/\s+/)
    .filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0] || "")
    .join("").toUpperCase() || "U";

  const languageLabels = {
    uz: "O‘zbek", ru: "Русский", en: "English", tr: "Türkçe",
    ar: "العربية", es: "Español", fr: "Français", de: "Deutsch",
    zh: "中文", ja: "日本語", ko: "한국어"
  };

  function renderProfile(teacher) {
    $("teacherName").textContent = teacher.display_name || "O‘qituvchi";
    $("teacherBio").textContent = teacher.biography || "O‘qituvchi hozircha tavsif kiritmagan.";
    const avatar = $("teacherAvatar");
    avatar.textContent = initials(teacher.display_name);
    const avatarUrl = String(teacher.avatar_public_url || "");
    if (avatarUrl.startsWith("https://")) {
      const img = document.createElement("img");
      img.src = avatarUrl;
      img.alt = "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => img.remove(), { once: true });
      avatar.replaceChildren(img);
    }

    const subjects = Array.isArray(teacher.subjects) ? teacher.subjects : [];
    const subjectRoot = $("teacherSubjects");
    subjectRoot.replaceChildren();
    subjects.forEach((subject) => subjectRoot.append(node("span", "pill", subject)));

    const formatLabels = { individual: "Individual dars", group: "Guruh darsi", both: "Individual va guruh" };
    const languages = Array.isArray(teacher.teaching_languages)
      ? teacher.teaching_languages.map((code) => {
          const base = String(code).toLowerCase().split("-")[0];
          return languageLabels[base] || code;
        }).join(", ")
      : "";
    const details = $("teacherDetails");
    details.replaceChildren();
    [
      ["Tajriba", teacher.experience_years === null || teacher.experience_years === undefined
        ? "Ko‘rsatilmagan"
        : Number(teacher.experience_years) === 0 ? "Yangi ustoz" : Number(teacher.experience_years) + " yil"],
      ["Dars shakli", formatLabels[teacher.lesson_format] || "Ko‘rsatilmagan"],
      ["Tillar", languages || "Ko‘rsatilmagan"]
    ].forEach(([label, value]) => {
      const item = node("div", "detail");
      item.append(node("b", "", label), node("span", "", value));
      details.append(item);
    });
    profile.hidden = false;
  }

  function renderLesson(lesson) {
    const card = node("article", "lesson");
    card.append(node("h3", "", lesson.title || "Dars"));
    card.append(node("p", "", lesson.summary || ""));
    const meta = node("div", "lesson-meta");
    const level = { all: "Barcha darajalar", beginner: "Boshlang‘ich", intermediate: "O‘rta", advanced: "Yuqori" };
    const format = { individual: "Individual", group: "Guruh", open: "Ochiq dars" };
    const delivery = { online: "Onlayn", offline: "Oflayn", hybrid: "Aralash" };
    [
      level[lesson.level] || lesson.level,
      format[lesson.lesson_format] || lesson.lesson_format,
      delivery[lesson.delivery] || lesson.delivery,
      Number(lesson.duration_minutes || 0) + " daqiqa",
      lesson.capacity === null ? "Individual" : Number(lesson.capacity) + " o‘rin"
    ].filter(Boolean).forEach((value) => meta.append(node("span", "", value)));
    card.append(meta);
    const details = document.createElement("details");
    details.style.marginTop = "12px";
    const summary = node("summary", "", "Dars tavsifi");
    const description = node("p", "", lesson.description || "");
    details.append(summary, description);
    card.append(details);
    return card;
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    const teacherId = params.get("id") || "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(teacherId)) {
      status.textContent = "O‘qituvchi profili manzili noto‘g‘ri yoki to‘liq emas.";
      return;
    }

    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || !config.url || !config.anonKey || !sdk || typeof sdk.createClient !== "function") {
      status.textContent = "Profil xizmatiga ulanish hozircha mavjud emas.";
      return;
    }

    try {
      const client = sdk.createClient(config.url, config.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      const { data, error } = await client.rpc("idea_lab_get_public_education_teacher", {
        p_teacher_public_id: teacherId
      });
      if (error) throw error;
      if (!data || !data.teacher) {
        status.textContent = "Bu profil mavjud emas yoki ommaviy ko‘rish uchun tasdiqlanmagan.";
        return;
      }

      renderProfile(data.teacher);
      const lessons = Array.isArray(data.lessons) ? data.lessons : [];
      const lessonRoot = $("teacherLessons");
      lessonRoot.replaceChildren();
      if (!lessons.length) {
        lessonRoot.append(node("div", "empty", "Hozircha nashrga tasdiqlangan darslar mavjud emas."));
      } else {
        lessons.forEach((lesson) => lessonRoot.append(renderLesson(lesson)));
      }
      lessonSection.hidden = false;
      if (notice) notice.hidden = false;
      status.textContent = "Ochiq profil va moderator tasdiqlagan darslar yuklandi.";
    } catch (_) {
      status.textContent = "Profilni yuklashda xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.";
    }
  }

  init();
})();
