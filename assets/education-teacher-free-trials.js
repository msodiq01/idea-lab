/* IDEA LAB Education — teacher-owned free live trial slots. */
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const form = byId("free-trial-form");
  const startInput = byId("free-trial-start");
  const durationInput = byId("free-trial-duration");
  const timezoneInput = byId("free-trial-timezone");
  const createButton = byId("free-trial-create");
  const status = byId("free-trial-status");
  const list = byId("free-trial-slots");
  if (!form || !startInput || !durationInput || !timezoneInput || !createButton || !status || !list) return;

  const timezone = (() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Tashkent"; }
    catch (_) { return "Asia/Tashkent"; }
  })();
  timezoneInput.value = timezone;

  const localInputValue = (date) => {
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };
  const minDate = new Date(Date.now() + 30 * 60 * 1000);
  startInput.min = localInputValue(minDate);

  const setStatus = (message) => { status.textContent = message; };
  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined) el.textContent = String(value);
    return el;
  };

  const formatSlot = (slot) => {
    const date = new Date(slot.starts_at);
    if (Number.isNaN(date.getTime())) return "Sana ma’lum emas";
    try {
      return new Intl.DateTimeFormat("uz-UZ", {
        dateStyle: "medium", timeStyle: "short", timeZone: slot.timezone
      }).format(date);
    } catch (_) {
      return date.toLocaleString("uz-UZ");
    }
  };

  async function waitForTeacherAuth() {
    if (window.IDEALAB_TEACHER_AUTH_READY) return true;
    if (window.IDEALAB_TEACHER_AUTH_FAILED) return false;
    await new Promise((resolve) => {
      window.addEventListener("idea:teacher-auth-ready", resolve, { once: true });
    });
    return Boolean(window.IDEALAB_TEACHER_AUTH_READY);
  }

  function getClient() {
    return window.IDEALAB_AUTH && window.IDEALAB_AUTH.getClient
      ? window.IDEALAB_AUTH.getClient()
      : null;
  }

  function renderSlots(slots) {
    list.replaceChildren();
    if (!slots.length) {
      list.append(node("div", "empty", "Hozircha yaqin sanalar uchun sinov darsi vaqti ochilmagan."));
      return;
    }
    slots.forEach((slot) => {
      const card = node("article", "free-trial-slot");
      const info = node("div");
      info.append(
        node("b", "", formatSlot(slot)),
        node("small", "", (Number(slot.duration_minutes || 0) || 0) + " daqiqa · " + (slot.timezone || "Vaqt mintaqasi ko‘rsatilmagan"))
      );
      const stateLabels = { open: "Ochiq", booked: "Band qilingan", cancelled: "Bekor qilingan", completed: "Yakunlangan" };
      const state = node("span", "free-trial-state", stateLabels[slot.status] || "Holat noma’lum");
      card.append(info, state);
      if (slot.booking_status === "booked" || slot.booking_status === "expired") {
        card.append(node("p", "subject-hint", "Band qilgan o‘quvchi: " + (slot.learner_display_name || "O‘quvchi")));
        card.append(node("p", "subject-hint", slot.booking_status === "booked" ? "Bu band o‘quvchi so‘rovi sifatida qabul qilindi." : "Sinov vaqti o‘tgan; yozuv tarixda saqlanadi."));
      }
      if (slot.status === "open") {
        const cancel = node("button", "", "Vaqtni yopish");
        cancel.type = "button";
        cancel.addEventListener("click", async () => {
          const client = getClient();
          if (!client) { setStatus("Akkaunt xizmati mavjud emas. Sahifani yangilang."); return; }
          cancel.disabled = true;
          setStatus("Vaqt yopilmoqda…");
          try {
            const result = await client.rpc("idea_lab_cancel_my_education_free_trial_slot", {
              p_slot_id: slot.slot_id
            });
            if (result.error) {
              cancel.disabled = false;
              setStatus("Vaqtni yopib bo‘lmadi. Bu vaqt band qilingan yoki allaqachon yopilgan bo‘lishi mumkin.");
              return;
            }
            setStatus("Sinov darsi vaqti yopildi.");
            await loadSlots();
          } catch (_) {
            cancel.disabled = false;
            setStatus("Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.");
          }
        });
        card.append(cancel);
      }
      if (slot.booking_status === "booked" && slot.booking_id) {
        const join = node("a", "student-lesson-request-button", "Jonli xonaga kirish");
        join.href = "education-classroom.html?sessionId=" + encodeURIComponent(slot.booking_id);
        join.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:38px;margin-top:10px;text-decoration:none";
        card.append(join);
      }
      list.append(card);
    });
  }

  function showSlotsLoadError(message) {
    const retry = node("button", "free-trial-retry", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      setStatus("Jadval qayta yuklanmoqda…");
      loadSlots();
    });
    list.replaceChildren(node("div", "empty", message), retry);
  }

  async function loadSlots() {
    const client = getClient();
    if (!client) {
      list.replaceChildren(node("div", "empty", "Akkaunt xizmati ulanmagan."));
      return;
    }
    try {
      const result = await client.rpc("idea_lab_get_my_education_free_trial_slots");
      if (result.error) {
        showSlotsLoadError("Jadval serverdan yuklanmadi. Qayta urinib ko‘ring.");
        setStatus("Sinov darslari jadvalini olishda xatolik yuz berdi.");
        return;
      }
      renderSlots(Array.isArray(result.data) ? result.data : []);
      setStatus("Sinov darslari jadvali server bilan sinxronlandi.");
    } catch (_) {
      showSlotsLoadError("Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.");
      setStatus("Sinov darslari jadvalini yuklashda tarmoq xatosi yuz berdi.");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!await waitForTeacherAuth()) {
      setStatus("O‘qituvchi akkauntini tasdiqlab bo‘lmadi. Qayta kiring.");
      return;
    }
    const client = getClient();
    if (!client) {
      setStatus("Akkaunt xizmati ulanmagan. Sahifani yangilang.");
      return;
    }
    const localDate = new Date(startInput.value);
    if (!startInput.value || Number.isNaN(localDate.getTime())) {
      setStatus("Sinov darsi uchun to‘g‘ri sana va vaqtni tanlang.");
      startInput.focus();
      return;
    }
    if (localDate.getTime() < Date.now() + 30 * 60 * 1000) {
      setStatus("Sinov darsi kamida 30 daqiqadan keyin boshlanishi kerak.");
      startInput.focus();
      return;
    }

    createButton.disabled = true;
    setStatus("Sinov darsi vaqti serverga saqlanmoqda…");
    try {
      const result = await client.rpc("idea_lab_create_my_education_free_trial_slot", {
        p_starts_at: localDate.toISOString(),
        p_duration_minutes: Number(durationInput.value),
        p_timezone: timezone
      });
      if (result.error) {
        const message = String(result.error.message || "");
        if (message.includes("overlaps")) setStatus("Bu vaqt boshqa jadvalingiz bilan ustma-ust tushmoqda.");
        else if (message.includes("identity verification is required")) setStatus("Shaxsingiz hali tasdiqlanmagan. Shaxsni tasdiqlash bosqichini yakunlang; darsingiz e’lon qilingan holatda qoladi.");
        else if (message.includes("public profile has not been submitted")) setStatus("Ommaviy o‘qituvchi profilingiz hali yuborilmagan. «Ommaviy profil» bo‘limida ma’lumotlarni to‘ldirib yuboring.");
        else if (message.includes("public profile is not approved and published")) setStatus("Ommaviy profilingiz hali nashr qilinmagan. Shaxs tasdig‘i, rozilik va kamida bitta e’lon qilingan dars talablarini tekshiring.");
        else if (message.includes("published lesson is required")) setStatus("Sinov vaqtini ochish uchun kamida bitta e’lon qilingan dars kerak. «Darslarim» bo‘limidagi dars holatini tekshiring.");
        else setStatus("Vaqtni ochib bo‘lmadi. Sana, davomiylik va profil holatini tekshiring.");
        return;
      }
      form.reset();
      timezoneInput.value = timezone;
      startInput.min = localInputValue(new Date(Date.now() + 30 * 60 * 1000));
      setStatus("Bepul sinov darsi vaqti ochildi. Endi o‘quvchilar uni band qilishi mumkin.");
      await loadSlots();
    } catch (_) {
      setStatus("Server bilan bog‘lanishda xatolik yuz berdi. Qayta urinib ko‘ring.");
    } finally {
      createButton.disabled = false;
    }
  });

  async function init() {
    if (!await waitForTeacherAuth()) {
      setStatus("O‘qituvchi akkaunti bilan kirish talab qilinadi.");
      list.replaceChildren(node("div", "empty", "Sinov darslari jadvalini boshqarish uchun o‘qituvchi kabinetiga kiring."));
      return;
    }
    await loadSlots();
  }

  init();
})();
