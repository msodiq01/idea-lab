/* IDEA LAB — education notifications center */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const root = $("educationNotificationsList");
  if (!root) return;
  let client = null;
  let userId = null;
  let requestVersion = 0;
  let refreshTimer = null;

  function node(tag, className, value) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    el.textContent = value == null ? "" : String(value);
    return el;
  }

  function formatDate(value) {
    try {
      return new Intl.DateTimeFormat("uz-UZ", {
        dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tashkent"
      }).format(new Date(value));
    } catch (_) { return new Date(value).toLocaleString(); }
  }

  function showEmpty(text) {
    root.replaceChildren(node("div", "edu-empty", text));
  }

  async function load() {
    const version = ++requestVersion;
    root.setAttribute("aria-busy", "true");
    const result = await client.schema("idea_app").from("education_notifications")
      .select("id,session_id,notification_type,title,body,created_at,read_at")
      .eq("recipient_user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (version !== requestVersion) return;
    root.removeAttribute("aria-busy");
    if (result.error) {
      showEmpty("Bildirishnomalarni yuklab bo‘lmadi. Sahifani yangilab qayta urinib ko‘ring.");
      return;
    }
    const rows = result.data || [];
    const unread = rows.filter((row) => !row.read_at).length;
    const count = $("educationNotificationsCount");
    if (count) count.textContent = unread ? unread + " ta o‘qilmagan xabar" : "Barcha xabarlar o‘qilgan";
    if (!rows.length) {
      showEmpty("Hozircha bildirishnoma yo‘q. Darsga yozilish javobi yoki jadvaldagi o‘zgarishlar shu yerda ko‘rinadi.");
      return;
    }
    root.replaceChildren(...rows.map((row) => {
      const card = node("article", "card education-notification" + (row.read_at ? "" : " is-unread"), "");
      const head = node("div", "course-top", "");
      head.append(node("span", "tag", row.read_at ? "O‘qilgan" : "Yangi"));
      head.append(node("span", "tag", formatDate(row.created_at)));
      card.append(head, node("h3", "", row.title), node("p", "", row.body));
      if (!row.read_at) {
        const button = node("button", "smallbtn hot", "O‘qildi deb belgilash");
        button.type = "button";
        button.addEventListener("click", async () => {
          button.disabled = true;
          const update = await client.schema("idea_app").from("education_notifications")
            .update({ read_at: new Date().toISOString() })
            .eq("id", row.id).eq("recipient_user_id", userId).is("read_at", null)
            .select("id").maybeSingle();
          if (update.error) {
            button.disabled = false;
            button.textContent = "Qayta urinib ko‘rish";
            return;
          }
          await load();
        });
        card.append(button);
      }
      return card;
    }));
  }

  async function init() {
    const version = ++requestVersion;
    const auth = window.IDEALAB_AUTH;
    client = auth && auth.getClient && auth.getClient();
    if (!client) { showEmpty("Akkaunt xizmati ulanmagan."); return; }
    const session = await auth.getSession();
    if (version !== requestVersion) return;
    if (!session.ok || !session.data?.session?.user) {
      showEmpty("Bildirishnomalarni ko‘rish uchun akkauntga kiring.");
      return;
    }
    userId = session.data.session.user.id;
    await load();
    if (!refreshTimer) {
      refreshTimer = setInterval(() => {
        if (document.visibilityState === "visible") {
          load().catch(() => showEmpty("Bildirishnomalarni yangilashda xatolik yuz berdi."));
        }
      }, 15000);
    }
  }

  document.addEventListener("idea:education-workspace-ready", init);
  if (document.body.classList.contains("education-ready")) init();
})();