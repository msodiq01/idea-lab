/* IDEA LAB — teacher introduction videos
 * Uses only the public Supabase browser key already configured by IDEA LAB.
 * No service-role key or user-supplied iframe HTML is accepted here.
 */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const feed = $("introVideoFeed");
  const teacherPanel = $("teacherVideoPanel");
  if (!feed || !teacherPanel) return;

  const schema = (client) => client.schema("idea_app");
  const videoIdFromUrl = (raw) => {
    let url;
    try { url = new URL(String(raw || "").trim()); } catch (_) { return null; }
    const host = url.hostname.toLowerCase();
    const allowed = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtu.be", "www.youtube-nocookie.com"];
    if (!allowed.includes(host) || (url.protocol !== "https:" && url.protocol !== "http:")) return null;

    let id = "";
    if (host === "youtu.be" || host === "www.youtu.be") {
      id = url.pathname.split("/").filter(Boolean)[0] || "";
    } else if (host === "www.youtube-nocookie.com") {
      const parts = url.pathname.split("/").filter(Boolean);
      id = parts[0] === "embed" ? (parts[1] || "") : "";
    } else if (url.pathname === "/watch") {
      id = url.searchParams.get("v") || "";
    } else {
      const parts = url.pathname.split("/").filter(Boolean);
      id = ["embed", "shorts", "live"].includes(parts[0]) ? (parts[1] || "") : "";
    }
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  };

  const textNode = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value || "";
    return node;
  };

  const statusLabel = (status) => ({
    pending: "Tekshiruvda",
    published: "E’lon qilingan",
    rejected: "Rad etilgan",
    archived: "Arxivlangan"
  }[status] || "Noma’lum holat");

  function renderPublicVideos(rows) {
    feed.replaceChildren();
    if (!rows || !rows.length) {
      feed.append(textNode("div", "empty", "Hozircha tasdiqlangan tanishtiruv videosi yo‘q. Ustozlar videolarini yuborganidan so‘ng shu yerda ko‘rinadi."));
      return;
    }
    rows.forEach((row) => {
      const card = textNode("article", "card video-card", "");
      const frame = document.createElement("iframe");
      frame.className = "video-frame";
      frame.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(row.youtube_video_id);
      frame.title = row.title + " — IDEA LAB tanishtiruv videosi";
      frame.loading = "lazy";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;
      const copy = textNode("div", "video-copy", "");
      const fallback = document.createElement("a");
      fallback.href = "https://www.youtube.com/watch?v=" + encodeURIComponent(row.youtube_video_id);
      fallback.target = "_blank";
      fallback.rel = "noopener noreferrer";
      fallback.className = "textlink";
      fallback.textContent = "Video ochilmasa, YouTube’da ko‘rish";
      copy.append(
        textNode("h3", "", row.title),
        textNode("p", "", row.description || "Tanishtiruv darsi"),
        textNode("p", "", "Ustoz: " + row.teacher_display_name + " · Fan: " + row.subject),
        fallback
      );
      card.append(frame, copy);
      feed.append(card);
    });
  }

  function renderMyVideos(rows, client, userId) {
    const root = $("myIntroVideos");
    root.replaceChildren();
    if (!rows || !rows.length) {
      root.append(textNode("div", "empty", "Hali video yubormagansiz."));
      return;
    }
    rows.forEach((row) => {
      const card = textNode("article", "card", "");
      card.append(
        textNode("h3", "", row.title),
        textNode("p", "", row.subject + " · " + statusLabel(row.status))
      );
      if (row.status === "pending") {
        const remove = textNode("button", "smallbtn", "Yuborilgan videoni o‘chirish");
        remove.type = "button";
        remove.addEventListener("click", async () => {
          remove.disabled = true;
          const result = await schema(client).from("education_intro_videos").delete().eq("id", row.id).eq("teacher_id", userId);
          if (result.error) {
            $("introVideoMessage").textContent = "O‘chirish amalga oshmadi: " + result.error.message;
            remove.disabled = false;
            return;
          }
          $("introVideoMessage").textContent = "Video o‘chirildi.";
          await loadOwnVideos(client, userId);
        });
        card.append(remove);
      }
      root.append(card);
    });
  }

  async function loadOwnVideos(client, userId) {
    const result = await schema(client).from("education_intro_videos")
      .select("id,title,subject,status,created_at")
      .eq("teacher_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    if (result.error) throw result.error;
    renderMyVideos(result.data || [], client, userId);
  }

  async function init() {
    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || config.mode !== "supabase" || !sdk || typeof sdk.createClient !== "function") {
      feed.replaceChildren(textNode("div", "empty", "Video darslar xizmati hozircha ulanmagan."));
      return;
    }
    // Uses the same public project config and persisted browser session as IDEA LAB.
    // Supabase publishable key is public; all authorization remains enforced by RLS.
    const client = sdk.createClient(config.url, config.anonKey);
    const db = schema(client);

    // The public catalogue must work for visitors who have not signed in.
    const publicResult = await db.from("education_intro_videos")
      .select("id,teacher_display_name,title,description,subject,youtube_video_id,published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(30);
    if (publicResult.error) {
      feed.replaceChildren(textNode("div", "empty", "Videolarni yuklash hozircha imkoni bo‘lmadi. Ma’lumotlar bazasi migratsiyasi va ruxsatlarini tekshirish kerak."));
    } else {
      renderPublicVideos(publicResult.data || []);
    }

    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    if (!sessionResult.data || !sessionResult.data.session) return;
    const user = sessionResult.data.session.user;

    const profileResult = await db.from("education_profiles")
      .select("role,teacher_verification_status")
      .eq("user_id", user.id)
      .eq("role", "teacher")
      .maybeSingle();
    if (profileResult.error || !profileResult.data) return;

    teacherPanel.hidden = false;
    const form = $("teacherVideoForm");
    const message = $("introVideoMessage");
    if (profileResult.data.teacher_verification_status !== "verified") {
      message.textContent = "Video yuborishingiz mumkin. Ommaga chiqishi uchun o‘qituvchi profilingiz va video moderator tomonidan tasdiqlanishi kerak.";
    }

    try {
      await loadOwnVideos(client, user.id);
    } catch (error) {
      $("myIntroVideos").replaceChildren(textNode("div", "empty", "Shaxsiy videolar ro‘yxatini yuklab bo‘lmadi: " + error.message));
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = $("submitIntroVideo");
      button.disabled = true;
      message.textContent = "Tekshirilmoqda…";
      try {
        const title = $("introVideoTitle").value.trim();
        const subject = $("introVideoSubject").value.trim();
        const description = $("introVideoDescription").value.trim();
        const youtubeVideoId = videoIdFromUrl($("introVideoUrl").value);
        if (!youtubeVideoId) throw new Error("YouTube havolasi noto‘g‘ri. youtube.com/watch, youtu.be yoki Shorts havolasini kiriting.");
        if (title.length < 3 || title.length > 140) throw new Error("Video sarlavhasi 3–140 belgi bo‘lishi kerak.");
        if (subject.length < 2 || subject.length > 100) throw new Error("Fan nomi 2–100 belgi bo‘lishi kerak.");
        if (description.length > 1200) throw new Error("Izoh 1200 belgidan oshmasligi kerak.");

        const result = await db.from("education_intro_videos").insert({
          title,
          subject,
          description,
          youtube_video_id: youtubeVideoId
        });
        if (result.error) throw result.error;
        form.reset();
        message.textContent = "Video tekshiruvga yuborildi. Tasdiqlangandan keyin ommaviy lentada ko‘rinadi.";
        await loadOwnVideos(client, user.id);
      } catch (error) {
        message.textContent = "Video yuborilmadi: " + (error.message || "noma’lum xatolik");
      } finally {
        button.disabled = false;
      }
    });
  }

  init().catch((error) => {
    feed.replaceChildren(textNode("div", "empty", "Video darslar modulini ishga tushirib bo‘lmadi: " + (error.message || "noma’lum xatolik")));
  });
})();
