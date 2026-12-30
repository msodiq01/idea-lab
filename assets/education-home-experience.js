/* IDEA LAB Education — real, approved teacher-video stories for discovery. */
(() => {
  "use strict";

  const byId = (id) => document.getElementById(id);
  const rail = byId("educationStories");
  const dialog = byId("educationStoryDialog");
  if (!rail) return;

  const make = (tag, className, value) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined && value !== null) element.textContent = String(value);
    return element;
  };

  const safeEmbed = (raw) => {
    try {
      const url = new URL(String(raw || ""));
      if (url.protocol !== "https:" ||
          !["www.youtube-nocookie.com", "player.vimeo.com"].includes(url.hostname)) return null;
      return url.toString();
    } catch (_) {
      return null;
    }
  };

  const safeAvatar = (raw) => {
    try {
      const url = new URL(String(raw || ""));
      return url.protocol === "https:" ? url.toString() : null;
    } catch (_) {
      return null;
    }
  };

  function closeStory() {
    if (!dialog) return;
    const frame = dialog.querySelector("iframe");
    if (frame) frame.src = "about:blank";
    if (dialog.open) dialog.close();
    dialog.replaceChildren();
  }

  function openStory(video) {
    if (!dialog) return;
    const embed = safeEmbed(video.embed_url);
    if (!embed) return;

    const shell = make("div", "education-story-dialog-inner");
    const head = make("div", "education-story-dialog-head");
    head.append(make("strong", "", video.title || "Ustoz tanishtiruvi"));
    const close = make("button", "", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Videoni yopish");
    close.addEventListener("click", closeStory);
    head.append(close);

    const frame = document.createElement("iframe");
    frame.className = "education-story-video";
    frame.src = embed;
    frame.title = (video.title || "Ustoz tanishtiruvi") + " — IDEA LAB Education";
    frame.loading = "eager";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allow = "accelerometer; encrypted-media; picture-in-picture; web-share";
    frame.allowFullscreen = true;

    const foot = make("div", "education-story-dialog-foot");
    foot.append(make("span", "", video.teacher_display_name || "IDEA LAB ustoz"));
    const teacherId = String(video.teacher_public_id || "");
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(teacherId)) {
      const profile = make("a", "", "Profilni ko‘rish →");
      profile.href = "education-teacher.html?id=" + encodeURIComponent(teacherId);
      foot.append(profile);
    }

    shell.append(head, frame, foot);
    dialog.replaceChildren(shell);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  function initials(name) {
    return String(name || "Ustoz").trim().split(/\s+/).filter(Boolean)
      .slice(0, 2).map((part) => Array.from(part)[0] || "").join("").toUpperCase() || "U";
  }

  function renderStories(rows) {
    rail.replaceChildren();
    const approved = (Array.isArray(rows) ? rows : [])
      .filter((video) => safeEmbed(video.embed_url))
      .slice(0, 16);

    if (!approved.length) {
      const empty = make("div", "education-story-empty");
      empty.append(
        make("span", "empty-symbol", "✦"),
        make("span", "", "Tasdiqlangan ustoz tanishtiruvlari shu yerda paydo bo‘ladi. Yangi videolar kelishi bilan hikoyalar lentasi yangilanadi.")
      );
      rail.append(empty);
      return;
    }

    approved.forEach((video) => {
      const story = make("button", "education-story");
      story.type = "button";
      story.setAttribute("aria-label", (video.teacher_display_name || "Ustoz") + " tanishtiruv videosini ko‘rish");
      const ring = make("span", "education-story-ring");
      const avatar = make("span", "education-story-avatar", initials(video.teacher_display_name));
      const avatarUrl = safeAvatar(video.teacher_avatar_url);
      if (avatarUrl) {
        const image = document.createElement("img");
        image.src = avatarUrl;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => image.remove(), { once: true });
        avatar.replaceChildren(image);
      }
      ring.append(avatar);
      story.append(
        ring,
        make("span", "education-story-name", video.teacher_display_name || "Ustoz"),
        make("span", "education-story-subject",
          Array.isArray(video.subjects) && video.subjects.length ? video.subjects.slice(0, 2).join(" · ") : "Tanishtiruv")
      );
      story.addEventListener("click", () => openStory(video));
      rail.append(story);
    });
  }

  function observeExistingFeed() {
    const feed = byId("introVideoFeed");
    const videoSection = byId("videoDarslar");
    const hero = byId("top");
    if (videoSection && hero && videoSection.parentElement) {
      videoSection.classList.add("education-story-section");
      const heading = videoSection.querySelector(".section-head h2");
      const description = videoSection.querySelector(".section-head p");
      const eyebrow = videoSection.querySelector(".section-head .eyebrow");
      if (heading) heading.textContent = "Ustozlar bilan tanishing";
      if (description) description.textContent = "Haqiqiy ustozlarning tasdiqlangan tanishtiruv videolarini ko‘ring. Yoqtirgan ustozingiz profilini ochib, darslari bilan tanishing.";
      if (eyebrow) eyebrow.textContent = "USTOZLAR HIKOYALARI";
      hero.after(videoSection);
    }

    if (feed) {
      const observer = new MutationObserver(() => {
        const cards = feed.querySelectorAll(".video-card");
        if (cards.length) feed.dataset.ready = "true";
      });
      observer.observe(feed, { childList: true, subtree: true });
    }
  }

  function setupQuickSearch() {
    const form = byId("educationQuickSearch");
    const input = byId("educationQuickSearchInput");
    if (!form || !input) return;
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = input.value.trim();
      const url = new URL("education-teachers.html", window.location.href);
      if (query) url.searchParams.set("q", query);
      window.location.assign(url.toString());
    });
    document.querySelectorAll("[data-education-search]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const query = link.getAttribute("data-education-search") || link.textContent.trim();
        const url = new URL("education-teachers.html", window.location.href);
        url.searchParams.set("q", query);
        window.location.assign(url.toString());
      });
    });
  }


  function renderHomeGroups(rows) {
    const root = byId("educationHomeGroupCards");
    if (!root) return;
    root.replaceChildren();
    const dayNames = ["Yakshanba", "Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba"];
    const groups = (Array.isArray(rows) ? rows : [])
      .filter((group) => Number(group.member_count || 0) < Number(group.capacity || 0))
      .slice(0, 3);

    if (!groups.length) {
      root.append(make("div", "education-home-group-empty",
        "Hozircha yangi o‘quvchi qabul qilayotgan guruh topilmadi. Barcha kurslarni ko‘rib turishingiz mumkin."));
      return;
    }

    groups.forEach((group) => {
      const card = make("article", "education-home-group-card");
      const top = make("div", "education-home-group-card-top");
      top.append(
        make("span", "education-home-group-label", "OCHIQ KURS GURUHI"),
        make("span", "education-home-group-state", "Sinovga ariza ochiq")
      );

      const title = make("h3", "", group.course_title || group.group_title || "Ta’lim guruhi");
      const subtitleParts = [group.subject_label, group.grade_label, group.level_title].filter(Boolean);
      const subtitle = make("p", "education-home-group-subtitle", subtitleParts.join(" · "));

      const teacher = make("div", "education-home-group-teacher");
      const avatar = make("span", "education-home-group-avatar", initials(group.teacher_display_name));
      const avatarUrl = safeAvatar(group.teacher_avatar_url);
      if (avatarUrl) {
        const image = document.createElement("img");
        image.src = avatarUrl;
        image.alt = "";
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => image.remove(), { once: true });
        avatar.replaceChildren(image);
      }
      const teacherText = make("div", "");
      teacherText.append(
        make("small", "", "USTOZ"),
        make("strong", "", group.teacher_display_name || "IDEA LAB ustoz")
      );
      teacher.append(avatar, teacherText);

      const meta = make("div", "education-home-group-meta");
      meta.append(
        make("span", "", (Number(group.level_number) || 1) + "-daraja"),
        make("span", "", (Number(group.member_count) || 0) + " / " + (Number(group.capacity) || 0) + " o‘quvchi")
      );

      const schedule = make("div", "education-home-group-schedule");
      const rules = Array.isArray(group.schedule_rules) ? group.schedule_rules : [];
      if (rules.length) {
        rules.slice(0, 4).forEach((rule) => {
          const type = rule.session_type === "lecture" ? "Ma’ruza" : "Amaliy";
          const day = dayNames[Number(rule.weekday)] || "Hafta kuni";
          schedule.append(make("span", "", type + " · " + day + " · " + rule.starts_at));
        });
      } else {
        schedule.append(make("span", "", "Haftalik jadval hozircha ko‘rsatilmagan"));
      }

      const footer = make("div", "education-home-group-footer");
      const seats = Math.max(0, Number(group.capacity || 0) - Number(group.member_count || 0));
      footer.append(make("span", "education-home-group-seats", seats + " ta bo‘sh joy"));
      const link = make("a", "education-home-group-action", "Bepul sinovga yozilish →");
      const url = new URL("education-courses.html", window.location.href);
      url.searchParams.set("q", group.course_title || group.group_title || "");
      link.href = url.toString();
      footer.append(link);

      card.append(top, title, subtitle, teacher, meta, schedule, footer);
      root.append(card);
    });
  }

  async function loadHomeGroups() {
    const root = byId("educationHomeGroupCards");
    const status = byId("educationHomeGroupsStatus");
    if (!root || !status) return;

    const config = window.IDEALAB_CONFIG;
    const sdk = window.supabase;
    if (!config || !config.url || !config.anonKey || !sdk || typeof sdk.createClient !== "function") {
      status.textContent = "Ochiq guruhlar katalogi hozircha ulanmagan.";
      root.replaceChildren(make("div", "education-home-group-empty", "Barcha kurs guruhlarini alohida katalogdan ko‘rishingiz mumkin."));
      return;
    }

    try {
      const client = sdk.createClient(config.url, config.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
      const result = await client.rpc("idea_lab_list_public_education_course_groups", {
        p_search: null, p_limit: 48, p_offset: 0
      });
      if (result.error) throw result.error;
      const data = result.data || {};
      const rows = Array.isArray(data.items) ? data.items : [];
      renderHomeGroups(rows);
      const openCount = rows.filter((group) =>
        Number(group.member_count || 0) < Number(group.capacity || 0)
      ).length;
      status.textContent = openCount
        ? openCount + " ta ochiq guruhdan tavsiyalar ko‘rsatilmoqda."
        : "Hozircha bo‘sh joyi bor guruh yo‘q. Yangi guruhlar ochilganda shu yerda ko‘rinadi.";
    } catch (_) {
      status.textContent = "Ochiq guruhlarni yuklab bo‘lmadi.";
      const retry = make("button", "education-home-group-action", "Qayta yuklash");
      retry.type = "button";
      retry.addEventListener("click", () => {
        retry.disabled = true;
        status.textContent = "Guruhlar qayta yuklanmoqda…";
        loadHomeGroups();
      });
      root.replaceChildren(make("div", "education-home-group-empty", "Aloqani tekshirib, qayta urinib ko‘ring."), retry);
    }
  }

  if (dialog) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeStory();
    });
    dialog.addEventListener("close", () => {
      const frame = dialog.querySelector("iframe");
      if (frame) frame.src = "about:blank";
    });
  }
  window.IDEALAB_EDUCATION_STORIES = Object.freeze({ render: renderStories, open: openStory });
  function addMobileNavigation() {
    if (document.querySelector(".education-mobile-nav")) return;
    const nav = make("nav", "education-mobile-nav");
    nav.setAttribute("aria-label", "Ta’lim bo‘limi tezkor navigatsiyasi");
    [
      ["education.html", "⌂", "Bosh sahifa"],
      ["education-teachers.html", "✦", "Ustozlar"],
      ["education-courses.html", "◉", "Guruhlar"],
      ["#katalog", "▤", "Darslar"]
    ].forEach(([href, icon, label]) => {
      const link = make("a", "", icon + " " + label);
      link.href = href;
      nav.append(link);
    });
    document.body.append(nav);
  }
  addMobileNavigation();
  observeExistingFeed();
  setupQuickSearch();
})();