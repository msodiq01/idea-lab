/* IDEA LAB Education — public subject catalogue.
 * Reads curated category/subject metadata only. No user session or profile fields.
 */
(() => {
  "use strict";

  const root = document.getElementById("directionGrid");
  const status = document.getElementById("catalogStatus");
  if (!root || !status) return;

  const icons = Object.freeze({
    calculator: "∑",
    languages: "文",
    code: "⌘",
    scale: "⚖",
    palette: "✎",
    briefcase: "⚙"
  });

  const locale = ["uz", "ru", "en"].includes(document.documentElement.lang)
    ? document.documentElement.lang
    : "uz";

  const localized = (row, field) =>
    row[field + "_" + locale] || row[field + "_uz"] || row[field + "_en"] || "";

  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  };

  const lessonGrid = document.getElementById("publishedLessonGrid");
  const lessonStatus = document.getElementById("lessonCatalogStatus");

  function lessonCard(lesson) {
    const card = make("article", "format");
    card.append(make("b", "", lesson.title));
    card.append(make("span", "", lesson.summary));
    const meta = make("span", "subject-chip",
      [lesson.subject_slug, lesson.level, lesson.lesson_format, lesson.delivery,
       lesson.duration_minutes + " daqiqa",
       lesson.capacity === null ? "Individual" : lesson.capacity + " o‘rin"].join(" · "));
    card.append(meta);
    const teacherId = String(lesson.teacher_public_id || "");
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(teacherId)) {
      const teacherLink = make("a", "subject-chip lesson-teacher-link", "Ustoz: " + (lesson.teacher_display_name || "O‘qituvchi profilini ko‘rish"));
      teacherLink.href = "education-teacher.html?id=" + encodeURIComponent(teacherId);
      teacherLink.setAttribute("aria-label", "O‘qituvchi profilini ko‘rish: " + (lesson.teacher_display_name || "O‘qituvchi"));
      card.append(teacherLink);
    }
    const details = document.createElement("details");
    const summary = make("summary", "", "Dars haqida batafsil");
    details.append(summary, make("p", "", lesson.description));
    card.append(details);
    return card;
  }

  function showLessonCatalogError(client, message) {
    const card = make("article", "format", message);
    const retry = make("button", "btn btn-secondary", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      lessonStatus.textContent = "Ochiq darslar qayta yuklanmoqda…";
      loadPublishedLessons(client);
    });
    lessonGrid.replaceChildren(card, retry);
    lessonStatus.textContent = "Katalog bilan bog‘lanishda xatolik yuz berdi.";
  }

  async function loadPublishedLessons(client) {
    if (!lessonGrid || !lessonStatus) return;
    try {
      const response = await client.rpc("idea_lab_list_published_education_lessons", {
        p_subject_slug: null, p_limit: 24
      });
      if (response.error) {
        showLessonCatalogError(client, "Ochiq darslar katalogini yuklab bo‘lmadi.");
        return;
      }
      const lessons = Array.isArray(response.data) ? response.data : [];
      lessonGrid.replaceChildren();
      if (!lessons.length) {
        lessonGrid.append(make("article", "format",
          "Hozircha moderator tasdiqlagan ochiq darslar yo‘q."));
        lessonStatus.textContent = "Katalog tekshirildi. Yangi tasdiqlangan darslar shu yerda paydo bo‘ladi.";
        return;
      }
      lessons.forEach((lesson) => lessonGrid.append(lessonCard(lesson)));
      lessonStatus.textContent = lessons.length + " ta tasdiqlangan dars ko‘rsatilmoqda.";
    } catch (_) {
      showLessonCatalogError(client, "Ochiq darslar katalogini hozir yuklab bo‘lmadi.");
    }
  }

  function render(categories, subjects) {
    const byCategory = new Map();
    subjects.forEach((subject) => {
      const list = byCategory.get(subject.category_id) || [];
      list.push(subject);
      byCategory.set(subject.category_id, list);
    });

    const cards = categories.map((category) => {
      const card = make("article", "direction");
      card.append(
        make("div", "direction-icon", icons[category.icon_key] || "•"),
        make("h3", "", localized(category, "name")),
        make("p", "", localized(category, "description"))
      );

      const chips = make("div", "subject-chips");
      const items = byCategory.get(category.id) || [];
      if (!items.length) {
        chips.append(make("span", "subject-chip muted", "Fanlar ro‘yxati tayyorlanmoqda"));
      } else {
        items.forEach((subject) => {
          chips.append(make("span", "subject-chip", localized(subject, "name")));
        });
      }
      card.append(chips);
      return card;
    });

    root.replaceChildren(...cards);
  }

  async function init() {
    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || !config.url || !config.anonKey || !sdk || typeof sdk.createClient !== "function") {
      status.textContent = "Katalog bazasi hozircha ulanmagan. Boshlang‘ich yo‘nalishlar ko‘rsatilmoqda.";
      return;
    }

    try {
      const client = sdk.createClient(config.url, config.anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false
        }
      });
      await loadPublishedLessons(client);
      const db = client.schema("idea_app");
      const [categoryResult, subjectResult] = await Promise.all([
        db.from("education_subject_categories")
          .select("id,slug,name_uz,name_ru,name_en,description_uz,description_ru,description_en,icon_key,sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .limit(12),
        db.from("education_subjects")
          .select("id,category_id,slug,name_uz,name_ru,name_en,description_uz,description_ru,description_en,sort_order")
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .limit(100)
      ]);

      if (categoryResult.error || subjectResult.error) {
        status.textContent = "Katalogning bazadagi versiyasi hali ulanmagan. Boshlang‘ich yo‘nalishlar ko‘rsatilmoqda.";
        return;
      }

      const categories = categoryResult.data || [];
      const subjects = subjectResult.data || [];
      if (!categories.length) {
        root.replaceChildren(make("div", "catalog-empty", "Hozircha faol fan yo‘nalishlari mavjud emas."));
        status.textContent = "Katalog bazadan tekshirildi.";
        return;
      }

      render(categories, subjects);
      status.textContent = "Yo‘nalishlar va fanlar katalogi bazadan yuklandi.";
    } catch (_) {
      status.textContent = "Katalogni yuklash vaqtincha imkonsiz. Boshlang‘ich yo‘nalishlar ko‘rsatilmoqda.";
    }
  }

  init();
})();
