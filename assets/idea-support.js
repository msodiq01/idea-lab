/* IDEA LAB Support — authenticated website chat.
 * Messages are stored server-side; credentials stay in Supabase secrets.
 */
(() => {
  "use strict";
  if (document.getElementById("il-support-root")) return;

  const API_URL = "https://hfxkiudvlmibpffrppzc.supabase.co/functions/v1/idea-support-api";
  const SDK_URL = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.min.js";
  const style = document.createElement("style");
  style.textContent = `
    #il-support-root{position:fixed;right:22px;bottom:22px;z-index:12000;font-family:Inter,ui-sans-serif,system-ui,sans-serif;color:#18223a}
    #il-support-toggle{width:58px;height:58px;border:0;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#675cf0,#4035c8);color:#fff;box-shadow:0 12px 32px rgba(64,53,200,.32);cursor:pointer}
    #il-support-toggle svg{width:25px;height:25px}
    #il-support-panel{position:absolute;right:0;bottom:72px;width:min(380px,calc(100vw - 28px));height:min(540px,calc(100dvh - 120px));display:flex;flex-direction:column;overflow:hidden;background:#fff;border:1px solid #e5e7f1;border-radius:20px;box-shadow:0 22px 65px rgba(20,25,55,.2)}
    #il-support-panel[hidden]{display:none}
    .il-support-head{padding:16px 18px;background:linear-gradient(120deg,#5146e5,#332a9f);color:#fff;flex:none}
    .il-support-head strong{display:block;font-size:16px}.il-support-head span{font-size:12px;opacity:.86}
    .il-support-head-row{display:flex;justify-content:space-between;align-items:center}
    .il-support-close{border:0;background:transparent;color:#fff;font-size:24px;line-height:1;cursor:pointer}
    .il-support-body{padding:14px 16px;display:flex;flex:1;min-height:0;flex-direction:column;gap:10px}
    .il-support-status{font-size:12px;color:#68738a;min-height:18px}
    .il-support-history{flex:1;min-height:100px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:2px 2px 10px}
    .il-support-bubble{max-width:88%;padding:10px 12px;border-radius:13px;background:#f1f2fa;color:#34405a;font-size:13px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;align-self:flex-start}
    .il-support-bubble.user{background:#eeeaff;color:#382fa4;align-self:flex-end}
    .il-support-bubble time{display:block;margin-top:5px;font-size:10px;opacity:.62}
    .il-support-empty{margin:auto;text-align:center;color:#7b8498;font-size:13px;line-height:1.6;padding:12px}
    .il-support-compose{display:flex;gap:8px;align-items:flex-end;border-top:1px solid #edf0f6;padding-top:10px}
    .il-support-compose textarea{flex:1;resize:none;min-height:44px;max-height:100px;padding:11px 12px;border:1px solid #dfe3ee;border-radius:12px;font:inherit;font-size:13px;outline:none}
    .il-support-compose textarea:focus{border-color:#7168e8;box-shadow:0 0 0 3px rgba(113,104,232,.12)}
    .il-support-send{width:44px;height:44px;flex:none;border:0;border-radius:12px;background:#5146e5;color:#fff;font-size:18px;cursor:pointer}
    .il-support-send:disabled{opacity:.5;cursor:not-allowed}
    .il-support-login{display:inline-flex;justify-content:center;align-items:center;min-height:44px;padding:0 16px;border-radius:11px;background:#5146e5;color:#fff;text-decoration:none;font-weight:700;font-size:13px}
    .il-support-foot{font-size:10px;color:#929bad;line-height:1.45}
    #il-support-toggle:focus-visible,#il-support-panel a:focus-visible,#il-support-panel button:focus-visible{outline:3px solid #f4b740;outline-offset:3px}
    @media(max-width:640px){#il-support-root{right:14px;bottom:14px}#il-support-toggle{width:54px;height:54px}#il-support-panel{bottom:66px;height:min(560px,calc(100dvh - 96px))}}
  `;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "il-support-root";
  root.innerHTML = `
    <section id="il-support-panel" role="dialog" aria-label="IDEA LAB Support" aria-modal="false" hidden>
      <header class="il-support-head">
        <div class="il-support-head-row"><strong>IDEA LAB Support</strong><button class="il-support-close" type="button" aria-label="Yopish">×</button></div>
        <span>Yordam va murojaatlar markazi</span>
      </header>
      <div class="il-support-body">
        <div class="il-support-status" role="status" aria-live="polite">Ulanmoqda…</div>
        <div class="il-support-history"><div class="il-support-empty">Support bilan yozishmalar shu yerda ko‘rinadi.</div></div>
        <form class="il-support-compose">
          <textarea maxlength="4000" rows="2" aria-label="Xabaringiz" placeholder="Xabaringizni yozing…" required></textarea>
          <button class="il-support-send" type="submit" aria-label="Yuborish">➤</button>
        </form>
        <div class="il-support-foot">Maxfiy kod, parol yoki bank karta ma’lumotlarini yubormang.</div>
      </div>
    </section>
    <button id="il-support-toggle" type="button" aria-label="Support chatni ochish" aria-expanded="false" aria-controls="il-support-panel">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 3.9a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></svg>
    </button>`;
  document.body.appendChild(root);

  const panel = root.querySelector("#il-support-panel");
  const toggle = root.querySelector("#il-support-toggle");
  const close = root.querySelector(".il-support-close");
  const statusNode = root.querySelector(".il-support-status");
  const historyNode = root.querySelector(".il-support-history");
  const form = root.querySelector(".il-support-compose");
  const input = form.querySelector("textarea");
  const sendButton = form.querySelector("button");
  let ticketId = null;
  let client = null;
  let loading = false;

  const setStatus = (message) => { statusNode.textContent = message; };
  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Support chatni yopish" : "Support chatni ochish");
    if (open) close.focus(); else toggle.focus();
  };
  const loadScript = (src) => new Promise((resolve, reject) => {
    const found = [...document.scripts].find(s => s.src && new URL(s.src, location.href).pathname === new URL(src, location.href).pathname);
    if (found) { if (found.dataset.loaded === "1" || (window.supabase && src.includes("supabase.min.js"))) return resolve(); found.addEventListener("load", resolve, { once: true }); found.addEventListener("error", reject, { once: true }); return; }
    const script = document.createElement("script"); script.src = src; script.async = false;
    script.onload = () => { script.dataset.loaded = "1"; resolve(); }; script.onerror = reject; document.head.appendChild(script);
  });

  async function getClient() {
    if (client) return client;
    if (!window.supabase?.createClient) await loadScript(SDK_URL);
    if (!window.IDEALAB_CONFIG) await loadScript("assets/idea-config.js");
    if (!window.IDEALAB_AUTH) await loadScript("assets/idea-auth.js");
    const configured = window.IDEALAB_AUTH.configure(window.IDEALAB_CONFIG, window.supabase);
    if (!configured.ok) throw new Error("Tizimga ulanish sozlanmagan.");
    client = window.IDEALAB_AUTH.getClient();
    if (!client) throw new Error("Supabase sessiyasi topilmadi.");
    const { data, error } = await client.auth.getSession();
    if (error) throw new Error("Sessiyani tekshirib bo‘lmadi.");
    if (!data?.session?.user) {
      form.hidden = true;
      historyNode.innerHTML = '<div class="il-support-empty">Sayt ichidagi Support chatdan foydalanish uchun avval akkauntingizga kiring.</div><a class="il-support-login" href="auth.html?next='+encodeURIComponent(location.pathname+location.search)+'">Akkauntga kirish</a>';
      setStatus("Kirish talab qilinadi");
      return null;
    }
    return client;
  }

  async function invoke(body) {
    const c = await getClient();
    if (!c) return null;
    const { data, error } = await c.functions.invoke("idea-support-api", { body });
    if (error) throw new Error(data?.error || "Support serveriga so‘rov yuborilmadi.");
    if (data?.error) throw new Error(data.error);
    return data;
  }

  function renderMessages(messages) {
    historyNode.replaceChildren();
    if (!messages.length) {
      const empty = document.createElement("div");
      empty.className = "il-support-empty";
      empty.textContent = "Hozircha xabar yo‘q. Savolingizni yozib yuboring — murojaatingiz Support tizimida saqlanadi.";
      historyNode.appendChild(empty);
      return;
    }
    for (const message of messages) {
      const bubble = document.createElement("div");
      bubble.className = "il-support-bubble" + (message.sender_type === "user" ? " user" : "");
      bubble.appendChild(document.createTextNode(message.body));
      const time = document.createElement("time");
      time.textContent = new Date(message.created_at).toLocaleString("uz-UZ", { dateStyle: "short", timeStyle: "short" });
      bubble.appendChild(time);
      historyNode.appendChild(bubble);
    }
    historyNode.scrollTop = historyNode.scrollHeight;
  }

  async function refresh() {
    try {
      const data = await invoke({ action: "my_tickets" });
      if (!data) return;
      const tickets = data.tickets || [];
      if (!tickets.length) { ticketId = null; renderMessages([]); setStatus("Yangi murojaat"); return; }
      ticketId = tickets[0].id;
      const thread = await invoke({ action: "ticket_messages", ticket_id: ticketId });
      renderMessages(thread?.messages || []);
      setStatus(tickets[0].status === "closed" ? "Murojaat yopilgan" : "Murojaat #" + ticketId.slice(0, 8));
      if (tickets[0].status === "closed") form.hidden = true;
    } catch (error) { setStatus(error.message || "Xatolik yuz berdi"); }
  }

  toggle.addEventListener("click", async () => {
    const open = panel.hidden;
    setOpen(open);
    if (open && !loading) { loading = true; setStatus("Ulanmoqda…"); await refresh(); loading = false; }
  });
  close.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", event => { if (event.key === "Escape" && !panel.hidden) setOpen(false); });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    const body = input.value.trim();
    if (!body || sendButton.disabled) return;
    sendButton.disabled = true;
    setStatus("Xabar yuborilmoqda…");
    try {
      const data = await invoke({ action: "send_message", ticket_id: ticketId, body });
      if (!data) return;
      ticketId = data.ticket_id;
      input.value = "";
      await refresh();
      setStatus("Xabaringiz saqlandi. Support javobini shu oynada ko‘rasiz.");
    } catch (error) { setStatus(error.message || "Xabar yuborilmadi"); }
    finally { sendButton.disabled = false; }
  });
})();