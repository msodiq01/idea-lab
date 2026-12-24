/* IDEA LAB Education — teacher introductory video submission. */
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const form = byId("teacher-intro-video-form");
  const titleInput = byId("teacher-intro-video-title-input");
  const urlInput = byId("teacher-intro-video-url");
  const descriptionInput = byId("teacher-intro-video-description");
  const consentInput = byId("teacher-intro-video-consent");
  const submitButton = byId("teacher-intro-video-submit");
  const status = byId("teacher-intro-video-status");
  const current = byId("teacher-intro-video-current");
  if (!form || !titleInput || !urlInput || !descriptionInput || !consentInput || !submitButton || !status || !current) return;

  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };

  async function waitForAuth() {
    if (window.IDEALAB_TEACHER_AUTH_READY) return true;
    if (window.IDEALAB_TEACHER_AUTH_FAILED) return false;
    await new Promise((resolve) => window.addEventListener("idea:teacher-auth-ready", resolve, { once: true }));
    return Boolean(window.IDEALAB_TEACHER_AUTH_READY);
  }

  const getClient = () => window.IDEALAB_AUTH && window.IDEALAB_AUTH.getClient
    ? window.IDEALAB_AUTH.getClient() : null;

  const statusLabels = {
    pending: "Avtomatik tekshiruv talab qilinadi",
    approved: "Tasdiqlangan va ochiq profilda",
    auto_approved: "Avtomatik tasdiqlangan",
    rejected: "Tuzatish talab qilinadi",
    archived: "Arxivlangan"
  };

  function setFormEnabled(enabled) {
    [titleInput, urlInput, descriptionInput, consentInput, submitButton].forEach((el) => { el.disabled = !enabled; });
  }

  function render(video) {
    current.replaceChildren();
    if (!video) {
      current.append(node("div", "empty", "Hali tanishuv videosi yuborilmagan."));
      setFormEnabled(true);
      status.textContent = "YouTube yoki Vimeo havolasini yuboring. Havola va ulashish roziligi avtomatik tekshiriladi.";
      return;
    }

    const card = node("div", "intro-video-current");
    card.append(
      node("b", "", video.title || "Tanishuv videosi"),
      node("small", "", (video.provider || "").toUpperCase() + " · " + (statusLabels[video.status] || "Holat noma’lum"))
    );
    if (video.video_url) {
      const link = node("a", "", "Yuborilgan videoni ochish ↗");
      link.href = video.video_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.style.display = "inline-block";
      link.style.marginTop = "10px";
      link.style.color = "#c4a9ff";
      card.append(link);
    }
    if (video.description) card.append(node("p", "subject-hint", video.description));
    if (video.moderation_note) card.append(node("p", "intro-video-note", "Moderator izohi: " + video.moderation_note));

    if (video.status === "pending" || video.status === "approved" || video.status === "auto_approved") {
      setFormEnabled(false);
      const archive = node("button", "profile-primary", video.status === "pending" ? "Yuborishni bekor qilish" : "Videoni profildan olib tashlash");
      archive.type = "button";
      archive.addEventListener("click", async () => {
        const client = getClient();
        if (!client) return;
        archive.disabled = true;
        status.textContent = "Video arxivlanmoqda…";
        try {
          const result = await client.rpc("idea_lab_archive_my_education_teacher_intro_video", {
            p_video_id: video.video_id
          });
          if (result.error) {
            archive.disabled = false;
            status.textContent = "Videoni arxivlab bo‘lmadi. Qayta urinib ko‘ring.";
            return;
          }
          status.textContent = "Video arxivlandi. Yangi video yuborishingiz mumkin.";
          await load();
        } catch (_) {
          archive.disabled = false;
          status.textContent = "Server bilan bog‘lanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.";
        }
      });
      const actions = node("div", "profile-actions");
      actions.append(archive);
      card.append(actions);
    } else {
      setFormEnabled(true);
    }
    current.append(card);
    if (video.status === "pending") {
      status.textContent = "Video avtomatik tekshiruvdan o‘tmadi yoki eski navbatda qolgan. Uni arxivlab, ulashish huquqini tasdiqlab qayta yuboring.";
    } else if (video.status === "approved" || video.status === "auto_approved") {
      status.textContent = "Video avtomatik tekshiruvdan o‘tdi. Ommaviy profilda profilingiz e’lon qilingach ko‘rinadi. Almashtirish uchun avval arxivlang.";
    } else if (video.status === "rejected") {
      status.textContent = "Video tekshiruv talablariga mos kelmadi. Izohni ko‘rib, tuzatib qayta yuborishingiz mumkin.";
    } else {
      status.textContent = "Video arxivlangan. Yangi tanishuv videosini yuborishingiz mumkin.";
    }
  }

  async function load() {
    const client = getClient();
    if (!client) {
      status.textContent = "Akkaunt xizmati ulanmagan. Sahifani yangilang.";
      return;
    }
    try {
      const result = await client.rpc("idea_lab_get_my_education_teacher_intro_video");
      if (result.error) {
        status.textContent = "Tanishuv videosi holatini yuklab bo‘lmadi.";
        current.replaceChildren(node("div", "empty", "Ma’lumot vaqtincha mavjud emas."));
        return;
      }
      render(result.data || null);
    } catch (_) {
      status.textContent = "Server bilan bog‘lanib bo‘lmadi. Video holatini keyinroq qayta yuklang.";
      current.replaceChildren(node("div", "empty", "Tarmoq xatosi sabab ma’lumot vaqtincha ko‘rinmayapti."));
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!await waitForAuth()) {
      status.textContent = "O‘qituvchi akkaunti bilan kirish talab qilinadi.";
      return;
    }
    const client = getClient();
    if (!client) {
      status.textContent = "Akkaunt xizmati mavjud emas.";
      return;
    }
    const title = titleInput.value.trim();
    const url = urlInput.value.trim();
    const description = descriptionInput.value.trim();
    if (title.length < 5 || title.length > 100 || !url || description.length > 500 || !consentInput.checked) {
      status.textContent = "Sarlavha, video havolasi va video huquqi bo‘yicha tasdiqni tekshiring.";
      return;
    }

    submitButton.disabled = true;
    status.textContent = "Video havolasi avtomatik tekshirilmoqda…";
    try {
      const result = await client.rpc("idea_lab_submit_my_education_teacher_intro_video", {
        p_video_url: url,
        p_title: title,
        p_description: description,
        p_teacher_consent: consentInput.checked
      });
      if (result.error) {
        const message = String(result.error.message || "");
        if (message.includes("Only valid HTTPS")) status.textContent = "Faqat haqiqiy HTTPS YouTube yoki Vimeo video havolasi qabul qilinadi.";
        else if (message.includes("already awaiting review or published")) status.textContent = "Sizda allaqachon faol tanishuv videosi bor. Avval uni arxivlang.";
        else if (message.includes("permission to share")) status.textContent = "Videoni ulashish huquqingizni tasdiqlashingiz kerak.";
        else status.textContent = "Videoni yuborib bo‘lmadi. Ma’lumotlarni tekshiring.";
        return;
      }
      form.reset();
      status.textContent = "Video avtomatik tasdiqlandi. Profilingiz e’lon qilingach ommaga ko‘rinadi.";
      await load();
    } catch (_) {
      status.textContent = "Server bilan bog‘lanishda xatolik yuz berdi.";
    } finally {
      submitButton.disabled = false;
    }
  });

  async function init() {
    if (!await waitForAuth()) {
      status.textContent = "O‘qituvchi akkauntini tasdiqlab bo‘lmadi.";
      return;
    }
    await load();
  }

  init();
})();
