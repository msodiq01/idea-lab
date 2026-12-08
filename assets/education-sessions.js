/* IDEA LAB — individual/group lesson scheduling and enrollment */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const db = (client) => client.schema("idea_app");
  let client = null;
  let user = null;
  let activeRole = null;
  let ownSessions = [];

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
      if (user.app_metadata?.education_moderator === true) return null;
      throw new Error("Ta’lim profilingiz topilmadi.");
    }
    return profileResult.data;
  }

  function renderSessionCard(row, mode) {
    const card = node("article", "card", "");
    const head = node("div", "course-top", "");
    head.append(node("span", "tag", row.session_type === "individual" ? "Individual dars" : "Guruh mashg‘uloti"));
    head.append(statusTag(row.status));
    const title = node("h3", "", row.title);
    const details = node("p", "", row.subject + " · " + formatDate(row.starts_at, row.timezone) +
      " · " + row.duration_minutes + " daqiqa");
    const capacity = node("p", "", row.session_type === "individual"
      ? "1 nafar o‘quvchi uchun"
      : "Guruh sig‘imi: " + row.max_students + " nafar");
    card.append(head, title, details, capacity);
    if (row.description) card.append(node("p", "", row.description));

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

  async function loadTeacher() {
    const list = $("teacherSessionsList");
    const students = $("teacherStudentsList");
    if (!list || !students) return;

    const result = await db(client).from("education_sessions")
      .select("id,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status")
      .eq("teacher_id", user.id)
      .order("starts_at", { ascending: true })
      .limit(50);
    if (result.error) throw result.error;
    ownSessions = result.data || [];

    if (!ownSessions.length) empty(list, "Hali mashg‘ulot yaratmagansiz. Birinchi individual yoki guruh darsingizni shu yerdan rejalashtiring.");
    else list.replaceChildren(...ownSessions.map((row) => renderSessionCard(row, "teacher")));

    const ids = ownSessions.map((row) => row.id);
    if (!ids.length) {
      empty(students, "Mashg‘ulotlaringizga yozilgan o‘quvchilar hozircha yo‘q.");
      return;
    }
    const enrollmentResult = await db(client).from("education_session_enrollments")
      .select("id,session_id,student_display_name,note,status,created_at")
      .in("session_id", ids)
      .order("created_at", { ascending: false })
      .limit(100);
    if (enrollmentResult.error) throw enrollmentResult.error;
    const rows = enrollmentResult.data || [];
    if (!rows.length) {
      empty(students, "Hozircha darslaringizga yozilish so‘rovi kelmagan.");
      return;
    }

    students.replaceChildren();
    rows.forEach((row) => {
      const session = ownSessions.find((item) => item.id === row.session_id);
      const card = node("article", "card", "");
      card.append(
        node("h3", "", row.student_display_name || "O‘quvchi"),
        node("p", "", (session ? session.title : "Mashg‘ulot") + " · " + (labels[row.status] || row.status))
      );
      if (row.note) card.append(node("p", "", row.note));
      if (row.status === "pending") {
        const actions = node("div", "card-actions", "");
        for (const [status, caption] of [["confirmed", "Qabul qilish"], ["rejected", "Rad etish"]]) {
          const button = node("button", "smallbtn" + (status === "confirmed" ? " hot" : ""), caption);
          button.type = "button";
          button.addEventListener("click", async () => {
            button.disabled = true;
            try {
              const update = await db(client).from("education_session_enrollments")
                .update({ status })
                .eq("id", row.id)
                .select("id")
                .single();
              if (update.error) throw update.error;
              message("teacherStudentsMessage", status === "confirmed" ? "O‘quvchi qabul qilindi." : "So‘rov rad etildi.");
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
      students.append(card);
    });
  }

  async function loadStudent() {
    const openList = $("openSessionsList");
    const enrollments = $("studentEnrollmentsList");
    const schedule = $("studentScheduleList");
    if (!openList || !enrollments || !schedule) return;

    const now = new Date().toISOString();
    const publicResult = await db(client).from("education_sessions")
      .select("id,teacher_id,teacher_display_name,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status")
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

    if (!available.length) empty(openList, "Hozircha yozilish mumkin bo‘lgan ochiq mashg‘ulot yo‘q. Yangi darslar e’lon qilinganda shu yerda chiqadi.");
    else openList.replaceChildren(...available.map((row) => renderSessionCard(row, "student")));

    const sessionIds = [...new Set(mine.map((row) => row.session_id))];
    let sessionRows = [];
    if (sessionIds.length) {
      const sessionsResult = await db(client).from("education_sessions")
        .select("id,title,subject,session_type,starts_at,duration_minutes,timezone,status")
        .in("id", sessionIds);
      if (sessionsResult.error) throw sessionsResult.error;
      sessionRows = sessionsResult.data || [];
    }
    const byId = new Map(sessionRows.map((row) => [row.id, row]));

    if (!mine.length) empty(enrollments, "Siz hali biror mashg‘ulotga yozilmagansiz.");
    else {
      enrollments.replaceChildren();
      mine.forEach((row) => {
        const session = byId.get(row.session_id);
        const card = node("article", "card", "");
        card.append(
          node("h3", "", session ? session.title : "Mashg‘ulot"),
          node("p", "", (session ? session.subject + " · " + formatDate(session.starts_at, session.timezone) : "Mashg‘ulot ma’lumoti") +
            " · " + (labels[row.status] || row.status))
        );
        enrollments.append(card);
      });
    }

    const confirmed = mine.filter((row) => row.status === "confirmed")
      .map((row) => byId.get(row.session_id)).filter(Boolean)
      .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
    if (!confirmed.length) empty(schedule, "Tasdiqlangan darslaringiz jadvali hozircha bo‘sh.");
    else schedule.replaceChildren(...confirmed.map((row) => {
      const card = node("article", "card", "");
      card.append(
        node("h3", "", row.title),
        node("p", "", row.subject + " · " + formatDate(row.starts_at, row.timezone) + " · " + row.duration_minutes + " daqiqa")
      );
      return card;
    }));
  }

  async function loadModeratorQueue() {
    if (!user || user.app_metadata?.education_moderator !== true) return;
    const main = document.querySelector("main");
    if (!main) return;

    let panel = document.getElementById("educationModeratorQueue");
    if (!panel) {
      panel = node("section", "wrap edu-workspace-section", "");
      panel.id = "educationModeratorQueue";
      const heading = node("div", "section-head", "");
      const title = node("div", "", "");
      title.append(
        node("div", "eyebrow", "TA’LIM MODERATSIYASI"),
        node("h2", "", "Darslar tekshiruvi"),
        node("p", "", "O‘qituvchilar yuborgan mashg‘ulotlarni tekshiring. Faqat tasdiqlash yoki rad etish mumkin.")
      );
      heading.append(title);
      const status = node("p", "gate-message", "");
      status.id = "educationModeratorMessage";
      const list = node("div", "cards", "");
      list.id = "educationModeratorList";
      panel.append(heading, status, list);
      main.prepend(panel);
    }

    const list = $("educationModeratorList");
    const result = await db(client).from("education_sessions")
      .select("id,teacher_display_name,title,subject,description,session_type,starts_at,duration_minutes,timezone,max_students,status")
      .eq("status", "pending_review")
      .order("created_at", { ascending: true })
      .limit(100);
    if (result.error) throw result.error;
    const rows = result.data || [];
    if (!rows.length) {
      empty(list, "Tekshiruv kutayotgan mashg‘ulotlar yo‘q.");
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
      for (const [status, caption] of [["published", "Tasdiqlash"], ["rejected", "Rad etish"]]) {
        const button = node("button", "smallbtn" + (status === "published" ? " hot" : ""), caption);
        button.type = "button";
        button.addEventListener("click", async () => {
          button.disabled = true;
          try {
            const update = await db(client).from("education_sessions")
              .update({ status })
              .eq("id", row.id)
              .eq("status", "pending_review")
              .select("id")
              .single();
            if (update.error) throw update.error;
            message("educationModeratorMessage", status === "published"
              ? "Mashg‘ulot tasdiqlandi va ommaga chiqarildi."
              : "Mashg‘ulot rad etildi.");
            await loadModeratorQueue();
          } catch (error) {
            message("educationModeratorMessage", error.message || "Moderatsiya amalga oshmadi.", true);
            button.disabled = false;
          }
        });
        actions.append(button);
      }
      card.append(actions);
      list.append(card);
    });
  }

  async function init(role) {
    try {
      const profile = await getContext(role);
      if (user.app_metadata?.education_moderator === true) {
        await loadModeratorQueue();
      }
      if (!profile) return;
      if (role === "teacher") {
        const form = $("educationSessionForm");
        const verification = $("sessionTeacherVerification");
        if (verification) {
          verification.textContent = profile.teacher_verification_status === "verified"
            ? "Profilingiz tasdiqlangan. Qoralamani moderator tekshiruviga yuborishingiz mumkin."
            : "Profilingiz tasdiqlanmagan. Qoralama saqlashingiz mumkin; tekshiruvga yuborish uchun ustoz profilingiz tasdiqlanishi kerak.";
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
              };
              if (payload.title.length < 3 || payload.subject.length < 2) {
                throw new Error("Dars nomi va fan nomini to‘g‘ri kiriting.");
              }
              const save = await db(client).from("education_sessions").insert(payload).select("id").single();
              if (save.error) throw save.error;
              form.reset();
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

  document.addEventListener("idea:education-workspace-ready", (event) => {
    const role = event.detail && event.detail.role;
    if (role === "teacher" || role === "student") init(role);
  });
  if (document.body.classList.contains("education-ready")) {
    init(document.body.dataset.educationRole || "student");
  }
})();
