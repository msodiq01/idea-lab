/* IDEA LAB Education — learner-owned free trial booking history. */
(() => {
  "use strict";

  const status = document.getElementById("student-free-trials-status");
  const list = document.getElementById("student-free-trials-list");
  if (!status || !list) return;

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  const formatDate = (booking) => {
    const date = new Date(booking.starts_at);
    if (Number.isNaN(date.getTime())) return "Sana ma’lum emas";
    try {
      return new Intl.DateTimeFormat("uz-UZ", {
        dateStyle: "full", timeStyle: "short", timeZone: booking.timezone
      }).format(date);
    } catch (_) {
      return date.toLocaleString("uz-UZ");
    }
  };

  const stateLabels = {
    booked: "Band qilingan",
    cancelled: "Bekor qilingan",
    completed: "Yakunlangan",
    no_show: "Qatnashilmagan",
    expired: "Vaqti o‘tgan"
  };

  function showBookingsLoadError(client, message) {
    const retry = node("button", "student-trial-retry", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", () => {
      retry.disabled = true;
      loadBookings(client);
    });
    list.replaceChildren(node("div", "empty", message), retry);
  }

  async function loadBookings(client) {
    status.textContent = "Sinov darslari yuklanmoqda…";
    list.replaceChildren(node("div", "empty", "Ma’lumot yuklanmoqda…"));
    let result;
    try {
      result = await client.rpc("idea_lab_get_my_education_free_trial_bookings");
    } catch (_) {
      status.textContent = "Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
      showBookingsLoadError(client, "Ma’lumot vaqtincha mavjud emas.");
      return;
    }
    if (result.error) {
      status.textContent = "Sinov darslari tarixini yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.";
      showBookingsLoadError(client, "Ma’lumot vaqtincha mavjud emas.");
      return;
    }

    const bookings = Array.isArray(result.data) ? result.data : [];
    list.replaceChildren();
    if (!bookings.length) {
      status.textContent = "Hozircha bepul sinov darsi band qilinmagan.";
      list.append(node("div", "empty", "O‘qituvchilar katalogidan ustoz tanlab, bepul sinov darsiga yozilishingiz mumkin."));
      return;
    }

    status.textContent = bookings.length + " ta sinov darsi yozuvi topildi.";
    bookings.forEach((booking) => {
      const card = node("article", "student-trial-card");
      const info = node("div");
      info.append(
        node("b", "", booking.teacher_name || "O‘qituvchi"),
        node("small", "", formatDate(booking)),
        node("small", "", Number(booking.duration_minutes || 0) + " daqiqa · " + (booking.timezone || "Vaqt mintaqasi ko‘rsatilmagan"))
      );
      const actions = node("div");
      actions.append(node("span", "student-trial-state", stateLabels[booking.status] || "Holat noma’lum"));
      if (booking.status === "booked" && new Date(booking.starts_at).getTime() > Date.now()) {
        const cancel = node("button", "", "Bandni bekor qilish");
        cancel.type = "button";
        cancel.addEventListener("click", async () => {
          cancel.disabled = true;
          status.textContent = "Band bekor qilinmoqda…";
          try {
            const client = window.IDEALAB_AUTH && window.IDEALAB_AUTH.getClient();
            if (!client) throw new Error("Education auth client unavailable");
            const cancelled = await client.rpc(
              "idea_lab_cancel_my_education_free_trial_booking",
              { p_booking_id: booking.booking_id }
            );
            if (cancelled.error) {
              cancel.disabled = false;
              status.textContent = "Bandni bekor qilib bo‘lmadi. Dars boshlangan yoki band holati o‘zgargan bo‘lishi mumkin.";
              return;
            }
            await loadBookings(client);
            status.textContent = "Bepul sinov darsi bandi bekor qilindi.";
          } catch (_) {
            cancel.disabled = false;
            status.textContent = "Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
          }
        });
        actions.append(cancel);
      }
      if (booking.status === "booked" && booking.booking_id) {
        const join = node("a", "student-lesson-request-button", "Jonli xonaga kirish");
        join.href = "education-classroom.html?sessionId=" + encodeURIComponent(booking.booking_id);
        join.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:38px;margin-top:10px;text-decoration:none";
        actions.append(join);
      }
      card.append(info, actions);
      list.append(card);
    });
  }

  async function init() {
    const auth = window.IDEALAB_AUTH;
    if (!auth || typeof auth.getSession !== "function" || typeof auth.getClient !== "function") {
      status.textContent = "Akkaunt xizmati mavjud emas. Sahifani yangilang.";
      list.replaceChildren(node("div", "empty", "Kirish xizmati yuklanmadi."));
      return;
    }
    const sessionResult = await auth.getSession();
    if (!sessionResult.ok) {
      status.textContent = "Akkaunt holatini tekshirib bo‘lmadi.";
      return;
    }
    const session = sessionResult.data && sessionResult.data.session;
    if (!session || !session.user || !session.user.id) {
      window.location.replace("auth.html?next=" + encodeURIComponent("student-cabinet.html"));
      return;
    }
    const client = auth.getClient();
    if (!client) {
      status.textContent = "Ta’lim xizmati ulanmagan. Sahifani yangilang.";
      return;
    }
    await loadBookings(client);
  }

  init().catch(() => {
    status.textContent = "Sinov darslari kabinetini yuklashda xatolik yuz berdi.";
  });
})();
