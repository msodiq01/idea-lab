/* IDEA LAB Education — moderator queue for teacher intro videos. */
(() => {
  "use strict";

  const panel = document.getElementById("teacher-moderation-panel");
  const status = document.getElementById("intro-video-moderation-status");
  const list = document.getElementById("intro-video-moderation-list");
  if (!panel || !status || !list) return;

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  const safeEmbed = (url) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" ||
          !["www.youtube-nocookie.com", "player.vimeo.com"].includes(parsed.hostname)) return null;
      return parsed.toString();
    } catch (_) {
      return null;
    }
  };

  function showRetry(message, retryAction = loadQueue) {
    status.textContent = message;
    const wrap = node("div", "empty");
    const text = node("p", "", "Ulanish tiklangach, qayta urinib ko‘ring.");
    const button = node("button", "profile-primary", "Qayta yuklash");
    button.type = "button";
    button.addEventListener("click", async () => {
      button.disabled = true;
      button.textContent = "Tekshirilmoqda…";
      try {
        await retryAction();
      } catch (_) {
        showRetry("Qayta yuklashda xatolik yuz berdi. Yana bir bor urinib ko‘ring.", retryAction);
      } finally {
        button.disabled = false;
        button.textContent = "Qayta yuklash";
      }
    });
    wrap.append(text, button);
    list.replaceChildren(wrap);
  }

  async function loadQueue() {
    const client = window.IDEALAB_AUTH && window.IDEALAB_AUTH.getClient
      ? window.IDEALAB_AUTH.getClient() : null;
    if (!client) {
      showRetry("Moderator xizmati ulanmagan. Sahifani yangilang yoki qayta urinib ko‘ring.");
      return;
    }
    status.textContent = "Tanishuv videolari tekshiruv navbati yuklanmoqda…";
    let result;
    try {
      result = await client.rpc("idea_lab_list_pending_education_teacher_intro_videos");
    } catch (_) {
      showRetry("Server bilan bog‘lanib bo‘lmadi. Tekshiruv navbatini qayta yuklang.");
      return;
    }
    if (result.error) {
      showRetry("Video tekshiruv navbatini olish muvaffaqiyatsiz. Moderator ruxsati va ulanishni tekshirib, qayta urinib ko‘ring.");
      return;
    }

    const videos = Array.isArray(result.data) ? result.data : [];
    list.replaceChildren();
    if (!videos.length) {
      status.textContent = "Hozircha tekshiruvga yuborilgan tanishuv videosi yo‘q.";
      list.append(node("div", "empty", "Yangi videolar yuborilganda shu yerda paydo bo‘ladi."));
      return;
    }

    videos.forEach((video) => {
      const card = node("article", "intro-moderation-card");
      card.append(
        node("h3", "", video.title || "Tanishuv videosi"),
        node("p", "subject-hint", "O‘qituvchi: " + (video.teacher_name || "Noma’lum")),
        node("p", "subject-hint", (video.provider || "").toUpperCase() + " · " + (video.submitted_at || "Sana ko‘rsatilmagan")),
        node("p", "subject-hint", video.description || "Izoh kiritilmagan.")
      );
      const embedUrl = safeEmbed(video.embed_url);
      if (embedUrl) {
        const frame = document.createElement("iframe");
        frame.src = embedUrl;
        frame.title = video.title || "Tanishuv videosi";
        frame.loading = "lazy";
        frame.referrerPolicy = "strict-origin-when-cross-origin";
        frame.allow = "accelerometer; encrypted-media; picture-in-picture; web-share";
        frame.allowFullscreen = true;
        card.append(frame);
      } else {
        card.append(node("p", "subject-hint", "Video manzili ruxsat etilgan domenlardan emas."));
      }

      const noteWrap = node("div", "profile-field");
      const label = node("label", "", "Rad etish sababi (rad etishda kamida 5 belgi)");
      const note = document.createElement("textarea");
      note.rows = 3;
      note.minLength = 5;
      note.maxLength = 1000;
      note.placeholder = "Nimani tuzatish kerakligini aniq yozing…";
      noteWrap.append(label, note);
      card.append(noteWrap);

      const actions = node("div", "profile-actions");
      const approve = node("button", "profile-primary", "Tasdiqlash");
      approve.type = "button";
      approve.addEventListener("click", async () => {
        approve.disabled = true;
        status.textContent = "Video tasdiqlanmoqda…";
        try {
          const reviewed = await client.rpc("idea_lab_review_education_teacher_intro_video", {
            p_video_id: video.video_id,
            p_decision: "approved",
            p_moderation_note: ""
          });
          if (reviewed.error) {
            approve.disabled = false;
            status.textContent = "Videoni tasdiqlab bo‘lmadi. Moderator ruxsati va holatini tekshiring.";
            return;
          }
          await loadQueue();
        } catch (_) {
          approve.disabled = false;
          status.textContent = "Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
        }
      });

      const reject = node("button", "profile-primary", "Tuzatishga qaytarish");
      reject.type = "button";
      reject.addEventListener("click", async () => {
        if (note.value.trim().length < 5) {
          status.textContent = "Rad etish uchun tushunarli izoh yozing.";
          note.focus();
          return;
        }
        reject.disabled = true;
        status.textContent = "Video qayta ishlashga yuborilmoqda…";
        try {
          const reviewed = await client.rpc("idea_lab_review_education_teacher_intro_video", {
            p_video_id: video.video_id,
            p_decision: "rejected",
            p_moderation_note: note.value.trim()
          });
          if (reviewed.error) {
            reject.disabled = false;
            status.textContent = "Videoni qaytarib bo‘lmadi. Moderator ruxsati va izohni tekshiring.";
            return;
          }
          await loadQueue();
        } catch (_) {
          reject.disabled = false;
          status.textContent = "Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
        }
      });
      actions.append(approve, reject);
      card.append(actions);
      list.append(card);
    });
    status.textContent = videos.length + " ta tanishuv videosi moderator tekshiruvida.";
  }

  async function init() {
    if (!window.IDEALAB_DATA || typeof window.IDEALAB_DATA.isEducationModerator !== "function") {
      panel.hidden = false;
      showRetry("Moderator ruxsatini tekshiruvchi xizmat ulanmagan.", init);
      return;
    }
    let access;
    try {
      access = await window.IDEALAB_DATA.isEducationModerator();
    } catch (_) {
      panel.hidden = false;
      showRetry("Moderator ruxsatini serverdan tekshirib bo‘lmadi.", init);
      return;
    }
    if (!access || !access.ok) {
      panel.hidden = false;
      showRetry("Moderator ruxsatini tekshirishda xatolik yuz berdi.", init);
      return;
    }
    if (access.data !== true) return;
    panel.hidden = false;
    await loadQueue();
  }

  init().catch(() => {
    panel.hidden = false;
    showRetry("Video moderatsiya navbatini yuklashda xatolik yuz berdi.", init);
  });
})();
