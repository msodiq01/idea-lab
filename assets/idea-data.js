/* IDEA LAB — Supabase data gateway
 * Uses safe public invoker views and SECURITY INVOKER RPC wrappers.
 * Private idea_app tables remain outside the exposed Data API schema.
 */
((global) => {
  "use strict";

  if (global.IDEALAB_DATA) return;

  const VIEWS = Object.freeze({
    projects: "idea_lab_public_project_directory",
    updates: "idea_lab_public_project_updates",
    specialists: "idea_lab_public_specialist_directory",
    resources: "idea_lab_public_resource_catalogue",
    partnerships: "idea_lab_public_partnership_directory",
    teams: "idea_lab_public_organization_directory"
  });
  const DEFAULT_LIMIT = 20;
  const MAX_LIMIT = 50;

  function fail(code, message) {
    return { ok: false, data: null, error: { code, message } };
  }

  function getClient() {
    const auth = global.IDEALAB_AUTH;
    if (!auth || typeof auth.getClient !== "function") return null;
    return auth.getClient();
  }

  function limitValue(value) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return DEFAULT_LIMIT;
    return Math.max(1, Math.min(MAX_LIMIT, Math.floor(parsed)));
  }

  async function runCommand(name, args) {
    const client = getClient();
    if (!client) return fail("BACKEND_NOT_CONFIGURED", "Backend hali ulanmagan yoki Auth sessiyasi tayyor emas.");
    if (typeof client.schema !== "function") return fail("DATA_API_UNAVAILABLE", "Supabase Data API mijozi mavjud emas.");
    try {
      const response = await client.rpc("idea_lab_" + name, args);
      if (response && response.error) {
        return fail("COMMAND_FAILED", "Amal bajarilmadi. Ruxsatlar va backend migratsiyalarini tekshirish kerak.");
      }
      return { ok: true, data: response ? response.data : null, error: null };
    } catch (_) {
      return fail("COMMAND_FAILED", "Backend amali bajarilmadi.");
    }
  }

  function friendlyCommandError(error) {
    const message = String(error?.message || error?.details || "");
    if (/Teacher profile required/i.test(message)) return "Avval o‘qituvchi profilingizni saqlang.";
    if (/Lesson subject must be selected in teacher profile/i.test(message)) return "Bu fanni o‘qituvchi profilingizdagi fanlar ro‘yxatiga qo‘shing.";
    if (/Invalid lesson content/i.test(message)) return "Dars nomi, mazmuni yoki tavsifini tekshiring.";
    if (/Invalid lesson duration or capacity/i.test(message)) return "Dars davomiyligi yoki qatnashchilar sonini tekshiring.";
    if (/Invalid moderator lesson transition/i.test(message)) return "Dars holatini o‘zgartirishda ruxsat xatosi yuz berdi. Sahifani yangilang va qayta urinib ko‘ring.";
    if (/permission denied|row-level security/i.test(message)) return "Bu amal uchun server ruxsati yetarli emas. Qayta urinib ko‘ring; muammo davom etsa, texnik yordamga xabar bering.";
    return "Amal bajarilmadi. Ma’lumotlarni tekshirib, qayta urinib ko‘ring.";
  }

  async function runPublicCommand(name, args) {
    const client = getClient();
    if (!client || typeof client.rpc !== "function") return fail("BACKEND_NOT_CONFIGURED", "Backend hali ulanmagan yoki Auth sessiyasi tayyor emas.");
    try {
      const response = await client.rpc(name, args);
      if (response && response.error) return fail("COMMAND_FAILED", friendlyCommandError(response.error));
      return { ok: true, data: response ? response.data : null, error: null };
    } catch (error) {
      return fail("COMMAND_FAILED", friendlyCommandError(error));
    }
  }

  async function queryPublicView(view, configure) {
    const client = getClient();
    if (!client || typeof client.from !== "function") return fail("BACKEND_NOT_CONFIGURED", "Backend hali ulanmagan yoki Auth sessiyasi tayyor emas.");
    try {
      let query = client.from(view).select("*");
      if (typeof configure === "function") query = configure(query);
      const response = await query;
      if (response && response.error) return fail("DATA_REQUEST_FAILED", "Ma'lumotlarni yuklab bo'lmadi. Backend ruxsatlarini tekshiring.");
      return { ok: true, data: Array.isArray(response && response.data) ? response.data : [], error: null };
    } catch (_) {
      return fail("DATA_REQUEST_FAILED", "Ma'lumotlar xizmati bilan bog'lanib bo'lmadi.");
    }
  }

  function requiredText(value, min, max) {
    return typeof value === "string" && value.trim().length >= min && value.length <= max;
  }

  function isUuid(value) {
    return typeof value === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

  async function queryView(view, configure) {
    const client = getClient();
    if (!client) return fail("BACKEND_NOT_CONFIGURED", "Backend hali ulanmagan yoki Auth sessiyasi tayyor emas.");
    if (typeof client.schema !== "function") return fail("DATA_API_UNAVAILABLE", "Supabase Data API mijozi mavjud emas.");
    try {
      let query = client.from(view).select("*");
      if (typeof configure === "function") query = configure(query);
      const response = await query;
      if (response && response.error) {
        return fail("DATA_REQUEST_FAILED", "Ma'lumotlarni yuklab bo'lmadi. Backend ruxsatlari va Data API sozlamalarini tekshirish kerak.");
      }
      return { ok: true, data: Array.isArray(response && response.data) ? response.data : [], error: null };
    } catch (_) {
      return fail("DATA_REQUEST_FAILED", "Ma'lumotlar xizmati bilan bog'lanib bo'lmadi.");
    }
  }

  const api = Object.freeze({
    getStatus() {
      const auth = global.IDEALAB_AUTH;
      const state = auth && typeof auth.getStatus === "function" ? auth.getStatus() : null;
      return Object.freeze({
        configured: Boolean(state && state.configured),
        authenticated: Boolean(state && state.authenticated),
        schema: "public",
        accessMode: "safe-public-views-and-invoker-rpcs",
        schemaExposureRequired: false
      });
    },
    listEducationSubjectCatalog() {
      return runPublicCommand("idea_lab_list_education_subject_catalog", {}).then(result => {
        if (!result.ok) return result;
        if (!Array.isArray(result.data) || result.data.some(row =>
          !row || typeof row.category_slug !== "string" ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.category_slug) ||
          !requiredText(row.category_name_uz, 2, 100) ||
          !requiredText(row.category_name_ru, 2, 100) ||
          !requiredText(row.category_name_en, 2, 100) ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(row.subject_slug || "")) ||
          !requiredText(row.subject_name_uz, 2, 100) ||
          !requiredText(row.subject_name_ru, 2, 100) ||
          !requiredText(row.subject_name_en, 2, 100)
        )) {
          return fail("INVALID_EDUCATION_CATALOG", "Ta’lim fanlari katalogi formati noto‘g‘ri.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    getEducationRoles() {
      return runPublicCommand("idea_lab_get_my_education_roles", {}).then(result => {
        if (!result.ok) return result;
        if (!Array.isArray(result.data) ||
            result.data.some(role => !["student", "teacher"].includes(role)) ||
            new Set(result.data).size !== result.data.length) {
          return fail("INVALID_EDUCATION_ROLES", "Ta’lim kabineti rollari serverdan kutilgan formatda kelmadi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    getEducationStudentProfile() {
      return runPublicCommand("idea_lab_get_my_education_student_profile", {}).then(result => {
        if (!result.ok) return result;
        const profile = result.data;
        if (profile === null) return { ok: true, data: null, error: null };
        if (!profile || !requiredText(profile.display_name, 2, 120) ||
            !Array.isArray(profile.subjects) || profile.subjects.length < 1 ||
            profile.subjects.length > 20 ||
            profile.subjects.some(slug => typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) ||
            !["beginner", "intermediate", "advanced"].includes(profile.learning_level) ||
            !requiredText(profile.learning_goal, 2, 500) ||
            typeof profile.bio !== "string" || profile.bio.length > 1200 ||
            typeof profile.languages !== "string" || profile.languages.length > 240 ||
            typeof profile.availability !== "string" || profile.availability.length > 500) {
          return fail("INVALID_EDUCATION_STUDENT_PROFILE", "O‘quvchi profili serverdan kutilgan formatda kelmadi.");
        }
        return { ok: true, data: profile, error: null };
      });
    },
    saveEducationStudentProfile(input = {}) {
      const subjects = input.subjects;
      if (!requiredText(input.displayName, 2, 120) ||
          !Array.isArray(subjects) || subjects.length < 1 || subjects.length > 20 ||
          subjects.some(slug => typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) ||
          new Set(subjects).size !== subjects.length ||
          !["beginner", "intermediate", "advanced"].includes(input.learningLevel) ||
          !requiredText(input.learningGoal, 2, 500) ||
          typeof (input.bio || "") !== "string" || (input.bio || "").length > 1200 ||
          typeof (input.languages || "") !== "string" || (input.languages || "").length > 240 ||
          typeof (input.availability || "") !== "string" || (input.availability || "").length > 500) {
        return Promise.resolve(fail("INVALID_EDUCATION_STUDENT_PROFILE", "O‘quvchi profilidagi majburiy maydonlar yoki fan tanlovi noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_save_my_education_student_profile", {
        p_display_name: input.displayName.trim(),
        p_subjects: subjects,
        p_learning_level: input.learningLevel,
        p_learning_goal: input.learningGoal.trim(),
        p_bio: (input.bio || "").trim(),
        p_languages: (input.languages || "").trim(),
        p_availability: (input.availability || "").trim()
      }).then(result => {
        if (!result.ok) return result;
        const profile = result.data;
        if (!profile || !requiredText(profile.display_name, 2, 120) ||
            !Array.isArray(profile.subjects) || profile.subjects.length < 1 ||
            profile.subjects.length > 20 ||
            !["beginner", "intermediate", "advanced"].includes(profile.learning_level) ||
            !requiredText(profile.learning_goal, 2, 500)) {
          return fail("INVALID_EDUCATION_STUDENT_PROFILE", "Saqlangan o‘quvchi profili tekshiruvdan o‘tmadi.");
        }
        return { ok: true, data: profile, error: null };
      });
    },
    getEducationTeacherVerificationStatus() {
      return runPublicCommand("idea_lab_get_my_education_teacher_verification_status", {}).then(result => {
        if (!result.ok) return result;
        if (!["unverified", "pending", "verified", "rejected"].includes(result.data)) {
          return fail("INVALID_TEACHER_VERIFICATION_STATUS", "Shaxsni tasdiqlash holati serverdan noto‘g‘ri formatda keldi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    getEducationTeacherAccountVerificationStatus() {
      return runPublicCommand("idea_lab_get_my_education_teacher_account_verification_status", {}).then(result => {
        if (!result.ok) return result;
        if (!["pending", "verified"].includes(result.data)) {
          return fail("INVALID_TEACHER_ACCOUNT_VERIFICATION_STATUS", "Akkaunt tasdig‘i holati serverdan noto‘g‘ri formatda keldi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    getEducationTeacherProfile() {
      return runPublicCommand("idea_lab_get_my_education_teacher_profile", {}).then(result => {
        if (!result.ok) return result;
        const profile = result.data;
        if (profile === null) return { ok: true, data: null, error: null };
        if (!profile || !requiredText(profile.display_name, 2, 100) ||
            !Array.isArray(profile.subjects) || profile.subjects.length < 1 ||
            profile.subjects.length > 20 ||
            profile.subjects.some(slug => typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) ||
            !Number.isInteger(profile.experience_years) || profile.experience_years < 0 || profile.experience_years > 60 ||
            !requiredText(profile.teaching_method, 2, 300) ||
            !requiredText(profile.qualifications, 2, 1500) ||
            typeof profile.bio !== "string" || profile.bio.length > 600 ||
            typeof profile.languages !== "string" || profile.languages.length > 240) {
          return fail("INVALID_EDUCATION_TEACHER_PROFILE", "O‘qituvchi profili serverdan kutilgan formatda kelmadi.");
        }
        return { ok: true, data: profile, error: null };
      });
    },
    saveEducationTeacherProfile(input = {}) {
      const subjects = input.subjects;
      if (!requiredText(input.displayName, 2, 100) ||
          !Array.isArray(subjects) || subjects.length < 1 || subjects.length > 20 ||
          subjects.some(slug => typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) ||
          new Set(subjects).size !== subjects.length ||
          !Number.isInteger(input.experienceYears) || input.experienceYears < 0 || input.experienceYears > 60 ||
          !requiredText(input.teachingMethod, 2, 300) ||
          !requiredText(input.qualifications, 2, 1500) ||
          typeof (input.bio || "") !== "string" || (input.bio || "").length > 600 ||
          typeof (input.languages || "") !== "string" || (input.languages || "").length > 240) {
        return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_PROFILE", "O‘qituvchi profilidagi maydonlar yoki fan tanlovi noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_save_my_education_teacher_profile", {
        p_display_name: input.displayName.trim(),
        p_subjects: subjects,
        p_experience_years: input.experienceYears,
        p_teaching_method: input.teachingMethod.trim(),
        p_qualifications: input.qualifications.trim(),
        p_bio: (input.bio || "").trim(),
        p_languages: (input.languages || "").trim()
      }).then(result => {
        if (!result.ok) return result;
        const profile = result.data;
        if (!profile || !requiredText(profile.display_name, 2, 100) ||
            !Array.isArray(profile.subjects) || profile.subjects.length < 1 ||
            profile.subjects.length > 20 ||
            !Number.isInteger(profile.experience_years) ||
            !requiredText(profile.teaching_method, 2, 300) ||
            !requiredText(profile.qualifications, 2, 1500)) {
          return fail("INVALID_EDUCATION_TEACHER_PROFILE", "Saqlangan o‘qituvchi profili tekshiruvdan o‘tmadi.");
        }
        return { ok: true, data: profile, error: null };
      });
    },
    getEducationTeacherSettings() {
      return runPublicCommand("idea_lab_get_my_education_teacher_settings", {}).then(result => {
        if (!result.ok) return result;
        if (result.data === null) return { ok: true, data: null, error: null };
        const value = result.data;
        const dayKeys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
        const allowedDurations = { individual: [30, 45, 60, 90], group: [45, 60, 90, 120], open: [30, 45, 60, 90, 120] };
        const validTime = time => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
        const formatsValid = value?.formats && typeof value.formats === "object" && !Array.isArray(value.formats) &&
          Object.keys(value.formats).length >= 1 && Object.keys(value.formats).length <= 3 &&
          Object.entries(value.formats).every(([key, cfg]) => allowedDurations[key] && cfg &&
            allowedDurations[key].includes(cfg.duration) && ["online", "offline", "hybrid"].includes(cfg.delivery) &&
            (key === "individual" ? cfg.capacity === null : Number.isInteger(cfg.capacity) &&
              cfg.capacity >= (key === "group" ? 2 : 5) && cfg.capacity <= (key === "group" ? 30 : 100)));
        const availabilityValid = value?.weekly_availability && typeof value.weekly_availability === "object" &&
          !Array.isArray(value.weekly_availability) && Object.keys(value.weekly_availability).length === 7 &&
          dayKeys.every(day => Array.isArray(value.weekly_availability[day]) &&
            value.weekly_availability[day].length <= 6 &&
            value.weekly_availability[day].every(slot => slot && validTime(slot.start) && validTime(slot.end) && slot.end > slot.start) &&
            value.weekly_availability[day].every((slot, index, slots) =>
              slots.slice(0, index).every(other => !(slot.start < other.end && slot.end > other.start))));
        if (!value || !formatsValid || !availabilityValid || value.timezone !== "Asia/Tashkent") {
          return fail("INVALID_EDUCATION_TEACHER_SETTINGS", "O‘qituvchi dars sozlamalari serverdan noto‘g‘ri formatda keldi.");
        }
        return { ok: true, data: value, error: null };
      });
    },
    saveEducationTeacherSettings(input = {}) {
      const formats = input.formats;
      const availability = input.weeklyAvailability;
      const allowedDurations = { individual: [30, 45, 60, 90], group: [45, 60, 90, 120], open: [30, 45, 60, 90, 120] };
      const allowedDays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
      const validTime = time => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
      if (!formats || typeof formats !== "object" || Array.isArray(formats) ||
          Object.keys(formats).length < 1 || Object.keys(formats).length > 3 ||
          Object.entries(formats).some(([key, cfg]) => !allowedDurations[key] || !cfg ||
            !allowedDurations[key].includes(cfg.duration) || !["online", "offline", "hybrid"].includes(cfg.delivery) ||
            (key === "individual" ? cfg.capacity !== null : !Number.isInteger(cfg.capacity) ||
              cfg.capacity < (key === "group" ? 2 : 5) || cfg.capacity > (key === "group" ? 30 : 100))) ||
          !availability || typeof availability !== "object" || Array.isArray(availability) ||
          Object.keys(availability).length !== 7 || allowedDays.some(day =>
            !Array.isArray(availability[day]) || availability[day].length > 6 ||
            availability[day].some(slot => !slot || !validTime(slot.start) || !validTime(slot.end) || slot.end <= slot.start) ||
            availability[day].some((slot, index, slots) => slots.slice(0, index).some(other =>
              slot.start < other.end && slot.end > other.start)))) {
        return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_SETTINGS", "Dars formatlari yoki haftalik vaqt oralig‘i noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_save_my_education_teacher_settings", {
        p_formats: formats, p_weekly_availability: availability, p_timezone: "Asia/Tashkent"
      }).then(result => {
        if (!result.ok) return result;
        if (!result.data || result.data.timezone !== "Asia/Tashkent" ||
            !result.data.formats || !result.data.weekly_availability) {
          return fail("INVALID_EDUCATION_TEACHER_SETTINGS", "Saqlangan dars sozlamalari tekshiruvdan o‘tmadi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    getEducationTeacherLessons() {
      return runPublicCommand("idea_lab_get_my_education_teacher_lessons", {}).then(result => {
        if (!result.ok) return result;
        if (!Array.isArray(result.data) || result.data.some(row =>
          !row || !isUuid(row.id) || !requiredText(row.title, 5, 120) ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(row.subject_slug || "")) ||
          !requiredText(row.summary, 10, 240) || !requiredText(row.description, 30, 4000) ||
          !["all","beginner","intermediate","advanced"].includes(row.level) ||
          !["individual","group","open"].includes(row.format) ||
          !["online","offline","hybrid"].includes(row.delivery) ||
          !Number.isInteger(row.duration_minutes) ||
          !(row.capacity === null || Number.isInteger(row.capacity)) ||
          !["draft","submitted","needs_changes","published","archived"].includes(row.status))) {
          return fail("INVALID_EDUCATION_TEACHER_LESSONS", "Darslar ro‘yxati serverdan noto‘g‘ri formatda keldi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    saveEducationTeacherLesson(input = {}) {
      const allowed = { individual: [30,45,60,90], group: [45,60,90,120], open: [30,45,60,90,120] };
      const capValid = input.format === "individual" ? input.capacity === null :
        input.format === "group" ? Number.isInteger(input.capacity) && input.capacity >= 2 && input.capacity <= 30 :
        input.format === "open" ? Number.isInteger(input.capacity) && input.capacity >= 5 && input.capacity <= 100 : false;
      if ((input.lessonId !== null && input.lessonId !== undefined && !isUuid(input.lessonId)) ||
          !requiredText(input.title, 5, 120) ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(input.subjectSlug || "")) ||
          !requiredText(input.summary, 10, 240) || !requiredText(input.description, 30, 4000) ||
          !["all","beginner","intermediate","advanced"].includes(input.level) ||
          !allowed[input.format]?.includes(input.durationMinutes) ||
          !["online","offline","hybrid"].includes(input.delivery) || !capValid) {
        return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_LESSON", "Dars maydonlari yoki davomiylik/sig‘im qiymatlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_save_my_education_teacher_lesson", {
        p_lesson_id: input.lessonId || null, p_title: input.title.trim(),
        p_subject_slug: input.subjectSlug, p_summary: input.summary.trim(),
        p_description: input.description.trim(), p_level: input.level,
        p_format: input.format, p_delivery: input.delivery,
        p_duration_minutes: input.durationMinutes, p_capacity: input.capacity
      });
    },
    archiveEducationTeacherLesson(lessonId) {
      if (!isUuid(lessonId)) return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_LESSON_ID", "Dars identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_archive_my_education_teacher_lesson", { p_lesson_id: lessonId });
    },
    withdrawEducationTeacherLesson(lessonId) {
      if (!isUuid(lessonId)) return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_LESSON_ID", "Dars identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_withdraw_my_education_teacher_lesson", { p_lesson_id: lessonId });
    },
    submitEducationTeacherLesson(lessonId) {
      if (!isUuid(lessonId)) return Promise.resolve(fail("INVALID_EDUCATION_TEACHER_LESSON_ID", "Dars identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_submit_my_education_teacher_lesson", { p_lesson_id: lessonId });
    },
    isEducationModerator() {
      return runPublicCommand("idea_lab_is_education_moderator", {}).then(result => {
        if (!result.ok) return result;
        if (typeof result.data !== "boolean") return fail("INVALID_EDUCATION_MODERATOR_STATUS", "Moderator holati serverdan noto‘g‘ri formatda keldi.");
        return { ok: true, data: result.data, error: null };
      });
    },
    listPendingEducationTeacherLessons() {
      return runPublicCommand("idea_lab_list_pending_education_teacher_lessons", {}).then(result => {
        if (!result.ok) return result;
        if (!Array.isArray(result.data) || result.data.some(row =>
          !row || !isUuid(row.lesson_id) || !isUuid(row.teacher_user_id) ||
          !requiredText(row.title, 5, 120) ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(row.subject_slug || "")) ||
          !requiredText(row.summary, 10, 240) || !requiredText(row.description, 30, 4000) ||
          !["all","beginner","intermediate","advanced"].includes(row.level) ||
          !["individual","group","open"].includes(row.lesson_format) ||
          !["online","offline","hybrid"].includes(row.delivery) ||
          !Number.isInteger(row.duration_minutes) ||
          !(row.capacity === null || Number.isInteger(row.capacity)) ||
          typeof row.submitted_at !== "string")) {
          return fail("INVALID_EDUCATION_LESSON_REVIEW_QUEUE", "Tekshiruv navbati serverdan noto‘g‘ri formatda keldi.");
        }
        return { ok: true, data: result.data, error: null };
      });
    },
    reviewEducationTeacherLesson(input = {}) {
      if (!isUuid(input.lessonId) || typeof input.approve !== "boolean" ||
          typeof (input.note || "") !== "string" ||
          (!input.approve && !requiredText(input.note, 5, 1000)) ||
          (input.approve && (input.note || "").length > 1000)) {
        return Promise.resolve(fail("INVALID_EDUCATION_LESSON_REVIEW", "Tasdiqlash yoki qaytarish ma’lumoti noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_review_education_teacher_lesson", {
        p_lesson_id: input.lessonId, p_approve: input.approve, p_note: (input.note || "").trim()
      });
    },
    listPublicProjects(options = {}) {
      return queryView(VIEWS.projects, query => query
        .order("published_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    getPublicProjectBySlug(slug) {
      if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim()) || slug.length > 160) {
        return Promise.resolve(fail("INVALID_PROJECT_SLUG", "Loyiha manzili noto‘g‘ri."));
      }
      return queryView(VIEWS.projects, query => query.eq("slug", slug.trim()).limit(1))
        .then(result => {
          if (!result.ok) return result;
          return { ok: true, data: result.data[0] || null, error: null };
        });
    },
    listProjectUpdates(slug, options = {}) {
      if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
        return Promise.resolve(fail("INVALID_PROJECT_SLUG", "Loyiha manzili noto'g'ri."));
      }
      return queryView(VIEWS.updates, query => query
        .eq("project_slug", slug.trim())
        .order("published_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    listPublicSpecialists(options = {}) {
      return queryView(VIEWS.specialists, query => query
        .order("created_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    listPublicTeams(options = {}) {
      return queryView(VIEWS.teams, query => query
        .eq("organization_type", "team")
        .order("created_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    listPublicResources(options = {}) {
      return queryView(VIEWS.resources, query => query
        .order("published_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    listPublicPartnerships(options = {}) {
      return queryView(VIEWS.partnerships, query => query
        .order("published_at", { ascending: false })
        .limit(limitValue(options.limit)));
    }
,
    createProject(input = {}) {
      if (!requiredText(input.title, 3, 160)) return Promise.resolve(fail("INVALID_PROJECT_TITLE", "Loyiha nomi 3–160 belgidan iborat bo‘lishi kerak."));
      if ((input.summary || "").length > 320 || (input.description || "").length > 6000) return Promise.resolve(fail("INVALID_PROJECT_CONTENT", "Loyiha tavsifi belgilangan hajmdan oshdi."));
      return runCommand("create_project", {
        p_title: input.title.trim(),
        p_summary: input.summary || "",
        p_description: input.description || "",
        p_project_type: input.projectType || "other",
        p_visibility: input.visibility || "private",
        p_start_date: input.startDate || null,
        p_target_date: input.targetDate || null
      });
    },
    publishProjectListing(input = {}) {
      if (!isUuid(input.projectId)) return Promise.resolve(fail("INVALID_PROJECT_ID", "Loyiha identifikatori noto‘g‘ri."));
      const slug = typeof input.slug === "string" ? input.slug.trim() : "";
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 100) return Promise.resolve(fail("INVALID_PROJECT_SLUG", "Ommaviy loyiha manzili noto‘g‘ri."));
      if (!requiredText(input.title, 3, 160)) return Promise.resolve(fail("INVALID_PROJECT_TITLE", "Loyiha nomi 3–160 belgidan iborat bo‘lishi kerak."));
      if (!requiredText(input.summary, 1, 600)) return Promise.resolve(fail("INVALID_PROJECT_SUMMARY", "Ommaviy qisqa tavsif 1–600 belgidan iborat bo‘lishi kerak."));
      const categories = ["startup", "social", "research", "education", "technology", "creative", "community", "other"];
      const category = categories.includes(input.category) ? input.category : "other";
      return runCommand("publish_project_listing", {
        p_project_id: input.projectId,
        p_slug: slug,
        p_title: input.title.trim(),
        p_summary: input.summary.trim(),
        p_category: category
      });
    },
    updateProject(input = {}) {
      if (!isUuid(input.projectId)) return Promise.resolve(fail("INVALID_PROJECT_ID", "Loyiha identifikatori noto‘g‘ri."));
      if (!requiredText(input.title, 3, 160)) return Promise.resolve(fail("INVALID_PROJECT_TITLE", "Loyiha nomi 3–160 belgidan iborat bo‘lishi kerak."));
      if ((input.summary || "").length > 320 || (input.description || "").length > 6000) return Promise.resolve(fail("INVALID_PROJECT_CONTENT", "Loyiha tavsifi belgilangan hajmdan oshdi."));
      return runCommand("update_project", {
        p_project_id: input.projectId,
        p_title: input.title.trim(),
        p_summary: input.summary || "",
        p_description: input.description || "",
        p_project_type: input.projectType || "other",
        p_status: input.status || "draft",
        p_visibility: input.visibility || "private",
        p_start_date: input.startDate || null,
        p_target_date: input.targetDate || null
      });
    },
    requestProjectMembership(projectId) {
      if (!isUuid(projectId)) return Promise.resolve(fail("INVALID_PROJECT_ID", "Loyiha identifikatori noto‘g‘ri."));
      return runCommand("request_project_membership", { p_project_id: projectId });
    },
    reviewProjectMembership(input = {}) {
      if (!isUuid(input.membershipId) || typeof input.approve !== "boolean") return Promise.resolve(fail("INVALID_MEMBERSHIP_DECISION", "Jamoa arizasi yoki qaror noto‘g‘ri."));
      if (input.role && !["manager", "contributor", "viewer"].includes(input.role)) return Promise.resolve(fail("INVALID_MEMBERSHIP_ROLE", "Jamoa roli noto‘g‘ri."));
      return runCommand("review_project_membership", {
        p_membership_id: input.membershipId,
        p_approve: input.approve,
        p_membership_role: input.role || null
      });
    },
    leaveProject(membershipId) {
      if (!isUuid(membershipId)) return Promise.resolve(fail("INVALID_MEMBERSHIP_ID", "A’zolik identifikatori noto‘g‘ri."));
      return runCommand("leave_project", { p_membership_id: membershipId });
    },
    listApplicationCenter(options = {}) {
      return queryPublicView("application_center", query => query
        .order("created_at", { ascending: false })
        .limit(limitValue(options.limit)));
    },
    submitProjectApplication(input = {}) {
      if (!isUuid(input.projectId)) return Promise.resolve(fail("INVALID_PROJECT_ID", "Loyiha server identifikatori noto‘g‘ri."));
      if (!requiredText(input.message, 1, 3000)) return Promise.resolve(fail("INVALID_APPLICATION_MESSAGE", "Taklif xabari 1–3000 belgidan iborat bo‘lishi kerak."));
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return Promise.resolve(fail("INVALID_APPLICATION_AMOUNT", "Taklif summasi noto‘g‘ri."));
      const currency = typeof input.currency === "string" ? input.currency.trim().toUpperCase() : "UZS";
      if (!/^[A-Z]{3}$/.test(currency)) return Promise.resolve(fail("INVALID_CURRENCY", "Valyuta kodi noto‘g‘ri."));
      return runPublicCommand("submit_project_application", {
        p_project_id: input.projectId,
        p_applicant_note: input.message.trim(),
        p_offer_amount: amount,
        p_currency_code: currency
      });
    },
    submitProjectApplicationBySlug(input = {}) {
      const slug = typeof input.projectSlug === "string" ? input.projectSlug.trim() : "";
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 160) return Promise.resolve(fail("INVALID_PROJECT_SLUG", "Loyiha manzili noto‘g‘ri."));
      if (!requiredText(input.message, 1, 3000)) return Promise.resolve(fail("INVALID_APPLICATION_MESSAGE", "Taklif xabari 1–3000 belgidan iborat bo‘lishi kerak."));
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) return Promise.resolve(fail("INVALID_APPLICATION_AMOUNT", "Taklif summasi noto‘g‘ri."));
      const currency = typeof input.currency === "string" ? input.currency.trim().toUpperCase() : "UZS";
      if (!/^[A-Z]{3}$/.test(currency)) return Promise.resolve(fail("INVALID_CURRENCY", "Valyuta kodi noto‘g‘ri."));
      return runPublicCommand("submit_project_application_by_slug", {
        p_project_slug: slug,
        p_applicant_note: input.message.trim(),
        p_offer_amount: amount,
        p_currency_code: currency
      });
    },
    upsertProfile(input = {}) {
      if (!requiredText(input.displayName, 2, 120) || (input.headline || "").length > 160 || (input.bio || "").length > 1600) {
        return Promise.resolve(fail("INVALID_PROFILE", "Profil nomi yoki tavsifi noto‘g‘ri."));
      }
      const visibility = ["private", "unlisted", "public"].includes(input.visibility) ? input.visibility : "private";
      const username = input.username ? String(input.username).trim().toLowerCase() : null;
      if (username && !/^[a-z0-9][a-z0-9_.-]{2,29}$/.test(username)) return Promise.resolve(fail("INVALID_USERNAME", "Foydalanuvchi nomi formati noto‘g‘ri."));
      return runPublicCommand("idea_lab_upsert_profile", {
        p_display_name: input.displayName.trim(), p_username: username,
        p_headline: input.headline || "", p_bio: input.bio || "",
        p_city: input.city || null, p_country_code: input.countryCode || null,
        p_visibility: visibility
      });
    },
    upsertSpecialistProfile(input = {}) {
      const list = (value, maxItems, maxLength) => Array.isArray(value) && value.length <= maxItems &&
        value.every(item => typeof item === "string" && item.trim().length <= maxLength);
      if (!requiredText(input.publicName, 2, 100) || (input.headline || "").length > 160 ||
          (input.bio || "").length > 2400 || !list(input.skills || [], 30, 80) ||
          !list(input.categories || [], 12, 60) || !list(input.portfolioUrls || [], 8, 500) ||
          !list(input.engagementModes || ["remote"], 4, 20)) {
        return Promise.resolve(fail("INVALID_SPECIALIST_PROFILE", "Mutaxassis profili maydonlari noto‘g‘ri."));
      }
      const modes = input.engagementModes || ["remote"];
      if (!modes.length || modes.some(mode => !["remote", "onsite", "hybrid", "volunteer"].includes(mode))) {
        return Promise.resolve(fail("INVALID_ENGAGEMENT_MODE", "Ishlash shakli noto‘g‘ri."));
      }
      const availability = ["open", "limited", "unavailable"].includes(input.availabilityStatus) ? input.availabilityStatus : "open";
      const visibility = ["private", "unlisted", "public"].includes(input.visibility) ? input.visibility : "private";
      const urls = (input.portfolioUrls || []).map(value => value.trim());
      if (urls.some(value => { try { const url = new URL(value); return !["https:", "http:"].includes(url.protocol); } catch (_) { return true; } })) {
        return Promise.resolve(fail("INVALID_PORTFOLIO_URL", "Portfolio havolasi HTTP yoki HTTPS bo‘lishi kerak."));
      }
      return runPublicCommand("idea_lab_upsert_specialist_profile", {
        p_public_name: input.publicName.trim(), p_headline: input.headline || "", p_bio: input.bio || "",
        p_skill_tags: (input.skills || []).map(x => x.trim()).filter(Boolean),
        p_specialist_categories: (input.categories || []).map(x => x.trim()).filter(Boolean),
        p_city: input.city || null, p_country_code: input.countryCode || null,
        p_portfolio_urls: urls, p_availability_status: availability,
        p_engagement_modes: modes, p_visibility: visibility
      });
    },
    isJobModerator() {
      return runPublicCommand("idea_lab_is_job_moderator", {});
    },
    listPendingOrganizations() {
      return runPublicCommand("idea_lab_list_pending_organizations", {});
    },
    reviewOrganization(organizationId, approve) {
      if (!isUuid(organizationId) || typeof approve !== "boolean") return Promise.resolve(fail("INVALID_ORGANIZATION_REVIEW", "Tashkilot tekshiruvi ma’lumoti noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_organization", { p_organization_id: organizationId, p_approve: approve });
    },
    listMyOrganizations() {
      return runPublicCommand("idea_lab_list_my_organizations", {});
    },
    listOrganizationMembers(organizationId) {
      if (!isUuid(organizationId)) return Promise.resolve(fail("INVALID_ORGANIZATION_ID", "Tashkilot identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_list_organization_members", { p_organization_id: organizationId });
    },
    createOrganization(input = {}) {
      if (!requiredText(input.name, 2, 120) || (input.description || "").length > 2400) return Promise.resolve(fail("INVALID_ORGANIZATION", "Tashkilot nomi yoki tavsifi noto‘g‘ri."));
      const types = ["company", "nonprofit", "educational_institution", "community", "team", "other"];
      const visibility = ["private", "unlisted", "public"].includes(input.visibility) ? input.visibility : "private";
      return runPublicCommand("idea_lab_create_organization", {
        p_name: input.name.trim(), p_slug: input.slug || null,
        p_organization_type: types.includes(input.type) ? input.type : "other",
        p_description: input.description || "", p_location_label: input.location || null,
        p_website_url: input.websiteUrl || null, p_visibility: visibility
      });
    },
    createActiveOrganization(input = {}) {
      if (!requiredText(input.name, 2, 120) || (input.description || "").length > 2400) return Promise.resolve(fail("INVALID_ORGANIZATION", "Tashkilot nomi yoki tavsifi noto‘g‘ri."));
      const types = ["company", "nonprofit", "educational_institution", "community", "other"];
      const type = types.includes(input.type) ? input.type : "company";
      return runPublicCommand("idea_lab_create_active_organization", {
        p_name: input.name.trim(), p_slug: input.slug || null,
        p_organization_type: type,
        p_description: input.description || "", p_location_label: input.location || null,
        p_website_url: input.websiteUrl || null, p_visibility: "public"
      });
    },
    updateOrganization(input = {}) {
      if (!isUuid(input.organizationId) || !requiredText(input.name, 2, 120)) return Promise.resolve(fail("INVALID_ORGANIZATION", "Tashkilot ma’lumoti noto‘g‘ri."));
      return runPublicCommand("idea_lab_update_organization", {
        p_organization_id: input.organizationId, p_name: input.name.trim(), p_slug: input.slug || null,
        p_organization_type: input.type || "other", p_description: input.description || "",
        p_location_label: input.location || null, p_website_url: input.websiteUrl || null,
        p_visibility: input.visibility || "private", p_status: input.status || "draft"
      });
    },
    inviteOrganizationMember(input = {}) {
      if (!isUuid(input.organizationId) || !isUuid(input.userId) || !["admin", "editor", "member"].includes(input.role || "member")) {
        return Promise.resolve(fail("INVALID_ORGANIZATION_INVITE", "Tashkilot taklif ma’lumotlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_invite_organization_member", {
        p_organization_id: input.organizationId, p_user_id: input.userId, p_membership_role: input.role || "member"
      });
    },
    acceptOrganizationInvite(membershipId) {
      if (!isUuid(membershipId)) return Promise.resolve(fail("INVALID_MEMBERSHIP_ID", "A’zolik identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_accept_organization_invite", { p_membership_id: membershipId });
    },
    requestTeamMembership(organizationId) {
      if (!isUuid(organizationId)) return Promise.resolve(fail("INVALID_ORGANIZATION_ID", "Jamoa identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_request_team_membership", { p_organization_id: organizationId });
    },
    reviewTeamMembership(membershipId, approve) {
      if (!isUuid(membershipId) || typeof approve !== "boolean") return Promise.resolve(fail("INVALID_MEMBERSHIP_REVIEW", "A’zolik qarori noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_team_membership", { p_membership_id: membershipId, p_approve: approve });
    },
    listMyTeamMemberships() {
      return runPublicCommand("idea_lab_list_my_team_memberships", {});
    },
    listPublicJobPosts(options = {}) {
      const pageSize = limitValue(options.limit);
      const offset = Number.isFinite(Number(options.offset)) ? Math.max(0, Math.floor(Number(options.offset))) : 0;
      return queryView("idea_lab_public_job_directory", query => query
        .order("published_at", { ascending: false })
        .range(offset, offset + pageSize - 1));
    },
    async createJobPost(input = {}, idempotencyKey = "") {
      const types = ["full_time", "part_time", "remote", "internship", "freelance"];
      const skills = input.requiredSkills || [];
      const years = Number(input.experienceYearsMin || 0);
      const latitude = input.latitude == null || input.latitude === "" ? null : Number(input.latitude);
      const longitude = input.longitude == null || input.longitude === "" ? null : Number(input.longitude);
      const invalidCoordinates = (latitude === null) !== (longitude === null) ||
        (latitude !== null && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180));
      if (invalidCoordinates || !isUuid(input.organizationId) || !isUuid(idempotencyKey) || !requiredText(input.title, 3, 100) ||
          !requiredText(input.description, 40, 3000) || !requiredText(input.location, 2, 120) || !requiredText(input.region, 2, 80) || !requiredText(input.district, 2, 100) ||
          !Number.isInteger(Number(input.openingsCount)) || Number(input.openingsCount) < 1 || Number(input.openingsCount) > 500 ||
          (input.salary || "").length > 120 || !types.includes(input.employmentType) ||
          !Array.isArray(skills) || skills.length > 20 ||
          skills.some(x => typeof x !== "string" || !x.trim() || x.trim().length > 80) ||
          !Number.isInteger(years) || years < 0 || years > 50 ||
          (input.schedule || "").length > 160 || !requiredText(input.contactName, 2, 120) ||
          !/^998[0-9]{9}$/.test(String(input.contactPhone || "").replace(/\D/g, ""))) {
        return Promise.resolve(fail("INVALID_JOB_POST", "Vakansiya maydonlari noto‘g‘ri."));
      }
      const client = getClient();
      if (!client || typeof client.functions?.invoke !== "function") {
        return fail("BACKEND_NOT_CONFIGURED", "Vakansiya to‘lovi xizmati hozircha ulanmagan.");
      }
      try {
        const response = await client.functions.invoke("idea-vacancy-paid", {
          body: {
            organizationId: input.organizationId,
            title: input.title.trim(),
            description: input.description.trim(),
            salary: input.salary || "",
            location: input.location.trim(),
            region: input.region.trim(),
            district: input.district.trim(),
            latitude,
            longitude,
            employmentType: input.employmentType,
            requiredSkills: skills.map(x => x.trim()),
            experienceYearsMin: years,
            schedule: input.schedule || "",
            openingsCount: Number(input.openingsCount),
            contactName: input.contactName.trim(),
            contactPhone: input.contactPhone.trim(),
            idempotencyKey
          }
        });
        if (response?.error) {
          return fail("PAYMENT_SERVICE_ERROR", "IDEA COIN xizmati javob bermadi. Hamyon tarixini tekshirmasdan qayta to‘lov yubormang.");
        }
        const result = response?.data;
        if (!result?.ok) {
          return {
            ok: false, data: null,
            error: {
              code: result?.code || "VACANCY_NOT_CREATED",
              message: result?.message || "Vakansiya joylashtirilmadi.",
              balanceIc: Number.isFinite(Number(result?.balanceIc)) ? Number(result.balanceIc) : null
            }
          };
        }
        return { ok: true, data: result.vacancyId, meta: result, error: null };
      } catch (_) {
        return fail("PAYMENT_SERVICE_ERROR", "IDEA COIN xizmati bilan bog‘lanib bo‘lmadi. Hamyon tarixini tekshiring.");
      }
    },
    getMyJobSeekerProfile() {
      return runPublicCommand("idea_lab_get_my_job_seeker_profile", {});
    },
    upsertJobSeekerProfile(input = {}) {
      const list = (value, maxItems, maxLength) => Array.isArray(value) && value.length <= maxItems &&
        value.every(item => typeof item === "string" && item.trim().length > 0 && item.trim().length <= maxLength);
      const roles = input.desiredRoles || [], skills = input.skills || [];
      const types = input.employmentTypes || ["full_time"];
      if (!requiredText(input.fullName, 2, 120) || !list(roles, 8, 80) || !list(skills, 30, 80) ||
          !Number.isInteger(Number(input.experienceYears)) || Number(input.experienceYears) < 0 || Number(input.experienceYears) > 50 ||
          (input.experienceSummary || "").length > 3000 || (input.educationSummary || "").length > 1600 ||
          (input.city || "").length > 120 || !list(types, 5, 20) ||
          types.some(x => !["full_time","part_time","remote","internship","freelance"].includes(x))) {
        return Promise.resolve(fail("INVALID_JOB_SEEKER_PROFILE", "Rezyume maydonlari noto‘g‘ri yoki belgilangan hajmdan oshdi."));
      }
      const min = input.minSalary === "" || input.minSalary == null ? null : Number(input.minSalary);
      const max = input.maxSalary === "" || input.maxSalary == null ? null : Number(input.maxSalary);
      if ((min !== null && (!Number.isSafeInteger(min) || min < 0)) ||
          (max !== null && (!Number.isSafeInteger(max) || max < 0)) ||
          (min !== null && max !== null && min > max)) {
        return Promise.resolve(fail("INVALID_JOB_SEEKER_SALARY", "Maosh oralig‘i noto‘g‘ri."));
      }
      const availability = ["open","limited","unavailable"].includes(input.availabilityStatus) ? input.availabilityStatus : "open";
      return runPublicCommand("idea_lab_upsert_job_seeker_profile", {
        p_full_name: input.fullName.trim(),
        p_desired_roles: roles.map(x => x.trim()),
        p_skill_tags: skills.map(x => x.trim()),
        p_experience_years: Number(input.experienceYears),
        p_experience_summary: input.experienceSummary || "",
        p_education_summary: input.educationSummary || "",
        p_city: input.city || null,
        p_employment_types: types,
        p_min_salary_uzs: min,
        p_max_salary_uzs: max,
        p_availability_status: availability
      });
    },
    listMatchingJobs() {
      return runPublicCommand("idea_lab_list_matching_jobs", {});
    },
    listPendingJobPosts() {
      return runPublicCommand("idea_lab_list_pending_job_posts", {});
    },
    reviewJobPost(jobPostId, approve) {
      if (!isUuid(jobPostId) || typeof approve !== "boolean") return Promise.resolve(fail("INVALID_JOB_REVIEW", "Vakansiya tekshiruvi ma’lumoti noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_job_post", { p_job_post_id: jobPostId, p_approve: approve });
    },
    listMyJobPosts() {
      return runPublicCommand("idea_lab_list_my_job_posts", {});
    },
    updateJobPost(input = {}) {
      const types = ["full_time", "part_time", "remote", "internship", "freelance"];
      const skills = input.requiredSkills || [];
      const years = Number(input.experienceYearsMin || 0);
      const openings = Number(input.openingsCount || 1);
      const digits = String(input.contactPhone || "").replace(/\D/g, "");
      const latitude = input.latitude == null || input.latitude === "" ? null : Number(input.latitude);
      const longitude = input.longitude == null || input.longitude === "" ? null : Number(input.longitude);
      const invalidCoordinates = (latitude === null) !== (longitude === null) ||
        (latitude !== null && (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180));
      if (invalidCoordinates || !isUuid(input.jobPostId) || !requiredText(input.title, 3, 100) ||
          !requiredText(input.description, 40, 3000) || !requiredText(input.location, 2, 120) ||
          !requiredText(input.region, 2, 80) || !requiredText(input.district, 2, 100) ||
          !types.includes(input.employmentType) || !Array.isArray(skills) || skills.length > 20 ||
          skills.some(x => typeof x !== "string" || !x.trim() || x.trim().length > 80) ||
          !Number.isInteger(years) || years < 0 || years > 50 ||
          !Number.isInteger(openings) || openings < 1 || openings > 500 ||
          (input.salary || "").length > 120 || (input.schedule || "").length > 160 ||
          !requiredText(input.contactName, 2, 120) || !/^998[0-9]{9}$/.test(digits)) {
        return Promise.resolve(fail("INVALID_JOB_POST", "Vakansiya maydonlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_update_job_post_with_location", {
        p_job_post_id: input.jobPostId,
        p_title: input.title.trim(),
        p_description: input.description.trim(),
        p_salary_label: input.salary || "",
        p_location_label: input.location.trim(),
        p_employment_type: input.employmentType,
        p_required_skills: skills.map(x => x.trim()),
        p_experience_years_min: years,
        p_schedule_label: input.schedule || "",
        p_openings_count: openings,
        p_region_label: input.region.trim(),
        p_district_label: input.district.trim(),
        p_contact_name: input.contactName.trim(),
        p_contact_phone: input.contactPhone.trim(),
        p_latitude: latitude,
        p_longitude: longitude
      });
    },
    updateJobPostStatus(jobPostId, status) {
      if (!isUuid(jobPostId) || !["closed", "pending_review"].includes(status)) return Promise.resolve(fail("INVALID_JOB_STATUS", "Vakansiya holati noto‘g‘ri."));
      return runPublicCommand("idea_lab_update_job_post_status", { p_job_post_id: jobPostId, p_status: status });
    },
    updateJobPostContact(input = {}) {
      const digits=String(input.contactPhone||"").replace(/\D/g,"");
      if(!isUuid(input.jobPostId)||!requiredText(input.contactName,2,120)||!/^998[0-9]{9}$/.test(digits))
        return Promise.resolve(fail("INVALID_JOB_CONTACT","Aloqa ma’lumotlari noto‘g‘ri."));
      return runPublicCommand("idea_lab_update_job_post_contact", {
        p_job_post_id: input.jobPostId,
        p_contact_name: input.contactName.trim(),
        p_contact_phone: input.contactPhone.trim()
      });
    },
    applyJobPost(jobPostId, message) {
      if (!isUuid(jobPostId) || !requiredText(message, 10, 2000)) return Promise.resolve(fail("INVALID_JOB_APPLICATION", "Ariza matni 10–2000 belgidan iborat bo‘lishi kerak."));
      return runPublicCommand("idea_lab_apply_job_post", { p_job_post_id: jobPostId, p_message: message.trim() });
    },
    listMyJobActivity() {
      return runPublicCommand("idea_lab_list_my_job_activity", {});
    },
    markJobActivityRead(activityId) {
      if (!isUuid(activityId)) return Promise.resolve(fail("INVALID_ACTIVITY_ID", "Bildirishnoma identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_mark_job_activity_read", { p_activity_id: activityId });
    },
    listMyEducationMessageNotifications() {
      return runPublicCommand("idea_lab_list_my_education_message_notifications", {});
    },
    countMyEducationUnreadMessages() {
      return runPublicCommand("idea_lab_count_my_education_unread_messages", {});
    },
    markEducationLessonMessagesRead(requestId) {
      if (!isUuid(requestId)) return Promise.resolve(fail("INVALID_EDUCATION_REQUEST_ID", "Dars so‘rovi identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_mark_education_lesson_messages_read", { p_request_id: requestId });
    },
    markEducationTrialMessagesRead(bookingId) {
      if (!isUuid(bookingId)) return Promise.resolve(fail("INVALID_EDUCATION_BOOKING_ID", "Sinov darsi identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_mark_education_trial_messages_read", { p_booking_id: bookingId });
    },
    withdrawJobApplication(applicationId) {
      if (!isUuid(applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_withdraw_job_application", { p_application_id: applicationId });
    },
    listMyJobApplications() {
      return runPublicCommand("idea_lab_list_my_job_applications", {});
    },
    listMyJobChats() {
      return runPublicCommand("idea_lab_list_my_job_chats", {});
    },
    listJobChatMessages(applicationId) {
      if (!isUuid(applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_list_job_chat_messages", { p_application_id: applicationId });
    },
    sendJobChatMessage(applicationId, body) {
      if (!isUuid(applicationId) || !requiredText(body, 1, 2000)) return Promise.resolve(fail("INVALID_CHAT_MESSAGE", "Xabar 1–2000 belgidan iborat bo‘lishi kerak."));
      return runPublicCommand("idea_lab_send_job_chat_message", { p_application_id: applicationId, p_body: body.trim() });
    },
    listJobApplicationStatusHistory(applicationId) {
      if (!isUuid(applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_list_job_application_status_history", { p_application_id: applicationId });
    },
    listJobPostApplications(jobPostId) {
      if (!isUuid(jobPostId)) return Promise.resolve(fail("INVALID_JOB_POST_ID", "Vakansiya identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_list_job_post_applications", { p_job_post_id: jobPostId });
    },
    reviewJobApplication(applicationId, status) {
      if (!isUuid(applicationId) || !["interview", "accepted", "declined"].includes(status)) return Promise.resolve(fail("INVALID_JOB_REVIEW", "Ariza qarori noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_job_application", { p_application_id: applicationId, p_status: status });
    },
    getEmployerApplicationNote(applicationId) {
      if (!isUuid(applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_get_job_application_employer_note", { p_application_id: applicationId });
    },
    markEmployerApplicationContacted(applicationId) {
      if (!isUuid(applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      return runPublicCommand("idea_lab_mark_employer_application_contacted", { p_application_id: applicationId });
    },
    saveEmployerApplicationNote(input = {}) {
      if (!isUuid(input.applicationId) || typeof input.note !== "string" || input.note.length > 3000 || (input.nextContactDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.nextContactDate))) return Promise.resolve(fail("INVALID_APPLICATION_NOTE", "Qayd ma’lumotlari noto‘g‘ri."));
      return runPublicCommand("idea_lab_save_job_application_employer_note", { p_application_id: input.applicationId, p_note: input.note, p_next_contact_date: input.nextContactDate || null });
    },
    createResourceOffer(input = {}) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(input.slug || "")) || !requiredText(input.title, 3, 160) ||
          !requiredText(input.category, 1, 40) || (input.description || "").length > 3000) {
        return Promise.resolve(fail("INVALID_RESOURCE_OFFER", "Resurs taklifi maydonlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_create_resource_offer", {
        p_project_id: isUuid(input.projectId) ? input.projectId : null, p_slug: input.slug,
        p_title: input.title.trim(), p_category: input.category, p_description: input.description || "",
        p_quantity_label: input.quantityLabel || "", p_availability_label: input.availabilityLabel || "",
        p_location_label: input.location || null, p_public_terms: input.publicTerms || "",
        p_status: input.status || "draft"
      });
    },
    updateResourceOffer(input = {}) {
      if (!isUuid(input.offerId) || !requiredText(input.title, 3, 160)) return Promise.resolve(fail("INVALID_RESOURCE_OFFER", "Resurs taklifi noto‘g‘ri."));
      return runPublicCommand("idea_lab_update_resource_offer", {
        p_offer_id: input.offerId, p_project_id: isUuid(input.projectId) ? input.projectId : null,
        p_slug: input.slug, p_title: input.title.trim(), p_category: input.category,
        p_description: input.description || "", p_quantity_label: input.quantityLabel || "",
        p_availability_label: input.availabilityLabel || "", p_location_label: input.location || null,
        p_public_terms: input.publicTerms || "", p_status: input.status || "draft"
      });
    },
    createPartnershipOpportunity(input = {}) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(input.slug || "")) || !requiredText(input.title, 3, 160) ||
          !requiredText(input.summary, 1, 600) || (input.details || "").length > 4000) {
        return Promise.resolve(fail("INVALID_PARTNERSHIP", "Hamkorlik e’loni maydonlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_create_partnership_opportunity", {
        p_project_id: isUuid(input.projectId) ? input.projectId : null, p_slug: input.slug,
        p_opportunity_type: input.type || "other", p_title: input.title.trim(),
        p_summary: input.summary.trim(), p_details: input.details || "",
        p_location_label: input.location || null, p_status: input.status || "draft"
      });
    },
    updatePartnershipOpportunity(input = {}) {
      if (!isUuid(input.opportunityId) || !requiredText(input.title, 3, 160) || !requiredText(input.summary, 1, 600)) {
        return Promise.resolve(fail("INVALID_PARTNERSHIP", "Hamkorlik e’loni noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_update_partnership_opportunity", {
        p_opportunity_id: input.opportunityId, p_project_id: isUuid(input.projectId) ? input.projectId : null,
        p_slug: input.slug, p_opportunity_type: input.type || "other", p_title: input.title.trim(),
        p_summary: input.summary.trim(), p_details: input.details || "",
        p_location_label: input.location || null, p_status: input.status || "draft"
      });
    },
    submitResourceRequest(input = {}) {
      if (!isUuid(input.offerId) || (input.note || "").length > 2000 || (input.quantity || "").length > 120) {
        return Promise.resolve(fail("INVALID_RESOURCE_REQUEST", "Resurs so‘rovi maydonlari noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_submit_resource_request", {
        p_offer_id: input.offerId, p_project_id: isUuid(input.projectId) ? input.projectId : null,
        p_request_note: input.note || "", p_requested_quantity: input.quantity || ""
      });
    },
    submitPartnershipEnquiry(input = {}) {
      if (!isUuid(input.opportunityId) || !requiredText(input.message, 1, 2500)) {
        return Promise.resolve(fail("INVALID_PARTNERSHIP_ENQUIRY", "Hamkorlik murojaati noto‘g‘ri."));
      }
      return runPublicCommand("idea_lab_submit_partnership_enquiry", {
        p_opportunity_id: input.opportunityId, p_project_id: isUuid(input.projectId) ? input.projectId : null,
        p_message: input.message.trim()
      });
    },
    reviewResourceRequest(requestId, status) {
      if (!isUuid(requestId) || !["accepted", "rejected", "cancelled"].includes(status)) return Promise.resolve(fail("INVALID_RESOURCE_REQUEST_REVIEW", "Resurs so‘rovi qarori noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_resource_request", { p_request_id: requestId, p_status: status });
    },
    reviewPartnershipEnquiry(enquiryId, status) {
      if (!isUuid(enquiryId) || !["in_review", "accepted", "declined", "withdrawn"].includes(status)) return Promise.resolve(fail("INVALID_PARTNERSHIP_REVIEW", "Hamkorlik murojaati qarori noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_partnership_enquiry", { p_enquiry_id: enquiryId, p_status: status });
    },
    reviewSpecialistRequest(requestId, status) {
      if (!isUuid(requestId) || !["accepted", "declined", "cancelled"].includes(status)) return Promise.resolve(fail("INVALID_SPECIALIST_REVIEW", "Mutaxassis so‘rovi qarori noto‘g‘ri."));
      return runPublicCommand("idea_lab_review_specialist_request", { p_request_id: requestId, p_status: status });
    },
    updateProjectApplication(input = {}) {
      if (!isUuid(input.applicationId)) return Promise.resolve(fail("INVALID_APPLICATION_ID", "Ariza identifikatori noto‘g‘ri."));
      const allowed = ["in_review", "accepted", "rejected", "withdrawn"];
      if (!allowed.includes(input.status)) return Promise.resolve(fail("INVALID_APPLICATION_STATUS", "Ariza holati noto‘g‘ri."));
      if (input.reviewerNote !== undefined && (typeof input.reviewerNote !== "string" || input.reviewerNote.length > 2000)) {
        return Promise.resolve(fail("INVALID_REVIEWER_NOTE", "Izoh 2000 belgidan oshmasligi kerak."));
      }
      return runPublicCommand("update_project_application", {
        p_application_id: input.applicationId,
        p_status: input.status,
        p_reviewer_note: input.reviewerNote === undefined ? null : input.reviewerNote
      });
    }
  });
  global.IDEALAB_DATA = api;
})(typeof window !== "undefined" ? window : globalThis);
