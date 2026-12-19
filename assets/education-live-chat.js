/* IDEA LAB — secure session chat; messages are visible only to the teacher and confirmed learners. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let client = null;
  let sessionId = null;
  let role = null;
  let pollHandle = null;
  let activeLoad = null;
  let lastMessageId = null;
  let lifecycle = 0;
  let endedSessionId = null;

  function stop() {
    lifecycle += 1;
    if (pollHandle) window.clearInterval(pollHandle);
    pollHandle = null;
    sessionId = null;
    role = null;
    lastMessageId = null;
  }

  function addStyles() {
    if ($("icChatStyles")) return;
    const style = document.createElement("style");
    style.id = "icChatStyles";
    style.textContent = `
      .ic-chat{margin-top:16px;border-top:1px solid rgba(255,255,255,.1);padding-top:14px}
      .ic-chat h3{margin-bottom:8px}
      .ic-chat-list{height:190px;overflow:auto;display:flex;flex-direction:column;gap:8px;padding:8px;border-radius:10px;background:#090f20}
      .ic-chat-item{font-size:11px;line-height:1.45;overflow-wrap:anywhere;color:#e7eaff}
      .ic-chat-meta{display:block;color:#9da8c4;font-size:10px;margin-bottom:2px}
      .ic-chat-form{display:flex;gap:6px;margin-top:8px}
      .ic-chat-form input{min-width:0;flex:1;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:#080d1a;color:#fff;padding:9px;font-size:12px}
      .ic-chat-form button{border:0;border-radius:8px;background:#6846a8;color:#fff;padding:8px 10px;font-weight:700;font-size:11px}
      .ic-chat-hint{font-size:10px;color:#9da8c4;margin-top:6px;min-height:14px}
    `;
    document.head.append(style);
  }

  function ensurePanel() {
    const side = document.querySelector("#ideaClassroomDialog .ic-side");
    if (!side || $("icChatPanel")) return;
    addStyles();
    const panel = document.createElement("section");
    panel.id = "icChatPanel";
    panel.className = "ic-chat";
    const heading = document.createElement("h3");
    heading.textContent = "Dars chati";
    const list = document.createElement("div");
    list.id = "icChatList";
    list.className = "ic-chat-list";
    list.setAttribute("role", "log");
    list.setAttribute("aria-live", "polite");
    const form = document.createElement("form");
    form.id = "icChatForm";
    form.className = "ic-chat-form";
    const input = document.createElement("input");
    input.id = "icChatInput";
    input.type = "text";
    input.maxLength = 2000;
    input.autocomplete = "off";
    input.placeholder = "Xabar yozing…";
    input.setAttribute("aria-label", "Chat xabari");
    const send = document.createElement("button");
    send.type = "submit";
    send.textContent = "Yuborish";
    form.append(input, send);
    const hint = document.createElement("p");
    hint.id = "icChatHint";
    hint.className = "ic-chat-hint";
    panel.append(heading, list, form, hint);
    side.append(panel);
    form.addEventListener("submit", sendMessage);
  }

  function hint(text, error = false) {
    const el = $("icChatHint");
    if (!el) return;
    el.textContent = text || "";
    el.style.color = error ? "#ffaaaa" : "#9da8c4";
  }

  function render(rows) {
    const list = $("icChatList");
    if (!list) return;
    const atBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
    const fragment = document.createDocumentFragment();
    if (!rows.length) {
      const empty = document.createElement("p");
      empty.className = "ic-chat-hint";
      empty.textContent = "Hozircha xabar yo‘q. Birinchi xabarni yuboring.";
      fragment.append(empty);
    }
    for (const row of rows) {
      const item = document.createElement("article");
      item.className = "ic-chat-item";
      const meta = document.createElement("span");
      meta.className = "ic-chat-meta";
      const date = new Date(row.created_at);
      const time = Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("uz-UZ", { hour: "2-digit", minute: "2-digit" }).format(date);
      meta.textContent = (row.sender_display_name || "Ishtirokchi") + (time ? " · " + time : "");
      const body = document.createElement("span");
      body.textContent = row.body;
      item.append(meta, body);
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    if (atBottom || !lastMessageId) list.scrollTop = list.scrollHeight;
    lastMessageId = rows.at(-1)?.id || null;
  }

  async function loadMessages() {
    if (!client || !sessionId) return;
    const requestLifecycle = lifecycle;
    const requestSessionId = sessionId;
    const requestClient = client;
    if (activeLoad && activeLoad.lifecycle === requestLifecycle &&
        activeLoad.sessionId === requestSessionId) return;
    const request = { lifecycle: requestLifecycle, sessionId: requestSessionId };
    activeLoad = request;
    try {
      const result = await requestClient.schema("idea_app").from("education_session_messages")
        .select("id,sender_id,sender_display_name,body,created_at")
        .eq("session_id", requestSessionId)
        .order("created_at", { ascending: true })
        .limit(100);
      if (requestLifecycle !== lifecycle || requestSessionId !== sessionId) return;
      if (result.error) throw result.error;
      render(result.data || []);
      if ($("icChatHint")?.textContent?.startsWith("Chat")) hint("");
    } catch (_) {
      if (requestLifecycle === lifecycle && requestSessionId === sessionId) {
        hint("Chat xabarlarini yuklab bo‘lmadi. Aloqani tekshiring.", true);
      }
    } finally {
      if (activeLoad === request) activeLoad = null;
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const input = $("icChatInput");
    const button = $("icChatForm")?.querySelector("button");
    const body = (input?.value || "").trim();
    if (!body || !sessionId || !client) return;
    if (body.length > 2000) { hint("Xabar 2000 belgidan oshmasligi kerak.", true); return; }
    const requestLifecycle = lifecycle;
    const requestSessionId = sessionId;
    const requestClient = client;
    if (button) button.disabled = true;
    try {
      const result = await requestClient.schema("idea_app").from("education_session_messages")
        .insert({ session_id: requestSessionId, body });
      if (requestLifecycle !== lifecycle || requestSessionId !== sessionId) return;
      if (result.error) throw result.error;
      input.value = "";
      hint("Xabar yuborildi.");
      await loadMessages();
    } catch (error) {
      if (requestLifecycle === lifecycle && requestSessionId === sessionId) {
        hint(error?.message || "Xabar yuborilmadi. Darsga kirish huquqini tekshiring.", true);
      }
    } finally {
      if (requestLifecycle === lifecycle && button) button.disabled = false;
      if (requestLifecycle === lifecycle) input?.focus();
    }
  }

  async function start(detail) {
    stop();
    const currentLifecycle = lifecycle;
    const auth = window.IDEALAB_AUTH;
    client = auth?.getClient?.() || null;
    if (!client || !detail?.sessionId || !["teacher", "student"].includes(detail.role)) return;
    sessionId = detail.sessionId;
    role = detail.role;
    endedSessionId = null;
    if ($("icChatInput")) $("icChatInput").disabled = false;
    if ($("icChatForm")?.querySelector("button")) $("icChatForm").querySelector("button").disabled = false;
    ensurePanel();
    hint("Chat yuklanmoqda…");
    await loadMessages();
    if (currentLifecycle !== lifecycle || !sessionId) return;
    pollHandle = window.setInterval(loadMessages, 5000);
  }

  function markEnded(detail) {
    if (!detail?.sessionId || detail.sessionId !== sessionId) return;
    endedSessionId = detail.sessionId;
    stop();
    if ($("icChatInput")) $("icChatInput").disabled = true;
    const send = $("icChatForm")?.querySelector("button");
    if (send) send.disabled = true;
    if ($("icChatList")) {
      const notice = document.createElement("p");
      notice.className = "ic-chat-hint";
      notice.textContent = "Ustoz darsni yakunladi. Ushbu dars chati yopildi.";
      $("icChatList").append(notice);
      $("icChatList").scrollTop = $("icChatList").scrollHeight;
    }
    hint("Dars yakunlangan. Xabar yuborish yopildi.");
  }
  window.addEventListener("idea:classroom-connected", (event) => { start(event.detail); });
  window.addEventListener("idea:classroom-ended", (event) => markEnded(event.detail));
  window.addEventListener("idea:classroom-disconnected", stop);
})();
