/* IDEA LAB Education — live message and group-application badges. */
(() => {
  "use strict";
  const messageLinks = Array.from(document.querySelectorAll("[data-education-messages-nav]"));
  const groupLinks = Array.from(document.querySelectorAll("[data-education-group-applications-nav]"));
  if (!messageLinks.length && !groupLinks.length) return;

  const style = document.createElement("style");
  style.textContent = [
    ".education-unread-badge{display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;margin-left:7px;padding:0 6px;border:1px solid rgba(190,155,255,.48);border-radius:999px;background:rgba(126,82,220,.24);color:#eee6ff;font:700 10px Inter,system-ui;vertical-align:middle}",
    ".education-unread-badge[hidden]{display:none}"
  ].join("");
  document.head.append(style);

  function makeBadges(links) {
    return links.map((link) => {
      const badge = document.createElement("span");
      badge.className = "education-unread-badge";
      badge.hidden = true;
      badge.setAttribute("aria-live", "polite");
      badge.setAttribute("aria-atomic", "true");
      badge.textContent = "0";
      link.append(badge);
      return {link,badge};
    });
  }
  const messageBadges = makeBadges(messageLinks);
  const groupBadges = makeBadges(groupLinks);

  let ready = false;
  let refreshing = false;

  function updateBadges(items, count, label) {
    items.forEach(({link,badge}) => {
      badge.hidden = count === 0;
      badge.textContent = count > 99 ? "99+" : String(count);
      link.setAttribute("aria-label", count
        ? label + ", " + count + " ta yangi"
        : label);
      link.title = count ? count + " ta yangi" : label;
    });
  }

  async function refresh() {
    if (refreshing || document.visibilityState === "hidden") return;
    const auth = window.IDEALAB_AUTH;
    const api = window.IDEALAB_DATA;
    if (!auth || !api) return;
    refreshing = true;
    try {
      if (!auth.getClient?.() && typeof auth.configure === "function") {
        const configured = auth.configure(window.IDEALAB_CONFIG, window.supabase);
        if (!configured?.ok) return;
      }
      const session = await auth.getSession();
      if (!session?.ok || !session.data?.session?.user?.id) return;
      const client = auth.getClient();

      const tasks = [];
      if (messageBadges.length && typeof api.countMyEducationUnreadMessages === "function") {
        tasks.push(api.countMyEducationUnreadMessages().then(result => ({kind:"messages",result})));
      }
      if (groupBadges.length && client?.rpc) {
        tasks.push(client.rpc("idea_lab_list_my_education_course_group_application_notifications")
          .then(result => ({kind:"groups",result})));
      }
      const results = await Promise.all(tasks);
      results.forEach(({kind,result}) => {
        if (kind === "messages" && result?.ok) {
          const count = Number(result.data);
          if (Number.isSafeInteger(count) && count >= 0) {
            updateBadges(messageBadges, count, "Xabarlar");
            ready = true;
          }
        }
        if (kind === "groups" && !result?.error) {
          const rows = Array.isArray(result?.data) ? result.data : [];
          const count = rows.filter(item =>
            (item.recipient_role === "teacher" && item.status === "pending") ||
            (item.recipient_role === "student" && !item.learner_read_at)
          ).length;
          updateBadges(groupBadges, count, "Guruh arizalari");
          ready = true;
        }
      });
    } catch (_) {
      // Keep the last known counts through temporary network failures.
    } finally {
      refreshing = false;
    }
  }

  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("idea:education-messages-read", refresh);
  window.addEventListener("idea:education-group-application-read", refresh);
  refresh();
  window.setInterval(() => {
    if (ready && document.visibilityState === "hidden") return;
    refresh();
  }, 30000);
})();
