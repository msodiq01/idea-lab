/* IDEA LAB Education — authenticated learner discovery of approved public lessons. */
(() => {
  "use strict";

  const status = document.getElementById("student-lessons-status");
  const list = document.getElementById("student-lessons-list");
  const search = document.getElementById("student-lesson-search");
  const filters = document.getElementById("student-lesson-filters");
  const matchedFilter = document.getElementById("student-matched-filter");
  const allFilter = document.getElementById("student-all-filter");
  if (!status || !list || !search) return;

  const make = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  let client = null;
  let lessons = [];
  let studentSubjects = new Set();
  let activeFilter = "matched";

  const labels = {
    beginner: "Boshlang‘ich",
    intermediate: "O‘rta",
    advanced: "Yuqori",
    all: "Barcha darajalar",
    individual: "Individual",
    group: "Guruh",
    open: "Ochiq dars",
    online: "Onlayn",
    offline: "Oflayn",
    hybrid: "Aralash"
  };

  function showError(message) {
    const retry = make("button", "student-lesson-retry", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      if (client) loadLessons();
      else init();
    });
    list.replaceChildren(make("div", "empty", message), retry);
    status.textContent = "Darslar katalogi bilan bog‘lanishda xatolik yuz berdi.";
  }

  function updateFilterButtons() {
    if (!filters || !matchedFilter || !allFilter) return;
    filters.hidden = studentSubjects.size === 0;
    matchedFilter.setAttribute("aria-pressed", String(activeFilter === "matched"));
    allFilter.setAttribute("aria-pressed", String(activeFilter === "all"));
  }

  function render() {
    const term = search.value.trim().toLocaleLowerCase("uz");
    const searched = lessons.filter((lesson) => [
      lesson.title, lesson.summary, lesson.description, lesson.subject_slug,
      lesson.teacher_display_name
    ].some((value) => String(value || "").toLocaleLowerCase("uz").includes(term)));
    const filtered = activeFilter === "matched" && studentSubjects.size
      ? searched.filter((lesson) => studentSubjects.has(lesson.subject_slug))
      : searched;

    list.replaceChildren();
    if (!filtered.length) {
      const empty = make("div", "empty", searched.length && activeFilter === "matched"
        ? "Siz tanlagan fanlar bo‘yicha hozircha ochiq dars topilmadi."
        : lessons.length ? "Qidiruvingiz bo‘yicha dars topilmadi."
          : "Hozircha nashrga tasdiqlangan ochiq darslar mavjud emas.");
      list.append(empty);
      if (searched.length && activeFilter === "matched") {
        const all = make("button", "student-lesson-retry", "Barcha darslarni ko‘rish");
        all.type = "button";
        all.addEventListener("click", () => {
          activeFilter = "all";
          updateFilterButtons();
          render();
        });
        list.append(all);
      }
      status.textContent = searched.length && activeFilter === "matched"
        ? "Tanlangan fanlaringizga mos dars hozircha yo‘q."
        : "Mos dars topilmadi.";
      return;
    }

    filtered.forEach((lesson) => {
      const card = make("article", "student-lesson-card");
      card.append(make("h3", "", lesson.title || "Ochiq dars"));
      card.append(make("p", "", lesson.summary || "Dars haqida qisqa ma’lumot kiritilmagan."));
      const meta = make("div", "student-lesson-meta");
      if (studentSubjects.has(lesson.subject_slug)) {
        meta.append(make("span", "", "Siz tanlagan fan"));
      }
      [
        lesson.subject_slug,
        labels[lesson.level] || lesson.level,
        labels[lesson.lesson_format] || lesson.lesson_format,
        labels[lesson.delivery] || lesson.delivery,
        Number(lesson.duration_minutes || 0) + " daqiqa"
      ].filter(Boolean).forEach((value) => meta.append(make("span", "", value)));
      card.append(meta);

      if (lesson.description) {
        const details = document.createElement("details");
        details.append(make("summary", "", "Dars tavsifini o‘qish"));
        details.append(make("p", "", lesson.description));
        card.append(details);
      }

      const actions = make("div", "student-lesson-actions");
      const teacherId = String(lesson.teacher_public_id || "");
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(teacherId)) {
        const teacher = make("a", "", "Ustoz profili va sinov darsi →");
        teacher.href = "education-teacher.html?id=" + encodeURIComponent(teacherId);
        actions.append(teacher);
      }
      const requestButton = make("button", "student-lesson-request-button", "Ustozga so‘rov yuborish");
      requestButton.type = "button";
      requestButton.dataset.lessonRequest = String(lesson.lesson_id || "");
      requestButton.disabled = !requestButton.dataset.lessonRequest;
      actions.append(requestButton);
      card.append(actions);
      list.append(card);
    });
    status.textContent = filtered.length + " ta dars ko‘rsatilmoqda." +
      (activeFilter === "matched" && studentSubjects.size ? " · fanlaringizga mos" : "");
  }

  async function loadLessons() {
    status.textContent = "Tasdiqlangan darslar yuklanmoqda…";
    list.replaceChildren(make("div", "empty", "Katalogdan ma’lumot olinmoqda…"));
    try {
      const response = await client.rpc("idea_lab_list_published_education_lessons", {
        p_subject_slug: null,
        p_limit: 50
      });
      if (!response || response.error || !Array.isArray(response.data)) {
        showError("Ochiq darslarni hozir yuklab bo‘lmadi.");
        return;
      }
      lessons = response.data.filter((lesson) =>
        lesson && typeof lesson.title === "string" &&
        typeof lesson.teacher_display_name === "string" &&
        typeof lesson.teacher_public_id === "string"
      );
      try {
        const profile = await window.IDEALAB_DATA.getEducationStudentProfile();
        if (profile && profile.ok && profile.data && Array.isArray(profile.data.subjects)) {
          studentSubjects = new Set(profile.data.subjects);
        }
      } catch (_) {
        studentSubjects = new Set();
      }
      if (!lessons.some((lesson) => studentSubjects.has(lesson.subject_slug))) {
        activeFilter = "all";
      } else {
        activeFilter = "matched";
      }
      updateFilterButtons();
      render();
      if (!lessons.length) status.textContent = "Hozircha tasdiqlangan ochiq darslar yo‘q.";
    } catch (_) {
      showError("Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.");
    }
  }

  async function init() {
    const auth = window.IDEALAB_AUTH;
    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!auth || typeof auth.getSession !== "function" ||
        typeof auth.getClient !== "function") {
      showError("Kirish xizmati yuklanmadi. Sahifani yangilang.");
      return;
    }

    try {
      if (!auth.getClient() && typeof auth.configure === "function") {
        const setup = auth.configure(config, sdk);
        if (!setup || !setup.ok) {
          showError("Ta’lim xizmati hozircha ulanmagan.");
          return;
        }
      }
      const sessionResult = await auth.getSession();
      if (!sessionResult || !sessionResult.ok) {
        showError("Akkaunt holatini tekshirib bo‘lmadi.");
        return;
      }
      const session = sessionResult.data && sessionResult.data.session;
      if (!session || !session.user || !session.user.id) {
        window.location.replace("auth.html?next=" + encodeURIComponent("student-cabinet.html#student-lessons-panel"));
        return;
      }
      client = auth.getClient();
      if (!client || typeof client.rpc !== "function") {
        showError("Darslar katalogi xizmati ulanmagan.");
        return;
      }
      await loadLessons();
    } catch (_) {
      showError("O‘quvchi darslari bo‘limini yuklashda xatolik yuz berdi.");
    }
  }

  search.addEventListener("input", render);
  if (matchedFilter) matchedFilter.addEventListener("click", () => {
    activeFilter = "matched";
    updateFilterButtons();
    render();
  });
  if (allFilter) allFilter.addEventListener("click", () => {
    activeFilter = "all";
    updateFilterButtons();
    render();
  });
  init();
})();
