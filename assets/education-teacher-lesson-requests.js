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
  let client = null;
  let busy = false;

  function showError(message) {
    status.textContent = message;
    const retry = make("button", "profile-primary", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", load);
    list.replaceChildren(make("div", "empty", message), retry);
  }

  async function decide(request, accept) {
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
    try {
      const result = await client.rpc("idea_lab_decide_education_lesson_request", {
        p_request_id: request.request_id,
        p_accept: accept,
        p_response: response
      });
      if (result?.error) throw result.error;
      status.textContent = accept
        ? "So‘rov qabul qilindi. Endi jadvalni alohida kelishishingiz mumkin."
        : "So‘rov rad etildi. O‘quvchi bu darsga keyin qayta so‘rov yuborishi mumkin.";
      await load();
    } catch (_) {
      status.textContent = "Javob saqlanmadi. So‘rov holati o‘zgarmagan bo‘lishi mumkin; qayta yuklab tekshiring.";
    } finally { busy = false; }
  }

  async function load() {
    if (!client) return;
    status.textContent = "O‘quvchi so‘rovlari yuklanmoqda…";
    try {
      const result = await client.rpc("idea_lab_list_teacher_education_lesson_requests");
      if (!result || result.error || !Array.isArray(result.data)) {
        showError("So‘rovlar yuklanmadi. Ulanishni tekshirib, qayta urinib ko‘ring.");
        return;
      }
      list.replaceChildren();
      if (!result.data.length) {
        list.append(make("div", "empty", "Hozircha darslaringizga so‘rov kelmagan."));
        status.textContent = "Yangi so‘rovlar yo‘q.";
        return;
      }
      result.data.forEach((request) => {
        const card = make("article", "intro-moderation-card");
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
        if (request.status === "pending") {
          const actions = make("div", "profile-actions");
          const accept = make("button", "profile-primary", "So‘rovni qabul qilish");
          accept.type = "button";
          accept.addEventListener("click", () => decide(request, true));
          const decline = make("button", "profile-primary", "Rad etish");
          decline.type = "button";
          decline.style.marginLeft = "8px";
          decline.addEventListener("click", () => decide(request, false));
          actions.append(accept, decline);
          card.append(actions);
        }
        list.append(card);
      });
      status.textContent = result.data.length + " ta so‘rov ko‘rsatilmoqda.";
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
