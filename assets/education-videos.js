/* IDEA LAB Education — public teacher intro-video catalogue and submission.
 * Uses the existing moderated education_teacher_intro_media workflow.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const feed = $("introVideoFeed");
  const teacherPanel = $("teacherVideoPanel");
  if (!feed || !teacherPanel) return;

  const schema = (client) => client.schema("idea_app");
  let activeClient = null;
  const node = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };
  const statusLabels = {
    pending: "Moderator tekshiruvida",
    approved: "Moderator tasdiqlagan",
    rejected: "Tuzatish talab qilinadi",
    archived: "Arxivlangan"
  };

  function safeEmbed(raw) {
    try {
      const url = new URL(String(raw || ""));
      if (url.protocol !== "https:" ||
          !["www.youtube-nocookie.com", "player.vimeo.com"].includes(url.hostname)) return null;
      return url.toString();
    } catch (_) {
      return null;
    }
  }

  function setFormEnabled(enabled) {
    ["introVideoTitle", "introVideoUrl", "introVideoDescription", "introVideoConsent", "submitIntroVideo"]
      .forEach((id) => { const el = $(id); if (el) el.disabled = !enabled; });
  }

  function renderPublicVideos(rows) {
    feed.replaceChildren();
    window.IDEALAB_EDUCATION_STORIES?.render?.(rows);

    if (!Array.isArray(rows) || !rows.length) {
      feed.append(node("div", "format", "Hozircha ommaga chiqarilgan tanishtiruv videosi yo‘q."));
      return;
    }
    rows.forEach((video) => {
      if (!safeEmbed(video.embed_url)) return;
      const card = node("article", "format video-card education-video-card");
      const cover = node("button", "education-video-cover");
      cover.type = "button";
      cover.setAttribute("aria-label", (video.title || "Ustoz tanishtiruv videosi") + " videosini ko‘rish");
      const initials = String(video.teacher_display_name || "Ustoz").trim()
        .split(/\s+/).filter(Boolean).slice(0, 2)
        .map((part) => Array.from(part)[0] || "").join("").toUpperCase() || "U";
      const orbit = node("span", "education-video-cover-orbit", initials);
      try {
        const avatarUrl = new URL(String(video.teacher_avatar_url || ""));
        if (avatarUrl.protocol === "https:") {
          const image = document.createElement("img");
          image.src = avatarUrl.toString();
          image.alt = "";
          image.loading = "lazy";
          image.decoding = "async";
          image.addEventListener("error", () => image.remove(), { once: true });
          orbit.replaceChildren(image);
        }
      } catch (_) { /* use initials when a public avatar is unavailable */ }
      cover.append(
        orbit,
        node("span", "education-video-play", "▶"),
        node("span", "education-video-cover-label", "TANISHTIRUV")
      );
      cover.addEventListener("click", () => window.IDEALAB_EDUCATION_STORIES?.open?.(video));
      card.append(cover);
      card.append(
        node("h3", "", video.title || "Tanishuv videosi"),
        node("p", "", "Ustoz: " + (video.teacher_display_name || "IDEA LAB o‘qituvchisi")),
        node("p", "education-video-subjects", Array.isArray(video.subjects) && video.subjects.length
          ? "Yo‘nalishlar: " + video.subjects.join(", ") : "O‘qituvchi profili bilan tanishing.")
      );
      if (video.description) card.append(node("p", "", video.description));
      const teacherId = String(video.teacher_public_id || "");
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(teacherId)) {
        const profile = node("a", "textlink", "O‘qituvchi profilini ko‘rish →");
        profile.href = "education-teacher.html?id=" + encodeURIComponent(teacherId);
        card.append(profile);
      }
      feed.append(card);
    });
    if (!feed.children.length) {
      feed.append(node("div", "format", "Hozircha ko‘rsatish mumkin bo‘lgan tasdiqlangan video topilmadi."));
    }
  }

  function renderMyVideo(video) {
    const root = $("myIntroVideos");
    root.replaceChildren();
    if (!video) {
      root.append(node("div", "format", "Hali tanishtiruv videosi yuborilmagan."));
      setFormEnabled(true);
      $("introVideoMessage").textContent = "YouTube yoki Vimeo havolasini yuboring. Video moderator tekshiruvidan o‘tadi.";
      return;
    }

    const card = node("article", "format");
    card.append(
      node("h3", "", video.title || "Tanishuv videosi"),
      node("p", "", (video.provider || "").toUpperCase() + " · " + (statusLabels[video.status] || "Holat noma’lum"))
    );
    if (video.video_url) {
      const link = document.createElement("a");
      link.href = video.video_url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "textlink";
      link.textContent = "Yuborilgan videoni ochish";
      card.append(link);
    }
    if (video.description) card.append(node("p", "", video.description));
    if (video.moderation_note) card.append(node("p", "", "Moderator izohi: " + video.moderation_note));

    if (["pending", "approved"].includes(video.status)) {
      setFormEnabled(false);
      const archive = node("button", "btn btn-secondary", video.status === "pending"
        ? "Yuborishni bekor qilish" : "Videoni profildan olib tashlash");
      archive.type = "button";
      archive.addEventListener("click", async () => {
        archive.disabled = true;
        $("introVideoMessage").textContent = "Video arxivlanmoqda…";
        try {
          const result = await activeClient.rpc(
            "idea_lab_archive_my_education_teacher_intro_video",
            { p_video_id: video.video_id }
          );
          if (result.error) throw result.error;
          $("introVideoMessage").textContent = "Video arxivlandi. Endi yangisini yuborishingiz mumkin.";
          await loadOwnVideo();
        } catch (error) {
          $("introVideoMessage").textContent = "Videoni arxivlab bo‘lmadi: " + (error.message || "server xatosi");
          archive.disabled = false;
        }
      });
      card.append(archive);
      $("introVideoMessage").textContent = video.status === "pending"
        ? "Video moderator tekshiruvida. Tasdiqlanmaguncha ommaviy katalogda ko‘rinmaydi."
        : "Video moderator tomonidan tasdiqlangan. Ommaviy profilda faqat o‘qituvchi profilingiz ham nashr qilinganidan keyin ko‘rinadi. Almashtirish uchun avval arxivlang.";
    } else {
      setFormEnabled(true);
      $("introVideoMessage").textContent = video.status === "rejected"
        ? "Moderator izohini ko‘rib chiqing, videoni tuzatib qayta yuborishingiz mumkin."
        : "Video arxivlangan. Yangi tanishtiruv videosini yuborishingiz mumkin.";
    }
    root.append(card);
  }

  async function loadPublicVideos(client) {
    const result = await client.rpc("idea_lab_list_public_education_intro_videos", {
      p_limit: 30,
      p_offset: 0
    });
    if (result.error) throw result.error;
    renderPublicVideos(result.data || []);
  }

  async function loadOwnVideo() {
    const result = await activeClient.rpc("idea_lab_get_my_education_teacher_intro_video");
    if (result.error) throw result.error;
    renderMyVideo(result.data || null);
  }

  async function init() {
    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || config.mode !== "supabase" || !sdk || typeof sdk.createClient !== "function") {
      feed.replaceChildren(node("div", "format", "Video darslar xizmati hozircha ulanmagan."));
      return;
    }

    let client = window.IDEALAB_AUTH && typeof window.IDEALAB_AUTH.getClient === "function"
      ? window.IDEALAB_AUTH.getClient()
      : null;
    if (!client) client = sdk.createClient(config.url, config.anonKey);
    if (!client) throw new Error("Akkaunt xizmati ulanmagan.");
    activeClient = client;

    try {
      await loadPublicVideos(client);
    } catch (error) {
      feed.replaceChildren(node("div", "format", "Tasdiqlangan videolarni yuklab bo‘lmadi: " + (error.message || "server xatosi")));
    }

    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    const session = sessionResult.data && sessionResult.data.session;
    if (!session) return;

    const profileResult = await schema(client).from("education_profiles")
      .select("role")
      .eq("user_id", session.user.id)
      .eq("role", "teacher")
      .maybeSingle();
    if (profileResult.error || !profileResult.data) return;

    teacherPanel.hidden = false;
    const form = $("teacherVideoForm");
    const message = $("introVideoMessage");
    try {
      await loadOwnVideo();
    } catch (error) {
      $("myIntroVideos").replaceChildren(node("div", "format", "Shaxsiy video holatini yuklab bo‘lmadi: " + (error.message || "server xatosi")));
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = $("submitIntroVideo");
      button.disabled = true;
      message.textContent = "Video ma’lumotlari tekshirilmoqda…";
      try {
        const title = $("introVideoTitle").value.trim();
        const url = $("introVideoUrl").value.trim();
        const description = $("introVideoDescription").value.trim();
        const consent = $("introVideoConsent").checked;
        if (title.length < 5 || title.length > 100) throw new Error("Sarlavha 5–100 belgi bo‘lishi kerak.");
        if (url.length > 500 || !url) throw new Error("Video havolasini tekshiring.");
        if (description.length > 500) throw new Error("Izoh 500 belgidan oshmasligi kerak.");
        if (!consent) throw new Error("Videoni ulashish huquqingiz borligini tasdiqlang.");

        const result = await client.rpc("idea_lab_submit_my_education_teacher_intro_video", {
          p_video_url: url,
          p_title: title,
          p_description: description,
          p_teacher_consent: true
        });
        if (result.error) throw result.error;
        form.reset();
        message.textContent = "Video moderator tekshiruviga yuborildi.";
        await loadOwnVideo();
      } catch (error) {
        const detail = String(error.message || "");
        if (detail.includes("Only valid HTTPS")) message.textContent = "Faqat haqiqiy HTTPS YouTube yoki Vimeo havolasi qabul qilinadi.";
        else if (detail.includes("already awaiting review or published")) message.textContent = "Sizda faol video mavjud. Avval uni arxivlang.";
        else message.textContent = "Video yuborilmadi: " + (error.message || "noma’lum xatolik");
      } finally {
        button.disabled = false;
      }
    });
  }

  init().catch((error) => {
    feed.replaceChildren(node("div", "format", "Video modulini ishga tushirib bo‘lmadi: " + (error.message || "noma’lum xatolik")));
  });
})();
