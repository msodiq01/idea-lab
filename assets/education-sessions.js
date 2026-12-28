/* IDEA LAB — individual/group lesson scheduling and enrollment */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const db = (client) => client.schema("idea_app");
  let client = null;
  let user = null;
  let activeRole = null;
  let ownSessions = [];
  let teacherLessons = [];
  let availableSessions = [];
  let studentEnrollmentRows = [];
  let studentSessionsById = new Map();
  let studentConfirmedSessions = [];
  let scheduleView = "month";
  let scheduleAnchor = new Date();
  let teacherStudentRows = [];
  let teacherSessionsById = new Map();

  const labels = {
    draft: "Qoralama",
    pending_review: "Tekshiruvda",
    published: "Ochiq",
    rejected: "Rad etilgan",
    cancelled: "Bekor qilingan",
    completed: "Yakunlangan",
    pending: "Ko‘rib chiqilmoqda",
    confirmed: "Tasdiqlangan",
  };

  function node(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value == null ? "" : String(value);
    return el;
  }

  function message(id, value, isError = false) {
    const el = $(id);
    if (!el) return;
    el.textContent = value || "";
    el.dataset.state = isError ? "error" : "ok";
  }

  function formatDate(value, timezone = "Asia/Tashkent") {
    try {
      return new Intl.DateTimeFormat("uz-UZ", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: timezone,
      }).format(new Date(value));
    } catch (_) {
      return new Date(value).toLocaleString();
    }
  }

  function statusTag(status) {
    return node("span", "tag", labels[status] || "Holat noma’lum");
  }

  function empty(root, text) {
    root.replaceChildren(node("div", "edu-empty", text));
  }
  function applyOpenSessionFilters() {
    const root = $("openSessionsList");
    if (!root) return;
    const query = ($("openSessionSearch")?.value || "").trim().toLocaleLowerCase("uz");
    const type = $("openSessionType")?.value || "";
    const sort = $("openSessionSort")?.value || "soonest";
    const rows = availableSessions.filter((row) => {
      const searchable = [row.title, row.subject, row.description].filter(Boolean).join(" ").toLocaleLowerCase("uz");
      return (!query || searchable.includes(query)) && (!type || row.session_type === type);
    }).sort((a, b) => {
      const difference = new Date(a.starts_at) - new Date(b.starts_at);
      return sort === "latest" ? -difference : difference;
    });
    const count = $("openSessionCount");
    if (count) count.textContent = rows.length + " ta mos mashg‘ulot";
    if (!rows.length) {
      empty(root, availableSessions.length
        ? "Bu qidiruv va filtr bo‘yicha mashg‘ulot topilmadi. Filtrlarni o‘zgartirib ko‘ring."
        : "Hozircha yozilish mumkin bo‘lgan ochiq mashg‘ulot yo‘q. Yangi darslar e’lon qilinganda shu yerda chiqadi.");
      return;
    }
    root.replaceChildren(...rows.map((row) => renderSessionCard(row, "student")));
  }
  function renderStudentEnrollment(row) {
    const session = studentSessionsById.get(row.session_id);
    const card = node("article", "card", "");
    const head = node("div", "course-top", "");
    head.append(node("span", "tag", session?.session_type === "group" ? "Guruh mashg‘uloti" : "Individual dars"));
    head.append(statusTag(row.status));
    card.append(head);
    if (session?.lesson_id) card.append(node("span", "tag", "Kurs bilan bog‘langan"));
    card.append(
      node("h3", "", session ? session.title : "Mashg‘ulot"),
      node("p", "", session ? session.subject + " · " + formatDate(session.starts_at, session.timezone) + " · " + session.duration_minutes + " daqiqa" : "Mashg‘ulot ma’lumoti")
    );
    if (row.status === "confirmed" && session?.status === "published") {
      const join = node("button", "smallbtn hot", "Jonli darsga kirish");
      join.type = "button";
      join.addEventListener("click", () => {
        if (window.IDEA_EDU_CLASSROOM) window.IDEA_EDU_CLASSROOM.open(session.id, "student");
        else message("studentLessonsMessage", "Jonli sinfxona moduli yuklanmadi.", true);
      });
      card.append(join);
    }
    if (row.status === "pending") {
      const cancel = node("button", "smallbtn", "Yozilishni bekor qilish");
      cancel.type = "button";
      cancel.addEventListener("click", async () => {
        cancel.disabled = true;
        try {
          const result = await db(client).from("education_session_enrollments")
            .delete().eq("id", row.id).select("id").single();
          if (result.error) throw result.error;
          message("studentLessonsMessage", "Yozilish so‘rovi bekor qilindi.");
          await loadStudent();
        } catch (error) {
          message("studentLessonsMessage", error.message || "Yozilishni bekor qilib bo‘lmadi.", true);
          cancel.disabled = false;
        }
      });
      card.append(cancel);
    }
    return card;
  }

  function applyStudentLessonFilters() {
    const root = $("studentEnrollmentsList");
    if (!root) return;
    const query = ($("studentLessonSearch")?.value || "").trim().toLocaleLowerCase("uz");
    const status = $("studentLessonStatus")?.value || "";
    const rows = studentEnrollmentRows.filter((row) => {
      const session = studentSessionsById.get(row.session_id);
      const searchable = [session?.title, session?.subject].filter(Boolean).join(" ").toLocaleLowerCase("uz");
      return (!query || searchable.includes(query)) && (!status || row.status === status);
    });
    const count = $("studentLessonCount");
    if (count) count.textContent = rows.length + " ta dars yozilishi";
    if (!rows.length) {
      empty(root, studentEnrollmentRows.length
        ? "Tanlangan filtr bo‘yicha dars topilmadi."
        : "Siz hali biror mashg‘ulotga yozilmagansiz. Ochiq mashg‘ulotlardan o‘zingizga mos darsni tanlang.");
      return;
    }
    root.replaceChildren(...rows.map(renderStudentEnrollment));
  }

  async function getContext(role) {
    const auth = window.IDEALAB_AUTH;
    client = auth && auth.getClient();
    if (!client) throw new Error("Akkaunt xizmati ulanmagan.");
    const sessionResult = await auth.getSession();
    if (!sessionResult.ok || !sessionResult.data?.session?.user) {
      throw new Error("Kirish sessiyasi topilmadi. Qayta kiring.");
    }
    user = sessionResult.data.session.user;
    activeRole = role;
    const profileResult = await db(client).from("education_profiles")
      .select("display_name,role,teacher_verification_status")
      .eq("user_id", user.id)
      .eq("role", role)
      .maybeSingle();
    if (profileResult.error) throw profileResult.error;
    if (!profileResult.data) {
      const moderator = await client.rpc("idea_lab_is_education_session_moderator");
      if (moderator.error) throw moderator.error;
      if (moderator.data === true) return null;
      throw new Error("Ta’lim profilingiz topilmadi.");
    }
    return profileResult.data;
  }

  async function isSessionModerator() {
    if (!client || !user) return false;
    const result = await client.rpc("idea_lab_is_education_session_moderator");
    if (result.error) throw result.error;
    return result.data === true;
  }

  function ensureModeratorPanel() {
    let panel = $("educationSessionModeratorQueue");
    if (panel) return panel;
    const main = document.querySelector("main");
    if (!main) return null;
    panel = node("section", "wrap edu-workspace-section", "");
    panel.id = "educationSessionModeratorQueue";
    const heading = node("div", "section-head", "");
    const title = node("div", "", "");
    title.append(node("div", "eyebrow", "TA’LIM MODERATSIYASI"),
      node("h2", "", "Jonli mashg‘ulotlar tekshiruvi"),
      node("p", "", "Faqat boshqa o‘qituvchilar yuborgan mashg‘ulotlarni tasdiqlang yoki qayta ishlashga qaytaring."));
    heading.append(title);
    const status = node("p", "gate-message", "");
    status.id = "educationSessionModeratorMessage";
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const list = node("div", "cards", "");
    list.id = "educationSessionModeratorList";
    panel.append(heading, status, list);
    main.prepend(panel);
    return panel;
  }

  async function loadModeratorQueue() {
    if (!await isSessionModerator()) return;
    const panel = ensureModeratorPanel();
    if (!panel) return;
    const status = $("educationSessionModeratorMessage");
    const list = $("educationSessionModeratorList");
    status.textContent = "Tekshiruv navbati yuklanmoqda…";
    const result = await db(client).from("education_sessions")
      .select("id,teacher_id,teacher_display_name,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,created_at,status")
      .eq("status", "pending_review")
      .order("created_at", { ascending: true })
      .limit(100);
    if (result.error) throw result.error;
    const rows = result.data || [];
    if (!rows.length) {
      empty(list, "Tekshiruv kutayotgan mashg‘ulotlar yo‘q.");
      status.textContent = "Tekshiruv navbati bo‘sh.";
      return;
    }
    list.replaceChildren();
    rows.forEach((row) => {
      const card = node("article", "card", "");
      card.append(
        node("span", "tag", row.session_type === "individual" ? "Individual dars" : "Guruh mashg‘uloti"),
        node("h3", "", row.title),
        node("p", "", (row.teacher_display_name || "O‘qituvchi") + " · " + row.subject),
        node("p", "", formatDate(row.starts_at, row.timezone) + " · " + row.duration_minutes + " daqiqa · " +
          (row.session_type === "individual" ? "1 o‘quvchi" : row.max_students + " o‘quvchi")),
        node("p", "", row.description || "Qo‘shimcha tavsif berilmagan.")
      );
      const actions = node("div", "card-actions", "");
      for (const [nextStatus, label] of [["published", "Tasdiqlash"], ["rejected", "Qayta ishlashga qaytarish"]]) {
        const button = node("button", "smallbtn" + (nextStatus === "published" ? " hot" : ""), label);
        button.type = "button";
        button.addEventListener("click", async () => {
          button.disabled = true;
          status.textContent = "Moderator qarori saqlanmoqda…";
          try {
            const update = await db(client).from("education_sessions")
              .update({ status: nextStatus })
              .eq("id", row.id)
              .eq("status", "pending_review")
              .select("id")
              .single();
            if (update.error) throw update.error;
            status.textContent = nextStatus === "published"
              ? "Mashg‘ulot tasdiqlandi."
              : "Mashg‘ulot qayta ishlashga qaytarildi.";
            await loadModeratorQueue();
          } catch (error) {
            status.textContent = error.message || "Moderator qarori saqlanmadi.";
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(actions);
      list.append(card);
    });
    status.textContent = rows.length + " ta mashg‘ulot tekshiruvda.";
  }

  function renderSessionCard(row, mode) {
    const card = node("article", "card", "");
    const head = node("div", "course-top", "");
    head.append(node("span", "tag", row.session_type === "individual" ? "Individual dars" : "Guruh mashg‘uloti"));
    head.append(statusTag(row.status));
    if (row.lesson_id) head.append(node("span", "tag", "Kurs bilan bog‘langan"));
    const title = node("h3", "", row.title);
    const details = node("p", "", row.subject + " · " + formatDate(row.starts_at, row.timezone) +
      " · " + row.duration_minutes + " daqiqa");
    const capacity = node("p", "", row.session_type === "individual"
      ? "1 nafar o‘quvchi uchun"
      : "Guruh sig‘imi: " + row.max_students + " nafar");
    card.append(head, title, details, capacity);
    if (row.description) card.append(node("p", "", row.description));

    if (mode === "teacher" && row.status === "published") {
      const join = node("button", "smallbtn hot", "Jonli sinfxonani ochish");
      join.type = "button";
      join.addEventListener("click", () => {
        if (window.IDEA_EDU_CLASSROOM) window.IDEA_EDU_CLASSROOM.open(row.id, "teacher");
        else message("teacherSessionsMessage", "Jonli sinfxona moduli yuklanmadi.", true);
      });
      card.append(join);
    }

    if (mode === "teacher" && row.status === "draft") {
      const submit = node("button", "smallbtn hot", "Tekshiruvga yuborish");
      submit.type = "button";
      submit.addEventListener("click", async () => {
        submit.disabled = true;
        try {
          const result = await db(client).from("education_sessions")
            .update({ status: "pending_review" })
            .eq("id", row.id)
            .eq("teacher_id", user.id)
            .select("id")
            .single();
          if (result.error) throw result.error;
          message("teacherSessionsMessage", "Mashg‘ulot moderator tekshiruviga yuborildi.");
          await loadTeacher();
        } catch (error) {
          message("teacherSessionsMessage", error.message || "Yuborish amalga oshmadi.", true);
          submit.disabled = false;
        }
      });
      card.append(submit);
    }

    if (mode === "student") {
      const apply = node("button", "smallbtn hot", "Darsga yozilish");
      apply.type = "button";
      apply.addEventListener("click", async () => {
        apply.disabled = true;
        try {
          const result = await db(client).from("education_session_enrollments")
            .insert({ session_id: row.id });
          if (result.error) throw result.error;
          message("openSessionsMessage", "So‘rovingiz ustozga yuborildi. Javob shaxsiy kabinetda ko‘rinadi.");
          await loadStudent();
        } catch (error) {
          message("openSessionsMessage", error.message || "Darsga yozilish amalga oshmadi.", true);
          apply.disabled = false;
        }
      });
      card.append(apply);
    }
    return card;
  }

  function applyTeacherStudentFilters() {
    const root = $("teacherStudentsList");
    if (!root) return;
    const query = ($("teacherStudentSearch")?.value || "").trim().toLocaleLowerCase("uz");
    const status = $("teacherStudentStatus")?.value || "";
    const rows = teacherStudentRows.filter((row) => {
      const session = teacherSessionsById.get(row.session_id);
      const searchable = [row.student_display_name, session?.title, session?.subject, row.note]
        .filter(Boolean).join(" ").toLocaleLowerCase("uz");
      return (!query || searchable.includes(query)) && (!status || row.status === status);
    });
    const count = $("teacherStudentCount");
    if (count) count.textContent = rows.length + " ta yozilish · " +
      rows.filter((row) => row.status === "pending").length + " ta javob kutilmoqda";
    if (!rows.length) {
      empty(root, teacherStudentRows.length
        ? "Tanlangan qidiruv yoki holat bo‘yicha o‘quvchi topilmadi."
        : "Mashg‘ulotlaringizga hali yozilish so‘rovi kelmagan.");
      return;
    }
    const groups = new Map();
    rows.forEach((row) => {
      if (!groups.has(row.session_id)) groups.set(row.session_id, []);
      groups.get(row.session_id).push(row);
    });
    root.replaceChildren();
    groups.forEach((groupRows, sessionId) => {
      const session = teacherSessionsById.get(sessionId);
      const section = node("section", "teacher-student-group", "");
      const head = node("div", "teacher-student-group-head", "");
      const title = node("div", "", "");
      title.append(
        node("h3", "", session?.title || "Mashg‘ulot"),
        node("p", "", (session?.subject || "Fan ko‘rsatilmagan") + " · " +
          (session?.session_type === "group" ? "Guruh mashg‘uloti" : "Individual dars"))
      );
      head.append(title, node("span", "tag", groupRows.length + " ta o‘quvchi"));
      section.append(head);
      const list = node("div", "teacher-student-group-list", "");
      groupRows.forEach((row) => {
        const card = node("article", "teacher-student-card", "");
        card.append(statusTag(row.status), node("h4", "", row.student_display_name || "O‘quvchi"));
        if (row.note) card.append(node("p", "", row.note));
        if (row.status === "pending") {
          const actions = node("div", "card-actions", "");
          for (const [nextStatus, caption] of [["confirmed", "Qabul qilish"], ["rejected", "Rad etish"]]) {
            const button = node("button", "smallbtn" + (nextStatus === "confirmed" ? " hot" : ""), caption);
            button.type = "button";
            button.addEventListener("click", async () => {
              button.disabled = true;
              try {
                const update = await db(client).from("education_session_enrollments")
                  .update({ status: nextStatus }).eq("id", row.id).select("id").single();
                if (update.error) throw update.error;
                message("teacherStudentsMessage", nextStatus === "confirmed" ? "O‘quvchi qabul qilindi." : "So‘rov rad etildi.");
                await loadTeacher();
              } catch (error) {
                message("teacherStudentsMessage", error.message || "So‘rov holatini yangilab bo‘lmadi.", true);
                button.disabled = false;
              }
            });
            actions.append(button);
          }
          card.append(actions);
        }
        list.append(card);
      });
      section.append(list);
      root.append(section);
    });
  }

  async function loadTeacherLessons() {
    const select = $("sessionLesson");
    if (!select) return;
    try {
      const result = await db(client).from("education_teacher_lessons")
        .select("id,title,subject_slug,summary,lesson_format,duration_minutes,capacity,status,published_at")
        .eq("teacher_user_id", user.id)
        .eq("status", "published")
        .in("lesson_format", ["individual", "group"])
        .order("updated_at", { ascending: false })
        .limit(50);
      if (result.error) throw result.error;
      teacherLessons = (result.data || []).filter((lesson) => Boolean(lesson.published_at));
      const placeholder = node("option", "", teacherLessons.length
        ? "Mustaqil mashg‘ulot — kurs bilan bog‘lanmagan"
        : "E’lon qilingan dars topilmadi — mustaqil mashg‘ulot");
      placeholder.value = "";
      select.replaceChildren(placeholder, ...teacherLessons.map((lesson) => {
        const option = node("option", "", lesson.title + " · " + lesson.subject_slug.replace(/-/g, " "));
        option.value = lesson.id;
        return option;
      }));
    } catch (error) {
      teacherLessons = [];
      const placeholder = node("option", "", "Kurslar yuklanmadi — mustaqil mashg‘ulot");
      placeholder.value = "";
      select.replaceChildren(placeholder);
      message("teacherSessionsMessage", "Mavjud kurslarni yuklab bo‘lmadi. Mustaqil mashg‘ulot rejalashtirishingiz mumkin.", true);
    }
  }

  function applyTeacherLessonSelection() {
    const select = $("sessionLesson");
    const lesson = teacherLessons.find((row) => row.id === select?.value);
    const type = $("sessionType");
    const duration = $("sessionDuration");
    const capacity = $("sessionCapacity");
    if (!type || !duration || !capacity) return;

    if (!lesson) {
      type.disabled = false;
      duration.disabled = false;
      if (type.value === "individual") capacity.value = "1";
      else if (Number(capacity.value) < 2) capacity.value = "8";
      capacity.disabled = type.value === "individual";
      return;
    }

    $("sessionTitle").value = lesson.title;
    $("sessionSubject").value = lesson.subject_slug.replace(/-/g, " ");
    $("sessionDescription").value = lesson.summary || "";
    type.value = lesson.lesson_format;
    duration.value = String(lesson.duration_minutes);
    const seats = lesson.lesson_format === "individual" ? 1 : Number(lesson.capacity);
    if (![...capacity.options].some((option) => option.value === String(seats))) {
      const option = node("option", "", seats + " nafar");
      option.value = String(seats);
      capacity.append(option);
    }
    capacity.value = String(seats);
    type.disabled = true;
    duration.disabled = true;
    capacity.disabled = true;
  }

  async function loadTeacher() {
    const list = $("teacherSessionsList");
    const students = $("teacherStudentsList");
    if (!list || !students) return;

    const result = await db(client).from("education_sessions")
      .select("id,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status,lesson_id")
      .eq("teacher_id", user.id)
      .order("starts_at", { ascending: true })
      .limit(50);
    if (result.error) throw result.error;
    ownSessions = result.data || [];

    if (!ownSessions.length) empty(list, "Hali mashg‘ulot yaratmagansiz. Birinchi individual yoki guruh darsingizni shu yerdan rejalashtiring.");
    else list.replaceChildren(...ownSessions.map((row) => renderSessionCard(row, "teacher")));

    const ids = ownSessions.map((row) => row.id);
    if (!ids.length) {
      teacherStudentRows = [];
      teacherSessionsById = new Map();
      applyTeacherStudentFilters();
      return;
    }
    const enrollmentResult = await db(client).from("education_session_enrollments")
      .select("id,session_id,student_display_name,note,status,created_at")
      .in("session_id", ids)
      .order("created_at", { ascending: false })
      .limit(100);
    if (enrollmentResult.error) throw enrollmentResult.error;
    teacherStudentRows = enrollmentResult.data || [];
    teacherSessionsById = new Map(ownSessions.map((row) => [row.id, row]));
    applyTeacherStudentFilters();
  }

  function dateKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }

  function startOfWeek(date) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
    return result;
  }

  function renderScheduleCalendar() {
    const root = $("studentScheduleList");
    if (!root) return;
    const weekdayNames = ["Du", "Se", "Cho", "Pa", "Ju", "Sha", "Ya"];
    const formatPeriod = (date, options) => new Intl.DateTimeFormat("uz-UZ", options).format(date);
    let dates = [];
    if (scheduleView === "day") {
      dates = [new Date(scheduleAnchor.getFullYear(), scheduleAnchor.getMonth(), scheduleAnchor.getDate())];
      $("schedulePeriodLabel").textContent = formatPeriod(scheduleAnchor, { dateStyle: "full" });
    } else if (scheduleView === "week") {
      const first = startOfWeek(scheduleAnchor);
      dates = Array.from({ length: 7 }, (_, index) => {
        const date = new Date(first);
        date.setDate(first.getDate() + index);
        return date;
      });
      const last = dates[6];
      $("schedulePeriodLabel").textContent = formatPeriod(first, { day: "numeric", month: "short" }) + " – " + formatPeriod(last, { day: "numeric", month: "long", year: "numeric" });
    } else {
      const firstOfMonth = new Date(scheduleAnchor.getFullYear(), scheduleAnchor.getMonth(), 1);
      const gridStart = startOfWeek(firstOfMonth);
      dates = Array.from({ length: 42 }, (_, index) => {
        const date = new Date(gridStart);
        date.setDate(gridStart.getDate() + index);
        return date;
      });
      $("schedulePeriodLabel").textContent = formatPeriod(scheduleAnchor, { month: "long", year: "numeric" });
    }
    const isMonth = scheduleView === "month";
    root.className = "schedule-calendar" + (scheduleView === "day" ? " is-day" : scheduleView === "week" ? " is-week" : "");
    root.replaceChildren();
    if (!studentConfirmedSessions.length) {
      empty(root, "Hozircha tasdiqlangan darslaringiz yo‘q. Ochiq mashg‘ulotlardan dars tanlang.");
      const summary = $("scheduleSummary");
      if (summary) summary.textContent = "Tasdiqlangan mashg‘ulotlar: 0 ta";
      return;
    }
    if (isMonth) {
      weekdayNames.forEach((name) => root.append(node("div", "schedule-weekday", name)));
    }
    const todayKey = dateKey(new Date());
    dates.forEach((date) => {
      const key = dateKey(date);
      const dayEvents = studentConfirmedSessions.filter((row) => dateKey(new Date(row.starts_at)) === key)
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
      const cell = node("div", "schedule-day" + (isMonth && date.getMonth() !== scheduleAnchor.getMonth() ? " is-outside" : "") + (key === todayKey ? " is-today" : ""), "");
      cell.append(node("div", "schedule-day-number", formatPeriod(date, { day: "numeric", weekday: isMonth ? undefined : "short" })));
      if (!dayEvents.length) {
        cell.append(node("div", "schedule-empty-day", "Dars yo‘q"));
      } else {
        const visibleEvents = isMonth ? dayEvents.slice(0, 2) : dayEvents;
        visibleEvents.forEach((row) => {
          const event = node("button", "schedule-event", "");
          event.type = "button";
          event.title = row.title + " · " + formatDate(row.starts_at, row.timezone);
          event.append(
            node("b", "", row.title),
            node("span", "", formatPeriod(new Date(row.starts_at), { hour: "2-digit", minute: "2-digit" }) + " · " + (row.session_type === "group" ? "Guruh" : "Individual"))
          );
          event.addEventListener("click", () => {
            if (window.IDEA_EDU_CLASSROOM) window.IDEA_EDU_CLASSROOM.open(row.id, "student");
            else message("scheduleSummary", "Jonli sinfxona moduli yuklanmadi.", true);
          });
          cell.append(event);
        });
        if (isMonth && dayEvents.length > 2) cell.append(node("div", "schedule-empty-day", "+" + (dayEvents.length - 2) + " ta yana"));
      }
      root.append(cell);
    });
    const summary = $("scheduleSummary");
    if (summary) summary.textContent = "Tasdiqlangan mashg‘ulotlar: " + studentConfirmedSessions.length + " ta · Dars kartasini tanlab jonli sinfxonani oching.";
    document.querySelectorAll("[data-schedule-view]").forEach((button) => {
      const active = button.dataset.scheduleView === scheduleView;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function moveSchedulePeriod(direction) {
    if (scheduleView === "month") scheduleAnchor = new Date(scheduleAnchor.getFullYear(), scheduleAnchor.getMonth() + direction, 1);
    else if (scheduleView === "week") scheduleAnchor = new Date(scheduleAnchor.getFullYear(), scheduleAnchor.getMonth(), scheduleAnchor.getDate() + direction * 7);
    else scheduleAnchor = new Date(scheduleAnchor.getFullYear(), scheduleAnchor.getMonth(), scheduleAnchor.getDate() + direction);
    renderScheduleCalendar();
  }

  async function loadStudent() {
    const openList = $("openSessionsList");
    const enrollments = $("studentEnrollmentsList");
    const schedule = $("studentScheduleList");
    if (!openList || !enrollments || !schedule) return;

    const now = new Date().toISOString();
    const publicResult = await db(client).from("education_sessions")
      .select("id,teacher_id,teacher_display_name,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status,lesson_id")
      .eq("status", "published")
      .gt("starts_at", now)
      .order("starts_at", { ascending: true })
      .limit(30);
    if (publicResult.error) throw publicResult.error;

    const mineResult = await db(client).from("education_session_enrollments")
      .select("id,session_id,status,created_at")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50);
    if (mineResult.error) throw mineResult.error;
    const mine = mineResult.data || [];
    const mineBySession = new Map(mine.map((row) => [row.session_id, row.status]));
    const available = (publicResult.data || []).filter((row) => !mineBySession.has(row.id) && row.teacher_id !== user.id);

    availableSessions = available;
    applyOpenSessionFilters();

    const sessionIds = [...new Set(mine.map((row) => row.session_id))];
    let sessionRows = [];
    if (sessionIds.length) {
      const sessionsResult = await db(client).from("education_sessions")
        .select("id,title,subject,session_type,starts_at,duration_minutes,timezone,status,lesson_id")
        .in("id", sessionIds);
      if (sessionsResult.error) throw sessionsResult.error;
      sessionRows = sessionsResult.data || [];
    }
    const byId = new Map(sessionRows.map((row) => [row.id, row]));

    studentEnrollmentRows = mine;
    studentSessionsById = byId;
    applyStudentLessonFilters();

    const confirmed = mine.filter((row) => row.status === "confirmed")
      .map((row) => byId.get(row.session_id)).filter(Boolean)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    const upcoming = confirmed.filter((row) => new Date(row.starts_at) > new Date());
    document.dispatchEvent(new CustomEvent("idea:education-student-summary", {
      detail: {
        confirmedCount: confirmed.length,
        pendingCount: mine.filter((row) => row.status === "pending").length,
        availableCount: available.length,
        nextLesson: upcoming[0] || null,
      },
    }));
    studentConfirmedSessions = confirmed;
    renderScheduleCalendar();
  }

  async function init(role) {
    try {
      const profile = await getContext(role);
      await loadModeratorQueue();
      if (!profile) return;
      if (role === "teacher") {
        await loadTeacherLessons();
        const lessonSelect = $("sessionLesson");
        if (lessonSelect && !lessonSelect.dataset.bound) {
          lessonSelect.dataset.bound = "true";
          lessonSelect.addEventListener("change", applyTeacherLessonSelection);
        }
        const form = $("educationSessionForm");
        const verification = $("sessionTeacherVerification");
        if (verification) {
          const pilotAccess = user.app_metadata?.education_teacher_pilot === true;
          verification.textContent = profile.teacher_verification_status === "verified"
            ? "O‘qituvchi profilingiz tasdiqlangan. Darsni moderator tekshiruviga yuborishingiz mumkin."
            : pilotAccess
              ? "Pilot rejimi faol. Shaxsni tasdiqlashni kutmasdan dars qoralamasini moderator tekshiruviga yuborishingiz mumkin. Bu shaxs tasdig‘i yoki ommaviy ustoz profili maqomi emas."
              : "Profilingiz hali shaxsiy tasdiqdan o‘tmagan. Qoralama saqlashingiz mumkin; moderator tekshiruviga yuborish uchun tasdiqlangan profil yoki alohida pilot ruxsati kerak.";
        }
        if (form && !form.dataset.bound) {
          form.dataset.bound = "true";
          form.addEventListener("submit", async (event) => {
            event.preventDefault();
            const button = $("createEducationSession");
            button.disabled = true;
            message("teacherSessionsMessage", "Mashg‘ulot saqlanmoqda…");
            try {
              const type = $("sessionType").value;
              const startValue = $("sessionStartsAt").value;
              const startsAt = new Date(startValue + ":00+05:00");
              if (!startValue || Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
                throw new Error("Kelajakdagi dars sanasi va vaqtini tanlang.");
              }
              const maxStudents = type === "individual" ? 1 : Number($("sessionCapacity").value);
              const payload = {
                title: $("sessionTitle").value.trim(),
                subject: $("sessionSubject").value.trim(),
                description: $("sessionDescription").value.trim(),
                session_type: type,
                starts_at: startsAt.toISOString(),
                duration_minutes: Number($("sessionDuration").value),
                timezone: "Asia/Tashkent",
                max_students: maxStudents,
                lesson_id: $("sessionLesson")?.value || null,
              };
              if (payload.title.length < 3 || payload.subject.length < 2) {
                throw new Error("Dars nomi va fan nomini to‘g‘ri kiriting.");
              }
              const save = await db(client).from("education_sessions").insert(payload).select("id").single();
              if (save.error) throw save.error;
              form.reset();
              applyTeacherLessonSelection();
              message("teacherSessionsMessage", "Mashg‘ulot qoralama sifatida saqlandi. Tekshirib, moderatorga yuborishingiz mumkin.");
              await loadTeacher();
            } catch (error) {
              message("teacherSessionsMessage", error.message || "Mashg‘ulot saqlanmadi.", true);
            } finally {
              button.disabled = false;
            }
          });
        }
        const type = $("sessionType");
        if (type && !type.dataset.bound) {
          type.dataset.bound = "true";
          type.addEventListener("change", () => {
            const individual = type.value === "individual";
            $("sessionCapacity").disabled = individual;
            if (individual) $("sessionCapacity").value = "1";
            else if (Number($("sessionCapacity").value) < 2) $("sessionCapacity").value = "8";
          });
        }
        await loadTeacher();
      } else {
        await loadStudent();
      }
    } catch (error) {
      const target = role === "teacher" ? "teacherSessionsMessage" : "openSessionsMessage";
      message(target, error.message || "Mashg‘ulotlar yuklanmadi.", true);
    }
  }

  ["teacherStudentSearch", "teacherStudentStatus"].forEach((id) => {
    const control = $(id);
    if (control && !control.dataset.bound) {
      control.dataset.bound = "true";
      control.addEventListener(id === "teacherStudentSearch" ? "input" : "change", applyTeacherStudentFilters);
    }
  });

  $("schedulePrev")?.addEventListener("click", () => moveSchedulePeriod(-1));
  $("scheduleNext")?.addEventListener("click", () => moveSchedulePeriod(1));
  $("scheduleToday")?.addEventListener("click", () => {
    scheduleAnchor = new Date();
    renderScheduleCalendar();
  });
  document.querySelectorAll("[data-schedule-view]").forEach((button) => {
    button.addEventListener("click", () => {
      scheduleView = button.dataset.scheduleView;
      renderScheduleCalendar();
    });
  });

  ["studentLessonSearch", "studentLessonStatus"].forEach((id) => {
    const control = $(id);
    if (control && !control.dataset.bound) {
      control.dataset.bound = "true";
      control.addEventListener(id === "studentLessonSearch" ? "input" : "change", applyStudentLessonFilters);
    }
  });

  ["openSessionSearch", "openSessionType", "openSessionSort"].forEach((id) => {
    const control = $(id);
    if (control && !control.dataset.bound) {
      control.dataset.bound = "true";
      control.addEventListener(id === "openSessionSearch" ? "input" : "change", applyOpenSessionFilters);
    }
  });

  document.addEventListener("idea:education-workspace-ready", (event) => {
    const role = event.detail && event.detail.role;
    if (role === "teacher" || role === "student") init(role);
  });
  if (document.body.classList.contains("education-ready")) {
    init(document.body.dataset.educationRole || "student");
  }
})();
