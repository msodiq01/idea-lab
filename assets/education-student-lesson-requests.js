/* IDEA LAB Education — learner request submission and status history. */
(() => {
  "use strict";
  const status = document.getElementById("student-lesson-requests-status");
  const list = document.getElementById("student-lesson-requests-list");
  const catalogue = document.getElementById("student-lessons-list");
  if (!status || !list || !catalogue) return;

  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const labels = {pending:"Ustoz javobi kutilmoqda",accepted:"Ustoz qabul qildi",declined:"Ustoz rad etdi",withdrawn:"Bekor qilingan"};
  const formatTime = (value, timezone) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Sana-vaqt mavjud emas";
    try { return new Intl.DateTimeFormat("uz-UZ", {dateStyle:"full",timeStyle:"short",timeZone:timezone || undefined}).format(date); }
    catch (_) { return date.toLocaleString("uz-UZ"); }
  };
  let client = null;
  let busy = false;
  let activeByLesson = new Map();
  let filterBar = null;
  let filterSearch = null;
  let filterStatus = null;

  function ensureFilters() {
    if (filterBar || !list.parentElement) return;
    filterBar = make("div", "student-request-filters");
    filterBar.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:9px;margin:0 0 12px";
    filterSearch = make("input", "student-request-search");
    filterSearch.type = "search";
    filterSearch.maxLength = 100;
    filterSearch.placeholder = "Ustoz yoki dars nomi bo‘yicha qidirish…";
    filterSearch.setAttribute("aria-label", "Ustoz yoki dars nomi bo‘yicha qidirish");
    filterSearch.style.cssText = "width:100%;min-height:42px;padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:#0c1121;color:var(--text);font:12px Inter";
    filterStatus = make("select", "student-request-status-filter");
    filterStatus.setAttribute("aria-label", "So‘rov holati bo‘yicha saralash");
    filterStatus.style.cssText = filterSearch.style.cssText;
    [["", "Barcha holatlar"], ["pending", "Javob kutilmoqda"], ["accepted", "Ustoz qabul qilgan"], ["declined", "Ustoz rad etgan"], ["withdrawn", "Bekor qilingan"]].forEach(([value, label]) => {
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
    const cards = Array.from(list.querySelectorAll("article.student-trial-card"));
    list.querySelector(".student-request-filter-empty")?.remove();
    let visible = 0;
    cards.forEach((card) => {
      const matches = (!state || card.dataset.status === state)
        && (!query || card.textContent.toLocaleLowerCase("uz").includes(query));
      card.hidden = !matches;
      if (matches) visible += 1;
    });
    if (cards.length && !visible) {
      list.append(make("div", "empty student-request-filter-empty", "Bu qidiruv bo‘yicha so‘rov topilmadi. Filtrlarni o‘zgartirib ko‘ring."));
    }
    status.textContent = cards.length
      ? visible + " / " + cards.length + " ta so‘rov ko‘rsatilmoqda."
      : status.textContent;
  }

  function syncRequestButtons() {
    catalogue.querySelectorAll("[data-lesson-request]").forEach((button) => {
      const activeStatus = activeByLesson.get(button.dataset.lessonRequest);
      const label = activeStatus === "pending" ? "So‘rov kutilmoqda"
        : activeStatus === "accepted" ? "Ustoz qabul qilgan"
          : "Ustozga so‘rov yuborish";
      if (button.disabled !== Boolean(activeStatus)) button.disabled = Boolean(activeStatus);
      // Avoid replacing an identical text node: the catalogue observer watches child-list changes.
      if (button.textContent !== label) button.textContent = label;
    });
  }

  // The lesson catalogue loads independently; keep newly rendered cards in sync.
  if (typeof MutationObserver !== "undefined") {
    const catalogueObserver = new MutationObserver(syncRequestButtons);
    catalogueObserver.observe(catalogue, {childList:true,subtree:true});
  }

  function error(message) {
    status.textContent = message;
    const retry = make("button", "student-lesson-request-button", "Qayta yuklash");
    retry.type = "button";
    retry.addEventListener("click", load);
    list.replaceChildren(make("div", "empty", message), retry);
  }

  async function load() {
    if (!client) return;
    status.textContent = "So‘rovlar yuklanmoqda…";
    try {
      const result = await client.rpc("idea_lab_list_my_education_lesson_requests");
      const requests = result && !result.error && Array.isArray(result.data) ? result.data : [];
      const requestLoadFailed = !result || Boolean(result.error) || !Array.isArray(result.data);
      const groupScheduleResult = await client.rpc("idea_lab_list_my_education_lesson_time_proposals");
      const groupScheduleRows = !groupScheduleResult?.error && Array.isArray(groupScheduleResult?.data)
        ? groupScheduleResult.data : [];
      ensureFilters();
      activeByLesson = new Map();
      requests.forEach((request) => {
        if (request.status === "pending" || request.status === "accepted") {
          activeByLesson.set(request.lesson_id, request.status);
        }
      });
      syncRequestButtons();
      list.replaceChildren();
      if (requestLoadFailed) {
        list.append(make("div", "empty", "Oddiy dars so‘rovlari vaqtincha yuklanmadi. Bepul sinov darslari alohida tekshirilmoqda."));
      }
      requests.forEach((request) => {
        const card = make("article", "student-trial-card");
        card.dataset.status = request.status || "unknown";
        const info = make("div");
        info.append(make("b", "", request.lesson_title || "Dars"));
        info.append(make("small", "", "Ustoz: " + (request.teacher_display_name || "Ustoz")));
        info.append(make("small", "", labels[request.status] || request.status));
        if (request.created_at) {
          const created = new Date(request.created_at);
          if (!Number.isNaN(created.getTime())) {
            info.append(make("small", "", "Yuborilgan: " + new Intl.DateTimeFormat("uz-UZ", {
              dateStyle: "medium", timeStyle: "short"
            }).format(created)));
          }
        }
        if (request.teacher_response) info.append(make("small", "", "Ustoz javobi: " + request.teacher_response));
        card.append(info);
        const proposal = request.schedule_proposal;
        const session = request.scheduled_session;
        const groupOptions = groupScheduleRows.filter((row) => row.request_id === request.request_id);
        const groupSelected = groupOptions.find((row) => row.status === "selected" && row.session_id);
        const groupOpen = groupOptions.filter((row) => row.status === "open" || row.status === "expired");
        const formatTime = (value, timezone) => {
          const date = new Date(value);
          if (Number.isNaN(date.getTime())) return "Sana-vaqt mavjud emas";
          try { return new Intl.DateTimeFormat("uz-UZ", {dateStyle:"full",timeStyle:"short",timeZone:timezone || undefined}).format(date); }
          catch (_) { return date.toLocaleString("uz-UZ"); }
        };
        if (session && session.status === "scheduled") {
          card.append(make("p", "student-schedule-confirmed", "Dars jadvali: " + formatTime(session.starts_at, session.timezone) + (session.timezone ? " (" + session.timezone + ")" : "")));
          const cancelSession = make("button", "student-lesson-request-button", "Darsni bekor qilish");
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
              status.textContent = "Dars bekor qilindi. Ustoz yangi vaqtlarni taklif qilishi mumkin.";
              await load();
            } catch (_) {
              status.textContent = "Dars bekor qilinmadi. Jadvalni yangilab, qayta urinib ko‘ring.";
              cancelSession.disabled = false; cancelSession.textContent = "Darsni bekor qilish";
            } finally { busy = false; }
          });
          card.append(cancelSession);
          const joinRoom = make("a", "student-lesson-request-button", "Jonli xonaga kirish");
          joinRoom.href = "education-classroom.html?sessionId=" + encodeURIComponent(session.session_id);
          joinRoom.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:38px;margin-top:10px;text-decoration:none";
          card.append(joinRoom);
        } else if (session && session.status === "cancelled") {
          card.append(make("p", "student-lesson-option-expired", "Oldingi dars bekor qilingan: " + formatTime(session.starts_at, session.timezone)));
          if (session.cancellation_reason) card.append(make("small", "", "Sabab: " + session.cancellation_reason));
        }
        if (proposal && proposal.status === "pending") {
          card.append(make("p", "", "Ustoz taklif qilgan vaqtlar — bittasini tanlang:"));
          (Array.isArray(proposal.options) ? proposal.options : []).filter((option) => option.status === "offered").forEach((option) => {
            const optionStart = new Date(option.starts_at);
            const expired = Number.isNaN(optionStart.getTime()) || optionStart.getTime() <= Date.now();
            if (expired) {
              card.append(make("small", "student-lesson-option-expired",
                "Bu vaqt o‘tgan yoki yaroqsiz — tanlab bo‘lmaydi: " +
                formatTime(option.starts_at, proposal.timezone)));
              return;
            }
            const choose = make("button", "student-lesson-request-button", "Tanlash: " + formatTime(option.starts_at, proposal.timezone) + (proposal.timezone ? " (" + proposal.timezone + ")" : ""));
            choose.type = "button";
            choose.setAttribute("data-time-choice", "");
            choose.addEventListener("click", async () => {
              if (busy) return;
              if (optionStart.getTime() <= Date.now()) {
                choose.disabled = true;
                choose.textContent = "Vaqt o‘tgan — tanlab bo‘lmaydi";
                status.textContent = "Bu vaqt boshlanib bo‘lgan. Yaroqli vaqtni tanlang yoki ustozdan yangi taklif so‘rang.";
                return;
              }
              if (!window.confirm("Shu vaqtni tanlab dars jadvalini yaratamizmi?")) return;
              busy = true;
              const choiceButtons = Array.from(card.querySelectorAll("[data-time-choice]"));
              const originalLabels = choiceButtons.map((item) => item.textContent);
              choiceButtons.forEach((item) => { item.disabled = true; });
              choose.textContent = "Jadval yaratilmoqda…";
              try {
                const response = await client.rpc("idea_lab_choose_education_lesson_time", {p_option_id: option.option_id});
                if (response?.error) throw response.error;
                status.textContent = "Tanlangan vaqt tasdiqlandi va dars jadvalga qo‘shildi.";
                await load();
              } catch (_) {
                status.textContent = "Bu vaqt tanlanmadi. Jadvalni yangilab, boshqa vaqtni tekshiring.";
                choiceButtons.forEach((item, index) => {
                  item.disabled = false;
                  item.textContent = originalLabels[index];
                });
              } finally { busy = false; }
            });
            card.append(choose);
          });
        } else if (request.status === "accepted" && !groupOptions.some((row) => row.status === "open" || row.status === "selected")) {
          card.append(make("small", "", "Ustoz bo‘sh vaqtlarini taklif qilishi kutilmoqda."));
        }
        if (groupSelected && !(session && session.status === "scheduled")) {
          card.append(make("p", "student-schedule-confirmed", "Guruh darsi tasdiqlandi: " + formatTime(groupSelected.starts_at, groupSelected.timezone)));
          const groupJoin = make("a", "student-lesson-request-button", "Guruh sinfxonasiga kirish");
          groupJoin.href = "education-classroom.html?sessionId=" + encodeURIComponent(groupSelected.session_id);
          groupJoin.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:38px;margin-top:10px;text-decoration:none";
          card.append(groupJoin);
        }
        groupOpen.forEach((option) => {
          const optionStart = new Date(option.starts_at);
          const expired = option.status === "expired" || Number.isNaN(optionStart.getTime()) || optionStart.getTime() <= Date.now();
          if (expired) {
            card.append(make("small", "student-lesson-option-expired", "Guruh darsi uchun vaqt o‘tgan: " + formatTime(option.starts_at, option.timezone)));
            return;
          }
          const chooseGroup = make("button", "student-lesson-request-button",
            "Guruh vaqtini tanlash: " + formatTime(option.starts_at, option.timezone));
          chooseGroup.type = "button";
          chooseGroup.setAttribute("data-time-choice", "");
          chooseGroup.addEventListener("click", async () => {
            if (busy || optionStart.getTime() <= Date.now()) return;
            if (!window.confirm("Shu guruh darsi vaqtini tanlaysizmi?")) return;
            busy = true;
            const choiceButtons = Array.from(card.querySelectorAll("[data-time-choice]"));
            const originalLabels = choiceButtons.map((item) => item.textContent);
            choiceButtons.forEach((item) => { item.disabled = true; });
            chooseGroup.textContent = "Guruh joyi tasdiqlanmoqda…";
            try {
              const response = await client.rpc("idea_lab_select_education_lesson_time_proposal", {
                p_proposal_id: option.proposal_id
              });
              if (response?.error) throw response.error;
              status.textContent = "Guruh darsiga joyingiz tasdiqlandi.";
              await load();
            } catch (_) {
              status.textContent = "Guruh darsiga joy band qilinmadi. Boshqa vaqtni tanlab ko‘ring.";
              choiceButtons.forEach((item, index) => {
                item.disabled = false;
                item.textContent = originalLabels[index];
              });
            } finally { busy = false; }
          });
          card.append(chooseGroup);
        });
        if (request.status === "pending") {
          const withdraw = make("button", "", "So‘rovni bekor qilish");
          withdraw.type = "button";
          withdraw.addEventListener("click", async () => {
            if (busy || !window.confirm("So‘rovni bekor qilmoqchimisiz?")) return;
            busy = true;
            withdraw.disabled = true;
            withdraw.textContent = "Bekor qilinmoqda…";
            try {
              const response = await client.rpc("idea_lab_withdraw_my_education_lesson_request", {
                p_request_id: request.request_id
              });
              if (response?.error) throw response.error;
              await load();
            } catch (_) {
              status.textContent = "So‘rov bekor qilinmadi. Internetni tekshirib, qayta urinib ko‘ring.";
              withdraw.disabled = false;
              withdraw.textContent = "So‘rovni bekor qilish";
            } finally { busy = false; }
          });
          card.append(withdraw);
        }
        if (window.IDEALAB_EDUCATION_CHAT?.attach) {
          window.IDEALAB_EDUCATION_CHAT.attach(card, client, {...request, role:"student"});
        }
        list.append(card);
      });
      // Free-trial bookings share this inbox with ordinary lesson requests.
      try {
        const trialsResult = await client.rpc("idea_lab_get_my_education_free_trial_bookings");
        if (!trialsResult?.error && Array.isArray(trialsResult?.data)) {
          trialsResult.data.forEach((booking) => {
            const card = make("article", "student-trial-card");
            card.dataset.status = booking.status === "booked" ? "accepted"
              : booking.status === "cancelled" ? "withdrawn" : booking.status || "unknown";
            const info = make("div");
            info.append(
              make("b", "", "Bepul sinov darsi"),
              make("small", "", "Ustoz: " + (booking.teacher_name || "O‘qituvchi")),
              make("small", "", formatTime(booking.starts_at, booking.timezone)
                + (booking.timezone ? " (" + booking.timezone + ")" : "")),
              make("small", "", Math.max(0, Math.round((new Date(booking.ends_at).getTime() - new Date(booking.starts_at).getTime()) / 60000)) + " daqiqa · " + (booking.timezone || "Vaqt mintaqasi ko‘rsatilmagan")),
              make("small", "", booking.status === "booked" ? "Band qilingan"
                : booking.status === "cancelled" ? "Bekor qilingan"
                  : booking.status === "completed" ? "Yakunlangan" : booking.status === "expired" ? "Vaqti o‘tgan" : booking.status === "no_show" ? "Qatnashilmagan" : "Holat noma’lum")
            );
            card.append(info);
            if (booking.status === "booked" && booking.booking_id) {
              const join = make("a", "student-lesson-request-button", "Jonli xonaga kirish");
              join.href = "education-classroom.html?sessionId=" + encodeURIComponent(booking.booking_id);
              join.style.cssText = "display:inline-flex;align-items:center;justify-content:center;min-height:38px;margin-top:10px;text-decoration:none";
              card.append(join);
              if (new Date(booking.starts_at).getTime() > Date.now()) {
                const cancel = make("button", "student-lesson-request-button", "Bandni bekor qilish");
                cancel.type = "button";
                cancel.addEventListener("click", async () => {
                  if (busy || !window.confirm("Bepul sinov darsi bandini bekor qilmoqchimisiz?")) return;
                  busy = true; cancel.disabled = true; cancel.textContent = "Bekor qilinmoqda…";
                  try {
                    const response = await client.rpc("idea_lab_cancel_my_education_free_trial_booking", {
                      p_booking_id: booking.booking_id
                    });
                    if (response?.error) throw response.error;
                    status.textContent = "Bepul sinov darsi bandi bekor qilindi.";
                    await load();
                  } catch (_) {
                    status.textContent = "Band bekor qilinmadi. Jadvalni yangilab, qayta urinib ko‘ring.";
                    cancel.disabled = false; cancel.textContent = "Bandni bekor qilish";
                  } finally { busy = false; }
                });
                card.append(cancel);
              }
            }
            list.append(card);
          });
        } else if (trialsResult?.error) {
          status.textContent = "Oddiy dars so‘rovlari ko‘rsatildi, ammo sinov darslari vaqtincha yuklanmadi.";
        }
      } catch (_) {
        status.textContent = "Oddiy dars so‘rovlari ko‘rsatildi, ammo sinov darslari vaqtincha yuklanmadi.";
      }

      if (!list.querySelector("article.student-trial-card")) {
        list.append(make("div", "empty", "Hozircha dars yoki sinov darsi so‘rovlari yo‘q."));
        status.textContent = "Hozircha so‘rov yuborilmagan.";
      } else {
        status.textContent = list.querySelectorAll("article.student-trial-card").length + " ta dars so‘rovi va sinov darsi yozuvi.";
      }
      applyFilters();
    } catch (_) {
      error("Server bilan bog‘lanib bo‘lmadi. Qayta urinib ko‘ring.");
    }
  }

  catalogue.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-lesson-request]");
    if (!button || busy) return;
    if (!client) {
      status.textContent = "Kirish tekshirilmoqda. Birozdan keyin qayta urinib ko‘ring.";
      return;
    }
    const lessonId = button.dataset.lessonRequest;
    if (!lessonId) return;
    if (!window.confirm("Ustozga dars bo‘yicha so‘rov yuborasizmi? Bu amal joy band qilmaydi va pul yechmaydi.")) return;
    const learnerMessage = window.prompt("Ustozga qisqa xabar qoldiring (ixtiyoriy, 600 belgigacha):", "");
    if (learnerMessage === null) return;
    if (learnerMessage.length > 600) {
      status.textContent = "Xabar 600 belgidan oshmasligi kerak.";
      return;
    }
    busy = true;
    button.disabled = true;
    button.textContent = "Yuborilmoqda…";
    try {
      const response = await client.rpc("idea_lab_submit_education_lesson_request", {
        p_lesson_id: lessonId,
        p_message: learnerMessage
      });
      if (response?.error) throw response.error;
      button.textContent = "So‘rov yuborildi";
      status.textContent = "So‘rov ustozga yuborildi. Javobni shu kabinetda kuzatishingiz mumkin.";
      await load();
    } catch (err) {
      const message = String(err?.message || "");
      status.textContent = message.toLowerCase().includes("active request")
        ? "Bu dars bo‘yicha faol so‘rovingiz allaqachon mavjud."
        : message.toLowerCase().includes("student profile")
          ? "Avval o‘quvchi profilingizni to‘ldiring."
          : "So‘rov yuborilmadi. Profil va internet aloqasini tekshirib, qayta urinib ko‘ring.";
      button.disabled = false;
      button.textContent = "Ustozga so‘rov yuborish";
    } finally { busy = false; }
  });

  async function init() {
    const auth = window.IDEALAB_AUTH;
    if (!auth || typeof auth.getClient !== "function" || typeof auth.getSession !== "function") {
      error("Kirish xizmati yuklanmadi. Sahifani yangilang.");
      return;
    }
    try {
      if (!auth.getClient() && typeof auth.configure === "function") {
        const setup = auth.configure(window.IDEALAB_CONFIG, window.supabase);
        if (!setup || !setup.ok) {
          error("Ta’lim xizmati hozircha ulanmagan. Sahifani yangilang.");
          return;
        }
      }
      const session = await auth.getSession();
      if (!session?.ok || !session.data?.session?.user?.id) {
        error("So‘rov yuborish uchun tizimga kiring.");
        return;
      }
      client = auth.getClient();
      if (!client) {
        error("Ta’lim xizmati ulanmagan. Sahifani yangilang.");
        return;
      }
      await load();
    } catch (_) { error("Akkauntni tekshirishda xatolik yuz berdi."); }
  }
  init();
})();
