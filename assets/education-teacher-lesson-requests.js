/* IDEA LAB Education — teacher inbox for learner lesson requests. */
(() => {
  "use strict";
  const status = document.getElementById("teacher-lesson-requests-status");
  const list = document.getElementById("teacher-lesson-requests-list");
  if (!status || !list) return;

  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const labels = {pending:"Javob kutilmoqda",accepted:"Qabul qilingan",declined:"Rad etilgan",withdrawn:"O‘quvchi bekor qilgan"};
  const formatTime = (value, timezone) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Sana-vaqt mavjud emas";
    try { return new Intl.DateTimeFormat("uz-UZ", {dateStyle:"full",timeStyle:"short",timeZone:timezone || undefined}).format(date); }
    catch (_) { return date.toLocaleString("uz-UZ"); }
  };
  let client = null;
  let busy = false;
  let filterBar = null;
  let filterSearch = null;
  let filterStatus = null;

  function ensureFilters() {
    if (filterBar || !list.parentElement) return;
    filterBar = make("div", "teacher-request-filters");
    filterBar.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:9px;margin:0 0 12px";
    filterSearch = make("input", "teacher-request-search");
    filterSearch.type = "search";
    filterSearch.maxLength = 100;
    filterSearch.placeholder = "O‘quvchi yoki dars nomi bo‘yicha qidirish…";
    filterSearch.setAttribute("aria-label", "O‘quvchi yoki dars nomi bo‘yicha qidirish");
    filterSearch.style.cssText = "width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px Inter";
    filterStatus = make("select", "teacher-request-status-filter");
    filterStatus.setAttribute("aria-label", "So‘rov holati bo‘yicha saralash");
    filterStatus.style.cssText = filterSearch.style.cssText;
    [["", "Barcha holatlar"], ["pending", "Javob kutilmoqda"], ["accepted", "Qabul qilingan"], ["declined", "Rad etilgan"], ["withdrawn", "Bekor qilingan"]].forEach(([value, label]) => {
      const option = make("option", "", label);
      option.value = value;
      filterStatus.append(option);
    });
    filterSearch.addEventListener("input", applyFilters);
    filterStatus.addEventListener("change", applyFilters);
    filterBar.append(filterSearch, filterStatus);
    list.parentElement.insertBefore(filterBar, list);
  }

  function applyFilters() {
    if (!filterSearch || !filterStatus) return;
    const query = filterSearch.value.trim().toLocaleLowerCase("uz");
    const state = filterStatus.value;
    const cards = Array.from(list.querySelectorAll("article.intro-moderation-card"));
    list.querySelector(".teacher-request-filter-empty")?.remove();
    let visible = 0;
    cards.forEach((card) => {
      const matches = (!state || card.dataset.status === state)
        && (!query || card.textContent.toLocaleLowerCase("uz").includes(query));
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    if (cards.length && !visible) {
      list.append(make("div", "empty teacher-request-filter-empty", "Bu qidiruv bo‘yicha so‘rov topilmadi. Filtrlarni o‘zgartirib ko‘ring."));
    }
    status.textContent = cards.length
      ? visible + " / " + cards.length + " ta so‘rov ko‘rsatilmoqda."
      : status.textContent;
  }

  function showError(message) {
    status.textContent = message;
    const retry = make("button", "profile-primary", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", load);
    list.replaceChildren(make("div", "empty", message), retry);
  }

  function proposeTimes(request, button) {
    if (busy) return;
    const card = button.closest(".intro-moderation-card");
    if (!card || card.querySelector(".lesson-time-proposal-form")) return;

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    const form = make("form", "lesson-time-proposal-form");
    form.style.marginTop = "12px";
    const heading = make("b", "", "O‘quvchiga bo‘sh vaqtlarni taklif qiling");
    const timezoneNote = make("p", "timezone-note", "Vaqt mintaqasi: " + timezone + ". Kiritilgan vaqtlar shu qurilmaning mahalliy vaqtida talqin qilinadi.");
    timezoneNote.setAttribute("aria-live", "polite");
    const fields = make("div", "lesson-time-proposal-fields");
    fields.style.display = "grid";
    fields.style.gap = "9px";
    const actions = make("div", "profile-actions");
    actions.style.justifyContent = "space-between";
    actions.style.flexWrap = "wrap";
    actions.style.gap = "8px";
    const add = make("button", "profile-secondary", "Yana vaqt qo‘shish");
    add.type = "button";
    add.style.marginTop = "0";
    add.style.cursor = "pointer";
    const submit = make("button", "profile-primary", "Takliflarni yuborish");
    submit.type = "submit";
    const cancel = make("button", "profile-secondary", "Bekor qilish");
    cancel.type = "button";
    cancel.style.marginRight = "auto";
    cancel.style.marginTop = "0";
    cancel.style.cursor = "pointer";
    const message = make("p", "subject-hint", "2–3 ta turli vaqt kiriting. Server 30 daqiqadan keyingi va 90 kun ichidagi vaqtlarni qabul qiladi.");
    message.setAttribute("aria-live", "polite");

    function refreshFields() {
      const rows = Array.from(fields.children);
      rows.forEach((row, index) => {
        const input = row.querySelector("input");
        const remove = row.querySelector("button");
        input.setAttribute("aria-label", (index + 1) + "-taklif sanasi va vaqti");
        remove.disabled = rows.length <= 2;
        remove.setAttribute("aria-label", (index + 1) + "-vaqtni olib tashlash");
      });
      add.disabled = rows.length >= 3;
      add.textContent = rows.length >= 3 ? "Maksimal 3 ta vaqt" : "Yana vaqt qo‘shish";
    }
    function addField() {
      if (fields.children.length >= 3) return;
      const row = make("div", "lesson-time-proposal-row");
      row.style.display = "grid";
      row.style.gridTemplateColumns = "minmax(0,1fr) auto";
      row.style.gap = "8px";
      const input = make("input", "lesson-time-proposal-input");
      input.type = "datetime-local";
      input.required = true;
      input.style.cssText = "width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px Inter";
      const remove = make("button", "profile-secondary", "Olib tashlash");
      remove.type = "button";
      remove.style.marginTop = "0";
      remove.style.width = "auto";
      remove.style.cursor = "pointer";
      remove.addEventListener("click", () => { row.remove(); refreshFields(); });
      row.append(input, remove);
      fields.append(row);
      refreshFields();
    }

    add.addEventListener("click", addField);
    cancel.addEventListener("click", () => { form.remove(); button.focus(); });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (busy) return;
      const inputs = Array.from(fields.querySelectorAll("input"));
      const values = inputs.map((input) => input.value);
      if (values.length < 2 || values.length > 3 || values.some((value) => !value)) {
        message.textContent = "2–3 ta sana-vaqt kiriting.";
        (inputs.find((input) => !input.value) || inputs[0])?.focus();
        return;
      }
      const resolutions = values.map((value) => window.IDEALAB_LOCAL_TIME?.resolve(value) || {ok:false,reason:"unavailable"});
      if (resolutions.some((item) => !item.ok)) {
        const ambiguous = resolutions.some((item) => item.reason === "ambiguous");
        message.textContent = ambiguous
          ? "Tanlangan mahalliy vaqt vaqt mintaqasida ikki marta uchraydi. Iltimos, boshqa vaqtni tanlang."
          : "Kiritilgan vaqt mavjud emas yoki sana-vaqt noto‘g‘ri. Vaqt mintaqangizdagi yozgi vaqt o‘zgarishini tekshiring.";
        return;
      }
      const options = resolutions.map((item) => ({starts_at:item.date.toISOString(), timezone}));
      if (new Set(options.map((value) => value.starts_at)).size !== options.length) {
        message.textContent = "Takliflar bir-biridan farq qilishi kerak.";
        return;
      }
      busy = true;
      inputs.forEach((input) => { input.disabled = true; });
      fields.querySelectorAll("button").forEach((item) => { item.disabled = true; });
      submit.disabled = true;
      add.disabled = true;
      cancel.disabled = true;
      submit.textContent = "Vaqtlar yuborilmoqda…";
      status.textContent = "Vaqt takliflari serverga yuborilmoqda…";
      try {
        const result = await client.rpc("idea_lab_propose_education_lesson_times", {
          p_request_id: request.request_id, p_options: options
        });
        if (result?.error) throw result.error;
        status.textContent = "Vaqt takliflari o‘quvchiga yuborildi.";
        await load();
      } catch (_) {
        status.textContent = "Vaqtlar yuborilmadi. Kiritilgan ma’lumotlarni va so‘rov holatini tekshiring.";
        message.textContent = "Yuborish amalga oshmadi. Vaqtlarni tekshirib, qayta urinib ko‘ring.";
        inputs.forEach((input) => { input.disabled = false; });
        submit.disabled = false;
        submit.textContent = "Takliflarni yuborish";
        cancel.disabled = false;
        refreshFields();
      } finally { busy = false; }
    });

    addField();
    addField();
    actions.append(cancel, add, submit);
    form.append(heading, timezoneNote, message, fields, actions);
    button.insertAdjacentElement("afterend", form);
    form.querySelector("input")?.focus();
  }

  async function decide(request, accept, button) {
    if (busy) return;
    const promptText = accept
      ? "O‘quvchiga qisqa javob yozing (ixtiyoriy, 600 belgigacha):"
      : "Rad etish sababini yoki izohni yozing (ixtiyoriy, 600 belgigacha):";
    const response = window.prompt(promptText, "");
    if (response === null) return;
    if (response.length > 600) {
      status.textContent = "Javob 600 belgidan oshmasligi kerak.";
      return;
    }
    busy = true;
    const actionButtons = Array.from(button.closest(".intro-moderation-card")?.querySelectorAll("button") || []);
    const originalLabels = actionButtons.map((item) => item.textContent);
    actionButtons.forEach((item) => { item.disabled = true; });
    button.textContent = "Saqlanmoqda…";
    try {
      const result = await client.rpc("idea_lab_decide_education_lesson_request", {
        p_request_id: request.request_id,
        p_accept: accept,
        p_response: response
      });
      if (result?.error) throw result.error;
      status.textContent = accept
        ? "So‘rov qabul qilindi. Endi o‘quvchiga 2–3 ta bo‘sh vaqt taklifini yuboring."
        : "So‘rov rad etildi. O‘quvchi bu darsga keyin qayta so‘rov yuborishi mumkin.";
      await load();
    } catch (_) {
      status.textContent = "Javob saqlanmadi. So‘rov holati o‘zgarmagan bo‘lishi mumkin; qayta yuklab tekshiring.";
      actionButtons.forEach((item, index) => {
        item.disabled = false;
        item.textContent = originalLabels[index];
      });
    } finally { busy = false; }
  }


  function addSessionPlanEditor(card, sessionId, sessionKind) {
    if (!sessionId || card.querySelector(".education-session-plan-editor")) return;
    const open = make("button", "profile-primary", "Dars rejasi va imtihonni sozlash");
    open.type = "button";
    open.style.cssText = "display:block;margin-top:10px";
    const form = make("form", "education-session-plan-editor");
    form.style.cssText = "display:grid;gap:10px;margin-top:12px;padding:14px;border:1px solid rgba(150,103,255,.25);border-radius:12px;background:rgba(150,103,255,.045)";
    form.hidden = true;
    const field = (labelText, tag, placeholder, maxLength) => {
      const wrap = make("label", "");
      wrap.style.cssText = "display:grid;gap:5px;color:#d9dced;font-size:11px;font-weight:700";
      const label = make("span", "", labelText);
      const input = make(tag, "");
      if (tag === "textarea") input.rows = 3;
      input.maxLength = maxLength;
      input.required = labelText.startsWith("Dars mavzusi");
      input.placeholder = placeholder;
      input.style.cssText = "width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px/1.5 Inter;resize:vertical";
      wrap.append(label, input);
      return {wrap,input};
    };
    const topic = field("Dars mavzusi", "input", "Masalan: Kvadrat tenglamalar", 200);
    const lecture = field("Ma’ruza materiali", "textarea", "Mavzuning asosiy tushunchalari, qoidalari va izohi…", 12000);
    const practical = field("Dars rejasi va amaliy topshiriqlar", "textarea", "1. Kirish va asosiy tushunchalar\n2. Mavzuni bosqichma-bosqich tushuntirish\n3. Misollar va mashqlar\n4. Mustahkamlash…", 8000);
    const typeWrap = make("label", "");
    typeWrap.style.cssText = "display:grid;gap:5px;color:#d9dced;font-size:11px;font-weight:700";
    typeWrap.append(make("span", "", "Majburiy imtihon turi"));
    const type = make("select", "");
    [["test","Test"],["written","Yozma imtihon"],["oral","Og‘zaki imtihon"]].forEach(([value,label]) => {
      const option = make("option", "", label); option.value = value; type.append(option);
    });
    type.style.cssText = "width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px Inter";
    typeWrap.append(type);
    const questions = field("Ustoz tuzgan imtihon savollari", "textarea", "Har qatorda bitta savol. Test: Savol | A | B | C | D | to‘g‘ri variant raqami (1–4)\nYozma/og‘zaki: Savol | kutiladigan javob va baholash mezoni", 12000);
    questions.input.rows = 8;
    const instructions = field("Baholash bo‘yicha qo‘shimcha ko‘rsatma", "textarea", "Javoblarni tekshirishda e’tibor beriladigan jihatlar…", 4000);
    const passWrap = make("label", "");
    passWrap.style.cssText = "display:grid;gap:5px;color:#d9dced;font-size:11px;font-weight:700";
    passWrap.append(make("span", "", "O‘tish bali (40–100)"));
    const pass = make("input", "");
    pass.type = "number"; pass.min = "40"; pass.max = "100"; pass.step = "1"; pass.value = "60"; pass.required = true;
    pass.style.cssText = type.style.cssText;
    passWrap.append(pass);
    const note = make("p", "subject-hint", "Imtihon savollarini ustozning o‘zi kiritadi (3–10 ta). AI savol tuzmaydi; faqat yozma/og‘zaki javoblarni ustoz mezoni bo‘yicha baholashga yordam beradi. Ma’ruza matni ixtiyoriy.");
    note.setAttribute("aria-live", "polite");
    const save = make("button", "profile-primary", "Dars rejasini saqlash");
    save.type = "submit";
    const actions = make("div", "profile-actions");
    actions.append(save);
    form.append(topic.wrap, lecture.wrap, practical.wrap, typeWrap, questions.wrap, instructions.wrap, passWrap, note, actions);
    open.addEventListener("click", async () => {
      form.hidden = !form.hidden;
      if (form.dataset.loaded === "true" || form.hidden) return;
      open.disabled = true; note.textContent = "Saqlangan dars rejasi yuklanmoqda…";
      try {
        const result = await client.rpc("idea_lab_get_teacher_education_session_plan", {p_session_id:sessionId});
        if (result?.error) throw result.error;
        const plan = result.data;
        if (plan) {
          topic.input.value = plan.topic || "";
          lecture.input.value = plan.lecture_material || "";
          practical.input.value = plan.practical_tasks || "";
          type.value = plan.assessment_type || "test";
          instructions.input.value = plan.assessment_instructions || "";
          const savedQuestions = Array.isArray(plan.assessment_questions) ? plan.assessment_questions : [];
          questions.input.value = savedQuestions.map((q) => type.value === "test"
            ? [q.question, ...(q.options || []), Number(q.correct_index) + 1].join(" | ")
            : [q.question, q.expected_answer || q.criteria || ""].join(" | ")).join("\n");
          pass.value = String(plan.pass_score || 60);
          note.textContent = "Oldin saqlangan reja yuklandi. O‘zgartirsangiz, shu dars uchun yangilanadi.";
        } else {
          note.textContent = "Bu dars uchun reja hali kiritilmagan. Mavzu va imtihon turini belgilang.";
        }
        form.dataset.loaded = "true";
      } catch (_) {
        note.textContent = "Dars rejasini yuklab bo‘lmadi. Qayta ochib urinib ko‘ring.";
      } finally { open.disabled = false; }
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (save.disabled) return;
      if (!topic.input.value.trim() || Number(pass.value) < 40 || Number(pass.value) > 100) {
        note.textContent = "Dars mavzusi va o‘tish balini tekshiring."; return;
      }
      const questionLines = questions.input.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (questionLines.length < 3 || questionLines.length > 10) {
        note.textContent = "Kamida 3 ta, ko‘pi bilan 10 ta imtihon savoli kiriting."; return;
      }
      const authoredQuestions = [];
      for (let index = 0; index < questionLines.length; index += 1) {
        const parts = questionLines[index].split("|").map((part) => part.trim());
        if (type.value === "test") {
          const correct = Number(parts[5]);
          if (parts.length !== 6 || parts[0].length < 8 || parts[0].length > 700 || parts.slice(1,5).some((v) => !v || v.length > 300) || !Number.isInteger(correct) || correct < 1 || correct > 4) {
            note.textContent = (index + 1) + "-test savoli xato. 6 qism kiriting va to‘g‘ri variant raqamini 1–4 oralig‘ida belgilang."; return;
          }
          authoredQuestions.push({id:"q"+(index+1),question:parts[0],options:parts.slice(1,5),correct_index:correct-1,explanation:""});
        } else {
          if (parts.length < 2 || parts[0].length < 8 || parts[0].length > 700 || parts.slice(1).join(" | ").length < 2 || parts.slice(1).join(" | ").length > 1200) {
            note.textContent = (index + 1) + "-savolda savol va javob mezonini | belgisi bilan ajrating."; return;
          }
          const criterion = parts.slice(1).join(" | ");
          authoredQuestions.push({id:"q"+(index+1),question:parts[0],expected_answer:criterion,criteria:criterion});
        }
      }
      save.disabled = true; save.textContent = "Saqlanmoqda…"; note.textContent = "Ustoz yozgan savollar serverga saqlanmoqda…";
      try {
        const result = await client.rpc("idea_lab_save_education_session_plan", {
          p_session_id:sessionId, p_session_kind:sessionKind, p_topic:topic.input.value.trim(),
          p_lecture_material:lecture.input.value.trim(), p_practical_tasks:practical.input.value.trim(),
          p_assessment_type:type.value, p_assessment_instructions:instructions.input.value.trim(),
          p_pass_score:Number(pass.value), p_assessment_questions:authoredQuestions
        });
        if (result?.error) throw result.error;
        form.dataset.loaded = "true";
        note.textContent = "Dars rejasi va ustoz tuzgan " + authoredQuestions.length + " ta imtihon savoli saqlandi.";
        status.textContent = "Dars rejasi yangilandi.";
      } catch (_) {
        note.textContent = "Saqlash amalga oshmadi. Dars jadvali va server ruxsatlarini tekshirib qayta urinib ko‘ring.";
      } finally { save.disabled = false; save.textContent = "Dars rejasini saqlash"; }
    });
    card.append(open, form);
  }

  function addAssessmentResultsPanel(card, sessionId) {
    if (!sessionId || card.querySelector(".education-assessment-results")) return;
    const wrap = make("section", "education-assessment-results");
    wrap.style.cssText = "display:grid;gap:10px;margin-top:12px;padding:14px;border:1px solid rgba(150,103,255,.22);border-radius:12px;background:rgba(12,17,33,.72)";
    const toggle = make("button", "profile-secondary", "O‘quvchilar imtihon natijalari");
    toggle.type = "button";
    toggle.style.marginTop = "0";
    const body = make("div", "");
    body.hidden = true;
    const message = make("p", "subject-hint", "Natijalar hali yuklanmagan.");
    const rows = make("div", "");
    rows.style.cssText = "display:grid;gap:10px";
    body.append(message, rows);
    toggle.addEventListener("click", async () => {
      body.hidden = !body.hidden;
      if (body.hidden || wrap.dataset.loaded === "true") return;
      toggle.disabled = true;
      message.textContent = "Imtihon natijalari yuklanmoqda…";
      try {
        const result = await client.rpc("idea_lab_list_teacher_education_assessment_results", {p_session_id:sessionId});
        if (result?.error) throw result.error;
        const attempts = Array.isArray(result.data) ? result.data : [];
        rows.replaceChildren();
        if (!attempts.length) message.textContent = "Hozircha topshirilgan imtihon yo‘q.";
        else {
          message.textContent = attempts.length + " ta topshirilgan imtihon.";
          attempts.forEach((attempt) => {
            const item = make("article", "intro-moderation-card");
            item.style.cssText = "display:grid;gap:8px;padding:12px;border:1px solid var(--line);border-radius:10px";
            const score = attempt.teacher_score ?? attempt.score;
            item.append(make("strong", "", (attempt.learner_name || "O‘quvchi") + " · " + (attempt.attempt_no || 1) + "-urinish"));
            item.append(make("p", "", "AI bahosi: " + (attempt.score == null ? "—" : attempt.score + "/100") +
              (attempt.teacher_score == null ? "" : " · Ustoz bahosi: " + attempt.teacher_score + "/100")));
            item.append(make("p", "", "Holat: " + (attempt.status === "needs_review" ? "Ustoz tekshiruvi kerak" : attempt.status === "completed" ? "Yakunlangan" : "Qayta tayyorlanish kerak")));
            const questions = Array.isArray(attempt.question_set) ? attempt.question_set : [];
            const answers = Array.isArray(attempt.answers) ? attempt.answers : [];
            const answerMap = new Map(answers.map((answer) => [String(answer.question_id), answer]));
            const detail = make("details", "");
            detail.append(make("summary", "", "Savollar va o‘quvchi javoblarini ko‘rish"));
            questions.forEach((question, index) => {
              const answer = answerMap.get(String(question.id)) || {};
              detail.append(make("p", "", (index + 1) + ". " + question.question));
              if (attempt.assessment_type === "test") {
                const selected = Number.isInteger(answer.answer_index) ? question.options?.[answer.answer_index] : "Javob berilmagan";
                const correct = question.options?.[question.correct_index] || "—";
                detail.append(make("p", "", "O‘quvchi javobi: " + selected + " · To‘g‘ri javob: " + correct));
                if (question.explanation) detail.append(make("small", "", "Izoh: " + question.explanation));
              } else {
                detail.append(make("p", "", "O‘quvchi javobi: " + (answer.answer || "Javob yo‘q")));
                detail.append(make("p", "", "Ustoz mezoni: " + (question.expected_answer || question.criteria || "—")));
              }
            });
            if (attempt.feedback) detail.append(make("p", "subject-hint", "AI izohi: " + attempt.feedback));
            item.append(detail);
            const review = make("form", "");
            review.style.cssText = "display:grid;gap:7px;padding-top:8px;border-top:1px solid var(--line)";
            const scoreLabel = make("label", "");
            scoreLabel.append(make("span", "", "Ustoz tasdiqlaydigan yakuniy ball (0–100)"));
            const scoreInput = make("input", "");
            scoreInput.type = "number"; scoreInput.min = "0"; scoreInput.max = "100"; scoreInput.step = "1";
            scoreInput.required = true; scoreInput.value = score == null ? "0" : String(Math.round(Number(score)));
            scoreInput.style.cssText = "width:100%;min-height:40px;padding:9px;border:1px solid var(--line);border-radius:9px;background:#0c1121;color:var(--text)";
            scoreLabel.append(scoreInput);
            const feedbackLabel = make("label", "");
            feedbackLabel.append(make("span", "", "Ustoz izohi (ixtiyoriy)"));
            const feedbackInput = make("textarea", "");
            feedbackInput.rows = 2; feedbackInput.maxLength = 3000;
            feedbackInput.value = attempt.teacher_feedback || "";
            feedbackInput.placeholder = "O‘quvchiga tavsiya yoki qo‘shimcha izoh…";
            feedbackInput.style.cssText = scoreInput.style.cssText + ";resize:vertical";
            feedbackLabel.append(feedbackInput);
            const save = make("button", "profile-primary", attempt.reviewed_at ? "Bahoni yangilash" : "Bahoni tasdiqlash");
            save.type = "submit";
            const resultNote = make("p", "subject-hint", attempt.reviewed_at ? "Ustoz tomonidan ko‘rib chiqilgan." : "AI bahosi dastlabki natija; ustoz yakuniy ballni tasdiqlashi mumkin.");
            review.append(scoreLabel, feedbackLabel, save, resultNote);
            review.addEventListener("submit", async (event) => {
              event.preventDefault();
              const value = Number(scoreInput.value);
              if (!Number.isInteger(value) || value < 0 || value > 100) { resultNote.textContent = "Ball 0–100 oralig‘ida butun son bo‘lishi kerak."; return; }
              save.disabled = true; save.textContent = "Saqlanmoqda…";
              try {
                const saved = await client.rpc("idea_lab_teacher_review_education_assessment", {
                  p_attempt_id:attempt.attempt_id, p_teacher_score:value, p_teacher_feedback:feedbackInput.value.trim()
                });
                if (saved?.error) throw saved.error;
                resultNote.textContent = value >= Number(attempt.pass_score || 60)
                  ? "Yakuniy baho saqlandi. O‘quvchi imtihondan o‘tdi."
                  : "Yakuniy baho saqlandi. O‘quvchiga mavzuni qayta mustahkamlash belgilanadi.";
                save.textContent = "Saqlandi";
                scoreInput.disabled = true; feedbackInput.disabled = true;
              } catch (_) {
                resultNote.textContent = "Bahoni saqlab bo‘lmadi. Qayta urinib ko‘ring.";
                save.disabled = false; save.textContent = "Qayta saqlash";
              }
            });
            item.append(review);
            rows.append(item);
          });
        }
        wrap.dataset.loaded = "true";
      } catch (_) {
        message.textContent = "Natijalarni yuklab bo‘lmadi. Qayta urinib ko‘ring.";
      } finally { toggle.disabled = false; }
    });
    wrap.append(toggle, body);
    card.append(wrap);
  }

  async function addTeacherLearningPlanReviewPanel(container, learnerUserId) {
    const panel = make("section", "education-learning-plan-reports");
    panel.style.cssText = "display:grid;gap:9px;padding:12px;border:1px solid rgba(169,138,255,.3);border-radius:11px;background:rgba(115,78,190,.06)";
    panel.append(make("strong", "", "Qo‘shimcha dars hisobotlari"));
    const status = make("p", "subject-hint", "O‘quvchi hisobotlari yuklanmoqda…");
    panel.append(status);
    container.append(panel);
    try {
      const result = await client.rpc("idea_lab_list_teacher_individual_learning_plan_reports", {
        p_learner_user_id: learnerUserId
      });
      if (result?.error || !Array.isArray(result?.data)) throw result?.error || new Error("Hisobotlarni yuklab bo‘lmadi.");
      panel.replaceChildren(make("strong", "", "Qo‘shimcha dars hisobotlari"));
      if (!result.data.length) {
        panel.append(make("p", "subject-hint", "Bu o‘quvchiga hali qo‘shimcha reja yuborilmagan."));
        return;
      }
      result.data.forEach(plan => {
        const card = make("article", "");
        card.style.cssText = "display:grid;gap:7px;padding:10px;border:1px solid var(--line);border-radius:9px";
        card.append(make("b", "", plan.title || "Qo‘shimcha mashg‘ulot"));
        card.append(make("small", "subject-hint", "Mavzu: " + (plan.topic || "—")));
        const state = plan.status === "completed" ? "Ustoz tasdiqlagan" :
          plan.status === "submitted" ? "Hisobot tekshiruvda" :
          plan.status === "revision_requested" ? "Tuzatish so‘ralgan" : "O‘quvchi bajarmoqda";
        card.append(make("small", "subject-hint", "Holat: " + state));
        if (plan.learner_submitted_at) card.append(make("small", "subject-hint", "Hisobot yuborilgan: " + formatTime(plan.learner_submitted_at, "Asia/Tashkent")));
        if (plan.reviewed_at) card.append(make("small", "subject-hint", "Oxirgi ko‘rib chiqish: " + formatTime(plan.reviewed_at, "Asia/Tashkent")));
        if (plan.learner_report) {
          const report = make("p", "subject-hint", "O‘quvchi hisoboti: " + plan.learner_report);
          report.style.whiteSpace = "pre-wrap";
          card.append(report);
        } else {
          card.append(make("p", "subject-hint", "O‘quvchi hisoboti hali yuborilmagan."));
        }
        if (plan.teacher_feedback) {
          const feedback = make("p", "subject-hint", "Avvalgi izohingiz: " + plan.teacher_feedback);
          feedback.style.whiteSpace = "pre-wrap";
          card.append(feedback);
        }
        if (plan.status === "submitted") {
          const feedbackField = make("textarea", "form-input");
          feedbackField.rows = 3; feedbackField.maxLength = 1500;
          feedbackField.placeholder = "Natija bo‘yicha izoh yoki tuzatish bo‘yicha aniq ko‘rsatma (kamida 3 belgi)";
          const actions = make("div", "");
          actions.style.cssText = "display:flex;gap:7px;flex-wrap:wrap";
          const approve = make("button", "profile-primary", "Ishni tasdiqlash");
          const revise = make("button", "profile-secondary", "Tuzatish so‘rash");
          [approve, revise].forEach(button => button.type = "button");
          const feedbackStatus = make("small", "subject-hint", "");
          const review = async decision => {
            if (approve.disabled || revise.disabled) return;
            if (feedbackField.value.trim().length < 3) {
              feedbackStatus.textContent = "Ustoz izohini kiriting.";
              return;
            }
            approve.disabled = true; revise.disabled = true;
            feedbackStatus.textContent = "Ko‘rib chiqilmoqda…";
            try {
              const saved = await client.rpc("idea_lab_teacher_review_individual_learning_plan", {
                p_plan_id: plan.id, p_decision: decision, p_feedback: feedbackField.value.trim()
              });
              if (saved?.error) throw saved.error;
              feedbackStatus.textContent = decision === "completed" ?
                "Ish tasdiqlandi. Reja yakunlandi." : "Tuzatish so‘rovi o‘quvchiga yuborildi.";
              approve.remove(); revise.remove(); feedbackField.disabled = true;
            } catch (error) {
              feedbackStatus.textContent = error?.message || "Ko‘rib chiqishni saqlab bo‘lmadi.";
              approve.disabled = false; revise.disabled = false;
            }
          };
          approve.addEventListener("click", () => void review("completed"));
          revise.addEventListener("click", () => void review("revision_requested"));
          actions.append(approve, revise);
          card.append(feedbackField, actions, feedbackStatus);
        }
        panel.append(card);
      });
    } catch (error) {
      status.textContent = error?.message || "Hisobotlarni yuklab bo‘lmadi.";
    }
  }

  function addLearnerHistoryPanel(item, learnerUserId) {
    if (!learnerUserId) return;
    const wrap = make("div", "education-learner-history");
    wrap.style.cssText = "grid-column:1/-1;display:grid;gap:7px;margin-top:5px";
    const toggle = make("button", "profile-secondary", "O‘quvchining barcha darslari tarixi");
    toggle.type = "button"; toggle.style.marginTop = "0";
    const body = make("div", "");
    body.hidden = true;
    body.style.cssText = "display:grid;gap:7px";
    const note = make("p", "subject-hint", "Tarix hali yuklanmagan.");
    body.append(note);
    toggle.addEventListener("click", async () => {
      body.hidden = !body.hidden;
      if (body.hidden || wrap.dataset.loaded === "true") return;
      toggle.disabled = true; note.textContent = "O‘quvchi darslari yuklanmoqda…";
      try {
        const result = await client.rpc("idea_lab_get_teacher_education_learner_history", {
          p_learner_user_id: learnerUserId
        });
        if (result?.error) throw result.error;
        const history = Array.isArray(result.data) ? result.data : [];
        body.replaceChildren();
        if (!history.length) {
          body.append(make("p", "subject-hint", "Hozircha dars tarixi mavjud emas."));
        } else {
          const scores = history.filter(x => x.best_score != null).map(x => Number(x.best_score));
          const average = scores.length ? Math.round(scores.reduce((a,b)=>a+b,0)/scores.length) : null;
          body.append(make("p", "subject-hint", history.length + " ta dars · O‘rtacha eng yaxshi natija: " +
            (average == null ? "—" : average + "/100")));
          const insight = make("section", "education-learner-ai-insight");
          insight.style.cssText = "display:grid;gap:8px;padding:12px;border:1px solid rgba(169,138,255,.35);border-radius:11px;background:rgba(115,78,190,.09)";
          insight.append(make("b", "", "AI o‘zlashtirish tahlili"));
          const insightStatus = make("p", "subject-hint", "Dars natijalari tahlil qilinmoqda…");
          insight.append(insightStatus);
          body.append(insight);
          void addTeacherLearningPlanReviewPanel(body, learnerUserId);
          void (async () => {
            try {
              const response = await client.functions.invoke("education-teacher-learner-insights", {
                body: { p_learner_user_id: learnerUserId }
              });
              if (response?.error || !response?.data) throw response?.error || new Error("AI tahlili olinmadi.");
              const data = response.data;
              insightStatus.textContent = data.summary || "Tahlil tayyor.";
              const addList = (title, values) => {
                if (!Array.isArray(values) || !values.length) return;
                insight.append(make("strong", "", title));
                values.forEach(value => insight.append(make("p", "subject-hint", "• " + value)));
              };
              addList("Kuchli tomonlar", data.strengths);
              addList("E’tibor talab qiladigan mavzular", data.focus_areas);
              insight.append(make("strong", "", "Keyingi dars uchun yo‘nalish"));
              insight.append(make("p", "subject-hint", data.next_lesson_focus || "Dars yo‘nalishini ustoz belgilaydi."));
              if (Array.isArray(data.recommendations) && data.recommendations.length) {
                insight.append(make("strong", "", "Amaliy tavsiyalar"));
                data.recommendations.forEach((item, index) => {
                  insight.append(make("p", "subject-hint", (index + 1) + ". " + item.action +
                    (item.reason ? " — " + item.reason : "")));
                });
              }
              const sourceLesson = history[0];
              if (sourceLesson?.session_id && ["group", "individual"].includes(sourceLesson.session_kind)) {
                const builder = make("div", "");
                builder.style.cssText = "display:grid;gap:8px;margin-top:8px;padding-top:10px;border-top:1px solid var(--line)";
                builder.append(make("strong", "", "Ustoz tasdiqlaydigan qo‘shimcha dars rejasi"));
                builder.append(make("small", "subject-hint", "AI taklifini tahrirlang. Faqat yuborish tugmasini bosganingizdan keyin reja o‘quvchi kabinetida paydo bo‘ladi."));
                const titleField = make("input", "form-input");
                titleField.type = "text"; titleField.maxLength = 160;
                titleField.value = "Qo‘shimcha mashg‘ulot: " + (data.focus_areas?.[0] || sourceLesson.topic || sourceLesson.lesson_title || "Mavzuni mustahkamlash");
                titleField.setAttribute("aria-label", "Reja nomi");
                titleField.placeholder = "Reja nomi";
                const topicField = make("input", "form-input");
                topicField.type = "text"; topicField.maxLength = 180;
                topicField.value = data.focus_areas?.[0] || sourceLesson.topic || sourceLesson.lesson_title || "";
                topicField.setAttribute("aria-label", "Mustahkamlanadigan mavzu");
                topicField.placeholder = "Mustahkamlanadigan mavzu";
                const instructionsField = make("textarea", "form-input");
                instructionsField.rows = 5; instructionsField.maxLength = 3000;
                const suggested = (Array.isArray(data.recommendations) ? data.recommendations : [])
                  .map((x, i) => (i + 1) + ". " + x.action + (x.reason ? " — " + x.reason : "")).join("\n");
                instructionsField.value = [data.next_lesson_focus || "", suggested].filter(Boolean).join("\n\n").slice(0, 3000);
                instructionsField.setAttribute("aria-label", "Qo‘shimcha dars ko‘rsatmalari");
                instructionsField.placeholder = "O‘quvchi bajarishi kerak bo‘lgan ishlar va tushuntirishlar";
                const send = make("button", "profile-primary", "Tasdiqlash va o‘quvchiga yuborish");
                send.type = "button";
                const saveStatus = make("p", "subject-hint", "");
                saveStatus.setAttribute("aria-live", "polite");
                send.addEventListener("click", async () => {
                  if (send.disabled) return;
                  if (titleField.value.trim().length < 3 || topicField.value.trim().length < 2 || instructionsField.value.trim().length < 10) {
                    saveStatus.textContent = "Reja nomi, mavzu va ko‘rsatmalarni to‘liq kiriting.";
                    return;
                  }
                  send.disabled = true; send.textContent = "Saqlanmoqda…"; saveStatus.textContent = "";
                  try {
                    const saved = await client.rpc("idea_lab_teacher_assign_individual_learning_plan", {
                      p_learner_user_id: learnerUserId,
                      p_source_session_id: sourceLesson.session_id,
                      p_source_session_kind: sourceLesson.session_kind,
                      p_title: titleField.value.trim(),
                      p_topic: topicField.value.trim(),
                      p_instructions: instructionsField.value.trim()
                    });
                    if (saved?.error) throw saved.error;
                    saveStatus.textContent = "Reja tasdiqlandi va o‘quvchining kabinetiga yuborildi.";
                    send.textContent = "Reja yuborildi";
                  } catch (error) {
                    saveStatus.textContent = error?.message || "Rejani yuborib bo‘lmadi. Qayta urinib ko‘ring.";
                    send.disabled = false; send.textContent = "Tasdiqlash va o‘quvchiga yuborish";
                  }
                });
                builder.append(titleField, topicField, instructionsField, send, saveStatus);
                insight.append(builder);
              }
            } catch (error) {
              insightStatus.textContent = error?.message || "AI tahlilini yuklab bo‘lmadi.";
            }
          })();
          history.forEach((entry) => {
            const card = make("article", "intro-moderation-card");
            card.style.cssText = "display:grid;gap:4px;padding:10px;border:1px solid var(--line);border-radius:9px";
            const date = entry.starts_at ? formatTime(entry.starts_at, "Asia/Tashkent") : "Sana ko‘rsatilmagan";
            card.append(make("b", "", entry.topic || entry.lesson_title || "Dars"));
            if (entry.teacher_feedback) card.append(make("small", "subject-hint", "Ustoz izohi: " + entry.teacher_feedback));
            card.append(make("small", "subject-hint", date + " · " +
              (entry.session_kind === "group" ? "Guruh darsi" : "Individual dars")));
            card.append(make("small", "subject-hint",
              "Davomat: " + (entry.attendance_status === "present" ? "qatnashgan" : "qayd etilmagan") +
              " · Mustahkamlash: " + (entry.reinforcement_status === "completed" ? "bajarilgan" : "kutilmoqda") +
              " · Imtihon: " + (entry.exam_status === "completed" ? "yakunlangan" :
                entry.exam_status === "needs_review" ? "ustoz tekshiruvida" :
                entry.exam_status === "needs_revision" ? "qayta tayyorlanadi" : "kutilmoqda")));
            card.append(make("strong", "", "Eng yaxshi ball: " +
              (entry.best_score == null ? "—" : Number(entry.best_score).toFixed(0) + "/100") +
              " · Urinishlar: " + (entry.attempt_count || 0) +
              (entry.latest_score == null ? "" : " · Oxirgi ball: " + Number(entry.latest_score).toFixed(0) + "/100")));
            body.append(card);
          });
        }
        wrap.dataset.loaded = "true";
      } catch (_) {
        note.textContent = "Tarixni yuklab bo‘lmadi. O‘quvchi bilan dars aloqasi va server ruxsatlarini tekshiring.";
      } finally { toggle.disabled = false; }
    });
    wrap.append(toggle, body); item.append(wrap);
  }

  async function addIndividualLearnerHistoryPanel(card, sessionId) {
    if (!sessionId || card.querySelector(".education-individual-learner-history-entry")) return;
    const section = make("section", "education-individual-learner-history-entry");
    section.style.cssText = "display:grid;gap:8px;margin-top:12px;padding:12px;border:1px solid rgba(150,103,255,.22);border-radius:12px;background:rgba(12,17,33,.72)";
    const button = make("button", "profile-secondary", "O‘quvchi tarixi va AI tahlilini ochish");
    button.type = "button";
    button.style.marginTop = "0";
    const note = make("p", "subject-hint", "Individual dars o‘quvchisi ma’lumotlari serverdan tekshiriladi.");
    note.setAttribute("aria-live", "polite");
    button.addEventListener("click", async () => {
      if (button.disabled || section.dataset.loaded === "true") return;
      button.disabled = true;
      button.textContent = "O‘quvchi ma’lumotlari olinmoqda…";
      try {
        const result = await client.rpc("idea_lab_get_teacher_education_session_learner", {
          p_session_id: sessionId
        });
        if (result?.error || !result?.data) throw result?.error || new Error("O‘quvchi topilmadi.");
        addLearnerHistoryPanel(card, result.data);
        const historyPanel = Array.from(card.querySelectorAll(".education-learner-history")).pop();
        const historyButton = historyPanel?.querySelector("button");
        if (!historyButton) throw new Error("O‘quvchi tarixi oynasini ochib bo‘lmadi.");
        section.dataset.loaded = "true";
        section.remove();
        historyButton.click();
      } catch (error) {
        note.textContent = error?.message || "O‘quvchi tarixini ochib bo‘lmadi. Qayta urinib ko‘ring.";
        button.disabled = false;
        button.textContent = "Qayta urinish";
      }
    });
    section.append(button, note);
    card.append(section);
  }

  function addGroupRankingPanel(card, sessionId) {
    if (!sessionId || card.querySelector(".education-group-ranking")) return;
    const section = make("section", "education-group-ranking");
    section.style.cssText = "display:grid;gap:10px;margin-top:12px;padding:14px;border:1px solid rgba(150,103,255,.22);border-radius:12px;background:rgba(12,17,33,.72)";
    const button = make("button", "profile-secondary", "Guruh reytingi va rivojlanish jadvali");
    button.type = "button"; button.style.marginTop = "0";
    const note = make("p", "subject-hint", "Reyting o‘quvchilarning yakuniy tasdiqlangan natijalari asosida tuziladi.");
    note.setAttribute("aria-live", "polite");
    const list = make("div", "");
    list.style.cssText = "display:grid;gap:8px";
    list.hidden = true;
    button.addEventListener("click", async () => {
      list.hidden = !list.hidden;
      if (list.hidden || section.dataset.loaded === "true") return;
      button.disabled = true; note.textContent = "Guruh natijalari yuklanmoqda…";
      try {
        const result = await client.rpc("idea_lab_list_teacher_education_group_ranking", {p_session_id:sessionId});
        if (result?.error) throw result.error;
        const rows = Array.isArray(result.data) ? result.data : [];
        list.replaceChildren();
        if (!rows.length) note.textContent = "Guruhga hali o‘quvchi biriktirilmagan.";
        else {
          const passed = rows.filter(x => x.exam_status === "completed").length;
          const pending = rows.filter(x => x.exam_status === "pending" || !x.exam_status).length;
          const avg = rows.filter(x => x.best_score != null).map(x => Number(x.best_score));
          const average = avg.length ? Math.round(avg.reduce((a,b)=>a+b,0)/avg.length) : null;
          note.textContent = rows.length + " nafar o‘quvchi · " + passed + " nafari imtihondan o‘tgan · " +
            pending + " nafari imtihon kutmoqda · O‘rtacha natija: " + (average == null ? "—" : average + "/100");
          rows.forEach((row) => {
            const item = make("article", "intro-moderation-card");
            item.style.cssText = "display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px;border:1px solid var(--line);border-radius:10px";
            const rank = make("strong", "", "#" + row.rank);
            rank.style.cssText = "font-size:14px;color:#c6a5ff;min-width:28px";
            const info = make("div", "");
            info.style.cssText = "display:grid;gap:3px;min-width:0";
            info.append(make("b", "", row.learner_name || "O‘quvchi"));
            const statusText = row.exam_status === "completed" ? "Imtihondan o‘tgan"
              : row.exam_status === "needs_revision" ? "Qayta tayyorlanadi"
              : row.exam_status === "needs_review" ? "Ustoz tekshiruvida"
              : row.exam_status === "in_progress" ? "Imtihon jarayonida" : "Imtihon kutilmoqda";
            const trend = row.score_change == null ? "O‘sish dinamikasi: hali ma’lumot yo‘q"
              : "O‘sish dinamikasi: " + (Number(row.score_change) > 0 ? "+" : "") + Number(row.score_change).toFixed(0) + " ball";
            info.append(make("small", "subject-hint", statusText + " · Davomat: " +
              (row.attendance_status === "present" ? "qatnashgan" : "qayd etilmagan") +
              " · Mustahkamlash: " + (row.reinforcement_status === "completed" ? "bajarilgan" : "kutilmoqda") +
              " · Urinishlar: " + (row.attempt_count || 0) + " · " + trend));
            const score = make("strong", "", row.best_score == null ? "—" : Number(row.best_score).toFixed(0) + "/100");
            score.style.cssText = "font-size:13px;white-space:nowrap";
            item.append(rank, info, score);
            addLearnerHistoryPanel(item, row.learner_user_id);
            list.append(item);
          });
        }
        section.dataset.loaded = "true";
      } catch (_) { note.textContent = "Guruh reytingini yuklab bo‘lmadi. Qayta urinib ko‘ring."; }
      finally { button.disabled = false; }
    });
    section.append(button, note, list); card.append(section);
  }

  async function load() {
    if (!client) return;
    status.textContent = "O‘quvchi so‘rovlari yuklanmoqda…";
    try {
      const result = await client.rpc("idea_lab_list_teacher_education_lesson_requests");
      const requests = result && !result.error && Array.isArray(result.data) ? result.data : [];
      const requestLoadFailed = !result || Boolean(result.error) || !Array.isArray(result.data);
      const groupScheduleResult = await client.rpc("idea_lab_list_teacher_education_lesson_time_proposals");
      const groupScheduleRows = !groupScheduleResult?.error && Array.isArray(groupScheduleResult?.data)
        ? groupScheduleResult.data : [];
      ensureFilters();
      list.replaceChildren();
      if (requestLoadFailed) {
        list.append(make("div", "empty", "Oddiy dars so‘rovlari vaqtincha yuklanmadi. Bepul sinov darslari alohida tekshirilmoqda."));
      }
      requests.forEach((request) => {
        const card = make("article", "intro-moderation-card");
        card.dataset.status = request.status || "unknown";
        card.append(make("b", "", request.lesson_title || "Dars"));
        card.append(make("p", "", "O‘quvchi: " + (request.learner_display_name || "O‘quvchi")));
        card.append(make("p", "", "Holat: " + (labels[request.status] || request.status)));
        if (request.created_at) {
          const created = new Date(request.created_at);
          if (!Number.isNaN(created.getTime())) {
            card.append(make("p", "", "Kelgan vaqt: " + new Intl.DateTimeFormat("uz-UZ", {
              dateStyle: "medium", timeStyle: "short"
            }).format(created)));
          }
        }
        if (request.learner_message) card.append(make("p", "", "O‘quvchi xabari: " + request.learner_message));
        if (request.teacher_response) card.append(make("p", "", "Sizning javobingiz: " + request.teacher_response));
        const proposal = request.schedule_proposal;
        const session = request.scheduled_session;
        const groupOptions = groupScheduleRows.filter((row) => row.request_id === request.request_id);
        const groupSelected = groupOptions.find((row) => row.status === "selected" && row.session_id);
        const groupOpen = groupOptions.filter((row) => row.status === "open" || row.status === "expired");
        const hasFutureGroupOption = groupOpen.some((row) => row.status === "open" && Date.parse(row.starts_at) > Date.now());
        if (groupSelected) {
          card.append(make("p", "teacher-schedule-confirmed", "Guruh darsi vaqti: " + formatTime(groupSelected.starts_at, groupSelected.timezone)));
          const groupJoin = make("a", "profile-primary", "Guruh sinfxonasiga kirish");
          groupJoin.href = "education-classroom.html?sessionId=" + encodeURIComponent(groupSelected.session_id);
          groupJoin.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:42px;margin-top:10px;text-decoration:none";
          card.append(groupJoin);
          addSessionPlanEditor(card, groupSelected.session_id, "group");
          addAssessmentResultsPanel(card, groupSelected.session_id);
          addGroupRankingPanel(card, groupSelected.session_id);
        } else if (groupOpen.length) {
          card.append(make("p", "subject-hint", "Yangi guruh darsi uchun vaqt takliflari yuborilgan:"));
          groupOpen.forEach((option) => {
            card.append(make("small", "", formatTime(option.starts_at, option.timezone) +
              (option.status === "expired" || Date.parse(option.starts_at) <= Date.now() ? " — vaqt o‘tgan" : " — o‘quvchi tanlashi kutilmoqda")));
          });
        }
        const hasFutureOfferedOption = proposal && Array.isArray(proposal.options) && proposal.options.some((option) => {
          const timestamp = Date.parse(option.starts_at);
          return option.status === "offered" && Number.isFinite(timestamp) && timestamp > Date.now();
        });
        const formatTime = (value, timezone) => {
          const date = new Date(value);
          if (Number.isNaN(date.getTime())) return "Sana-vaqt mavjud emas";
          try { return new Intl.DateTimeFormat("uz-UZ", {dateStyle:"full",timeStyle:"short",timeZone:timezone || undefined}).format(date); }
          catch (_) { return date.toLocaleString("uz-UZ"); }
        };
        if (session && session.status === "scheduled") {
          card.append(make("p", "teacher-schedule-confirmed", "Dars jadvali: " + formatTime(session.starts_at, session.timezone) + (session.timezone ? " (" + session.timezone + ")" : "")));
          const cancelSession = make("button", "profile-secondary", "Darsni bekor qilish");
          cancelSession.type = "button";
          cancelSession.addEventListener("click", async () => {
            if (busy || !window.confirm("Rejalashtirilgan darsni bekor qilmoqchimisiz?")) return;
            const reason = window.prompt("Bekor qilish sababini yozing (3–500 belgi):", "");
            if (reason === null) return;
            if (reason.trim().length < 3 || reason.trim().length > 500) {
              status.textContent = "Sabab 3–500 belgi bo‘lishi kerak.";
              return;
            }
            busy = true; cancelSession.disabled = true; cancelSession.textContent = "Bekor qilinmoqda…";
            try {
              const response = await client.rpc("idea_lab_cancel_education_lesson_session", {
                p_session_id: session.session_id, p_reason: reason.trim()
              });
              if (response?.error) throw response.error;
              status.textContent = "Dars bekor qilindi. Yangi vaqt takliflarini yuborishingiz mumkin.";
              await load();
            } catch (_) {
              status.textContent = "Dars bekor qilinmadi. Jadvalni yangilab, qayta urinib ko‘ring.";
              cancelSession.disabled = false; cancelSession.textContent = "Darsni bekor qilish";
            } finally { busy = false; }
          });
          card.append(cancelSession);
          const joinRoom = make("a", "profile-primary", "Jonli xonaga kirish");
          joinRoom.href = "education-classroom.html?sessionId=" + encodeURIComponent(session.session_id);
          joinRoom.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:42px;margin-top:10px;text-decoration:none";
          card.append(joinRoom);
          addSessionPlanEditor(card, session.session_id, "individual");
          addAssessmentResultsPanel(card, session.session_id);
          void addIndividualLearnerHistoryPanel(card, session.session_id);
        } else if (session && session.status === "cancelled") {
          card.append(make("p", "subject-hint", "Oldingi dars bekor qilingan: " + formatTime(session.starts_at, session.timezone)));
          if (session.cancellation_reason) card.append(make("small", "", "Sabab: " + session.cancellation_reason));
        }
        if (proposal && proposal.status === "pending") {
          card.append(make("p", "", hasFutureOfferedOption
            ? "Vaqt takliflari yuborildi. O‘quvchi tanlashi kutilmoqda."
            : "Barcha taklif qilingan vaqtlar o‘tgan. Yangi vaqtlar yuborishingiz mumkin."));
          (Array.isArray(proposal.options) ? proposal.options : []).forEach((option) => {
            const optionDate = new Date(option.starts_at);
            const expired = Number.isNaN(optionDate.getTime()) || optionDate.getTime() <= Date.now();
            const stateLabel = option.status === "selected" ? " — tanlangan"
              : option.status === "not_selected" ? " — tanlanmagan"
                : expired ? " — vaqt o‘tgan" : " — o‘quvchi tanlashi kutilmoqda";
            card.append(make("small", "", formatTime(option.starts_at, proposal.timezone)
              + (proposal.timezone ? " (" + proposal.timezone + ")" : "") + stateLabel));
          });
        }
        if (request.status === "accepted" && !groupSelected && !hasFutureGroupOption
          && (!proposal || proposal.status === "cancelled"
          || (proposal.status === "pending" && !hasFutureOfferedOption))) {
          const propose = make("button", "profile-primary", "Yangi vaqtlarni taklif qilish");
          propose.type = "button";
          propose.addEventListener("click", () => proposeTimes(request, propose));
          card.append(propose);
        }
        if (request.status === "pending") {
          const actions = make("div", "profile-actions");
          const accept = make("button", "profile-primary", "So‘rovni qabul qilish");
          accept.type = "button";
          accept.addEventListener("click", () => decide(request, true, accept));
          const decline = make("button", "profile-primary", "Rad etish");
          decline.type = "button";
          decline.style.marginLeft = "8px";
          decline.addEventListener("click", () => decide(request, false, decline));
          actions.append(accept, decline);
          card.append(actions);
        }
        if (window.IDEALAB_EDUCATION_CHAT?.attach) {
          window.IDEALAB_EDUCATION_CHAT.attach(card, client, {...request, role:"teacher"});
        }
        list.append(card);
      });

      // Free-trial bookings are a separate server-side flow; surface them in this same inbox.
      try {
        const trialsResult = await client.rpc("idea_lab_get_my_education_free_trial_slots");
        if (!trialsResult?.error && Array.isArray(trialsResult?.data)) {
          trialsResult.data.filter((slot) => slot.booking_status === "booked" || slot.booking_status === "expired").forEach((slot) => {
            const card = make("article", "intro-moderation-card");
            card.dataset.status = slot.booking_status === "booked" ? "accepted" : "expired";
            card.append(make("b", "", "Bepul sinov darsi"));
            card.append(make("p", "", "O‘quvchi: " + (slot.learner_display_name || "O‘quvchi")));
            card.append(make("p", "", "Holat: " + (slot.booking_status === "booked" ? "Band qilingan" : "Sinov vaqti o‘tgan")));
            const durationMinutes = slot.ends_at && slot.starts_at
              ? Math.max(0, Math.round((new Date(slot.ends_at).getTime() - new Date(slot.starts_at).getTime()) / 60000))
              : 0;
            card.append(make("p", "", "Dars vaqti: " + formatTime(slot.starts_at, slot.timezone)
              + (slot.timezone ? " (" + slot.timezone + ")" : "")));
            if (durationMinutes > 0) card.append(make("p", "", "Davomiyligi: " + durationMinutes + " daqiqa"));
            if (slot.ends_at) card.append(make("p", "", "Tugash vaqti: " + formatTime(slot.ends_at, slot.timezone)));
            card.append(make("p", "subject-hint", slot.booking_status === "booked" ? "Bepul sinov darsi bandi. Bu yozuv oddiy dars so‘rovlaridan alohida saqlanadi." : "Sinov vaqti yakunlangan; tarixiy yozuv sifatida saqlanadi."));
            if (slot.booking_id && slot.booking_status === "booked") {
              const join = make("a", "profile-primary", "Jonli xonaga kirish");
              join.href = "education-classroom.html?sessionId=" + encodeURIComponent(slot.booking_id);
              join.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:42px;margin-top:10px;text-decoration:none";
              card.append(join);
            }
            list.append(card);
          });
        }
      } catch (_) {
        // Keep standard lesson requests visible even if the trial-booking RPC is unavailable.
      }

      if (!list.children.length) {
        list.append(make("div", "empty", "Hozircha darslaringizga so‘rov kelmagan."));
        status.textContent = "Yangi so‘rovlar yo‘q.";
      }
      applyFilters();
    } catch (_) {
      showError("Server bilan bog‘lanib bo‘lmadi. Qayta urinib ko‘ring.");
    }
  }

  async function init() {
    const auth = window.IDEALAB_AUTH;
    if (!auth || typeof auth.getClient !== "function" || typeof auth.getSession !== "function") {
      showError("Kirish xizmati yuklanmadi. Sahifani yangilang.");
      return;
    }
    try {
      if (!auth.getClient() && typeof auth.configure === "function") {
        const setup = auth.configure(window.IDEALAB_CONFIG, window.supabase);
        if (!setup || !setup.ok) {
          showError("Ta’lim xizmati hozircha ulanmagan. Sahifani yangilang.");
          return;
        }
      }
      const session = await auth.getSession();
      if (!session?.ok || !session.data?.session?.user?.id) {
        showError("So‘rovlarni ko‘rish uchun tizimga kiring.");
        return;
      }
      client = auth.getClient();
      if (!client) {
        showError("Ta’lim xizmati ulanmagan. Sahifani yangilang.");
        return;
      }
      await load();
    } catch (_) { showError("Akkauntni tekshirishda xatolik yuz berdi."); }
  }
  init();
})();
