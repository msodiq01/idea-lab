/* IDEA LAB Education — live unread-message badge for teacher and learner cabinets. */
(() => {
  "use strict";
  const links = Array.from(document.querySelectorAll("[data-education-messages-nav]"));
  if (!links.length) return;

  const style = document.createElement("style");
  style.textContent = [
    ".education-unread-badge{display:inline-flex;align-items:center;justify-content:center;min-width:19px;height:19px;margin-left:7px;padding:0 6px;border:1px solid rgba(190,155,255,.48);border-radius:999px;background:rgba(126,82,220,.24);color:#eee6ff;font:700 10px Inter,system-ui;vertical-align:middle}",
    ".education-unread-badge[hidden]{display:none}"
  ].join("");
  document.head.append(style);

  const badges = links.map((link) => {
    const badge = document.createElement("span");
    badge.className = "education-unread-badge";
    badge.hidden = true;
    badge.setAttribute("aria-live", "polite");
    badge.setAttribute("aria-atomic", "true");
    badge.textContent = "0";
    link.append(badge);
    return {link,badge};
  });

  let ready = false;
  let refreshing = false;

  async function refresh() {
    if (refreshing || document.visibilityState === "hidden") return;
    const auth = window.IDEALAB_AUTH;
    const api = window.IDEALAB_DATA;
    if (!auth || !api || typeof api.countMyEducationUnreadMessages !== "function") return;
    refreshing = true;
    try {
      if (!auth.getClient?.() && typeof auth.configure === "function") {
        const configured = auth.configure(window.IDEALAB_CONFIG, window.supabase);
        if (!configured?.ok) return;
      }
      const session = await auth.getSession();
      if (!session?.ok || !session.data?.session?.user?.id) return;
      const result = await api.countMyEducationUnreadMessages();
      if (!result?.ok) return;
      const count = Number(result.data);
      if (!Number.isSafeInteger(count) || count < 0) return;
      ready = true;
      badges.forEach(({link,badge}) => {
        badge.hidden = count === 0;
        badge.textContent = count > 99 ? "99+" : String(count);
        link.setAttribute("aria-label", count
          ? "Xabarlar, " + count + " ta o‘qilmagan xabar"
          : "Xabarlar");
        link.title = count ? count + " ta o‘qilmagan xabar" : "Xabarlar";
      });
    } catch (_) {
      // Keep the last known count; a transient network failure must not erase it.
    } finally {
      refreshing = false;
    }
  }

  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("idea:education-messages-read", refresh);
  refresh();
  window.setInterval(() => {
    if (ready && document.visibilityState === "hidden") return;
    refresh();
  }, 30000);
})();
