/* IDEA LAB Education — public teacher profile and free trial booking.
 * Public reads use approved projections; booking requires an authenticated student.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const status = $("profileStatus");
  const profile = $("teacherProfile");
  const lessonSection = $("lessonSection");
  const trialSection = $("trialSection");
  const trialStatus = $("trialStatus");
  const trialSlots = $("trialSlots");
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

  function formatSlot(slot) {
    const date = new Date(slot.starts_at);
    if (Number.isNaN(date.getTime())) return "Sana ma’lum emas";
    try {
      return new Intl.DateTimeFormat("uz-UZ", {
        dateStyle: "full", timeStyle: "short", timeZone: slot.timezone
      }).format(date);
    } catch (_) {
      return date.toLocaleString("uz-UZ");
    }
  }

  async function loadIntroVideo(client, teacherId) {
    const section = $("introVideoSection");
    const frame = $("introVideoFrame");
    const description = $("introVideoDescription");
    if (!section || !frame) return;
    let result;
    try {
      result = await client.rpc("idea_lab_get_public_education_teacher_intro_video", {
        p_teacher_public_id: teacherId
      });
    } catch (_) {
      return;
    }
    const { data, error } = result || {};
    if (error || !data || !data.embed_url) return;

    let embed;
    try { embed = new URL(data.embed_url); } catch (_) { return; }
    if (embed.protocol !== "https:" ||
        !["www.youtube-nocookie.com", "player.vimeo.com"].includes(embed.hostname)) return;

    const iframe = document.createElement("iframe");
    iframe.src = embed.toString();
    iframe.title = data.title || "O‘qituvchining tanishuv videosi";
    iframe.loading = "lazy";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.allow = "accelerometer; encrypted-media; picture-in-picture; web-share";
    iframe.allowFullscreen = true;
    frame.replaceChildren(iframe);
    if (description && data.description) {
      description.textContent = data.description;
      description.hidden = false;
    }
    section.hidden = false;
  }

  function showTrialSlotsError(client, teacherId) {
    const retry = node("button", "", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      trialStatus.textContent = "Sinov darsi vaqtlari qayta yuklanmoqda…";
      loadTrialSlots(client, teacherId);
    });
    trialStatus.textContent = "Sinov darsi vaqtlarini yuklab bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
    trialSlots.replaceChildren(node("div", "empty", "Jadval vaqtincha mavjud emas."), retry);
  }

  async function loadTrialSlots(client, teacherId) {
    if (!trialSection || !trialStatus || !trialSlots) return;
    trialSection.hidden = false;
    trialStatus.textContent = "Bo‘sh sinov darsi vaqtlar yuklanmoqda…";
    trialSlots.replaceChildren(node("div", "empty", "Vaqtlar yuklanmoqda…"));
    let result;
    try {
      result = await client.rpc("idea_lab_list_public_education_free_trial_slots", {
        p_teacher_public_id: teacherId,
        p_from: null,
        p_to: null,
        p_limit: 20
      });
    } catch (_) {
      showTrialSlotsError(client, teacherId);
      return;
    }
    const { data, error } = result || {};
    if (error) {
      showTrialSlotsError(client, teacherId);
      return;
    }

    const slots = Array.isArray(data) ? data : [];
    trialSlots.replaceChildren();
    if (!slots.length) {
      trialStatus.textContent = "Hozircha band qilish mumkin bo‘lgan bo‘sh vaqt yo‘q.";
      trialSlots.append(node("div", "empty", "O‘qituvchi yangi vaqt ochganda shu yerda ko‘rinadi."));
      return;
    }

    trialStatus.textContent = slots.length + " ta bo‘sh sinov darsi vaqti mavjud.";
    slots.forEach((slot) => {
      const card = node("article", "trial-slot");
      card.append(
        node("b", "", formatSlot(slot)),
        node("small", "", Number(slot.duration_minutes || 0) + " daqiqa · " + (slot.timezone || "Vaqt mintaqasi ko‘rsatilmagan"))
      );
      const button = node("button", "", "Bepul sinov darsini band qilish");
      button.type = "button";
      button.addEventListener("click", async () => {
        const auth = window.IDEALAB_AUTH;
        if (!auth || typeof auth.getSession !== "function") {
          trialStatus.textContent = "Kirish xizmati yuklanmadi. Sahifani yangilang.";
          return;
        }
        button.disabled = true;
        button.textContent = "Akkaunt tekshirilmoqda…";
        try {
          const sessionResult = await auth.getSession();
          if (!sessionResult.ok) {
            trialStatus.textContent = "Akkaunt holatini tekshirib bo‘lmadi. Qayta urinib ko‘ring.";
            return;
          }
          const session = sessionResult.data && sessionResult.data.session;
          if (!session || !session.user || !session.user.id) {
            const next = window.location.pathname + window.location.search;
            window.location.assign("auth.html?next=" + encodeURIComponent(next));
            return;
          }

          const roleResult = await client.rpc("idea_lab_get_my_education_roles");
          if (roleResult.error || !Array.isArray(roleResult.data)) {
            trialStatus.textContent = "O‘quvchi kabinetingiz holatini aniqlab bo‘lmadi.";
            return;
          }
          if (!roleResult.data.includes("student")) {
            trialStatus.textContent = "Sinov darsini band qilish uchun avval o‘quvchi kabinetini tanlang.";
            trialSlots.append(node("a", "role-link", "O‘quvchi kabinetini tanlash →"));
            trialSlots.lastElementChild.href = "education-role.html";
            return;
          }

          button.textContent = "Vaqt band qilinmoqda…";
          const booking = await client.rpc("idea_lab_book_education_free_trial", {
            p_slot_id: slot.slot_id
          });
          if (booking.error) {
            const message = String(booking.error.message || "");
            if (message.includes("active free trial")) {
              trialStatus.textContent = "Sizda bu ustoz bilan faol bepul sinov darsi bandi mavjud. Yangi band yaratish shart emas.";
              button.disabled = true;
              button.textContent = "Band allaqachon mavjud";
              const existingLink = node("a", "role-link", "Mavjud bandni va jonli xonani ochish →");
              existingLink.href = "student-cabinet.html#student-free-trials-panel";
              existingLink.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:40px;margin-top:10px";
              button.replaceWith(existingLink);
            } else if (message.includes("no longer available")) {
              trialStatus.textContent = "Bu vaqt endi bo‘sh emas. Jadval yangilanmoqda.";
              await loadTrialSlots(client, teacherId);
            } else if (message.includes("Student profile required")) {
              trialStatus.textContent = "Bepul sinov darsi uchun o‘quvchi profilini yarating.";
            } else {
              trialStatus.textContent = "Band qilish bajarilmadi. Qayta urinib ko‘ring.";
            }
            return;
          }

          await loadTrialSlots(client, teacherId);
          trialStatus.textContent = "Bepul sinov darsi muvaffaqiyatli band qilindi. Sana: " + formatSlot(booking.data || slot) + ". Dars xonasi tafsilotlari keyingi bosqichda ulanadi.";
        } catch (_) {
          trialStatus.textContent = "Band qilishda server xatosi yuz berdi. Qayta urinib ko‘ring.";
        } finally {
          button.disabled = false;
          button.textContent = "Bepul sinov darsini band qilish";
        }
      });
      card.append(button);
      trialSlots.append(card);
    });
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
    const auth = window.IDEALAB_AUTH;
    if (!config || !config.url || !config.anonKey || !sdk || typeof sdk.createClient !== "function" ||
        !auth || typeof auth.configure !== "function" || typeof auth.getClient !== "function") {
      status.textContent = "Profil xizmatiga ulanish hozircha mavjud emas.";
      return;
    }

    try {
      const setup = auth.configure(config, sdk);
      const client = setup && setup.ok ? auth.getClient() : null;
      if (!client) {
        status.textContent = "Profil xizmatiga ulanish hozircha mavjud emas.";
        return;
      }
      const { data, error } = await client.rpc("idea_lab_get_public_education_teacher", {
        p_teacher_public_id: teacherId
      });
      if (error) throw error;
      if (!data || !data.teacher) {
        status.textContent = "Bu profil mavjud emas yoki ommaviy ko‘rish uchun tasdiqlanmagan.";
        return;
      }

      renderProfile(data.teacher);
      await loadIntroVideo(client, teacherId);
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
      await loadTrialSlots(client, teacherId);
      status.textContent = "Ochiq profil va avtomatik tasdiqlangan darslar yuklandi.";
    } catch (_) {
      status.textContent = "Profilni yuklashda xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.";
    }
  }

  init();
})();
