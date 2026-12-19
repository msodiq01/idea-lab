/* IDEA LAB — LiveKit room chat backed by the existing private lesson-request messaging RPCs. */
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let client = null;
  let sessionId = null;
  let requestId = null;
  let userId = null;
  let pollHandle = null;
  let lifecycle = 0;
  let loading = false;
  let sending = false;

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
      .ic-chat-form button:disabled,.ic-chat-form input:disabled{opacity:.5;cursor:not-allowed}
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
    input.disabled = true;
    const send = document.createElement("button");
    send.type = "submit";
    send.textContent = "Yuborish";
    send.disabled = true;
    form.append(input, send);
    const hint = document.createElement("p");
    hint.id = "icChatHint";
    hint.className = "ic-chat-hint";
    panel.append(heading, list, form, hint);
    side.append(panel);
    form.addEventListener("submit", sendMessage);
  }

  function setHint(message, isError = false) {
    const node = $("icChatHint");
    if (!node) return;
    node.textContent = message || "";
    node.style.color = isError ? "#ffaaaa" : "#9da8c4";
  }

  function setComposerEnabled(enabled) {
    const input = $("icChatInput");
    const button = $("icChatForm")?.querySelector("button");
    if (input) input.disabled = !enabled;
    if (button) button.disabled = !enabled;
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
      const time = Number.isNaN(date.getTime()) ? "" :
        new Intl.DateTimeFormat("uz-UZ", { hour: "2-digit", minute: "2-digit" }).format(date);
      meta.textContent = (row.sender_id === userId ? "Siz" : "Ishtirokchi") + (time ? " · " + time : "");
      const body = document.createElement("span");
      body.textContent = String(row.body || "");
      item.append(meta, body);
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    if (atBottom) list.scrollTop = list.scrollHeight;
  }

  async function loadMessages() {
    if (!client || !requestId || loading) return;
    const requestLifecycle = lifecycle;
    const currentRequestId = requestId;
    const currentClient = client;
    loading = true;
    try {
      const result = await currentClient.rpc("idea_lab_list_education_lesson_messages", {
        p_request_id: currentRequestId
      });
      if (requestLifecycle !== lifecycle || currentRequestId !== requestId) return;
      if (result.error) throw result.error;
      const rows = Array.isArray(result.data) ? result.data : [];
      render(rows);
      await currentClient.rpc("idea_lab_mark_education_lesson_messages_read", {
        p_request_id: currentRequestId
      });
      if (requestLifecycle === lifecycle && $("icChatHint")?.textContent === "Chat yuklanmoqda…") {
        setHint("");
      }
    } catch (_) {
      if (requestLifecycle === lifecycle && currentRequestId === requestId) {
        setHint("Chat xabarlarini yuklab bo‘lmadi. Aloqani tekshiring.", true);
      }
    } finally {
      if (requestLifecycle === lifecycle) loading = false;
    }
  }

  async function sendMessage(event) {
    event.preventDefault();
    const input = $("icChatInput");
    const button = $("icChatForm")?.querySelector("button");
    const body = (input?.value || "").trim();
    if (!body || !requestId || !client || sending) return;
    if (body.length > 2000) {
      setHint("Xabar 2000 belgidan oshmasligi kerak.", true);
      return;
    }
    const requestLifecycle = lifecycle;
    const currentRequestId = requestId;
    const currentClient = client;
    sending = true;
    if (button) button.disabled = true;
    try {
      const result = await currentClient.rpc("idea_lab_send_education_lesson_message", {
        p_request_id: currentRequestId,
        p_body: body
      });
      if (requestLifecycle !== lifecycle || currentRequestId !== requestId) return;
      if (result.error) throw result.error;
      input.value = "";
      setHint("Xabar yuborildi.");
      await loadMessages();
    } catch (_) {
      if (requestLifecycle === lifecycle && currentRequestId === requestId) {
        setHint("Xabar yuborilmadi. Dars suhbatiga kirish huquqini tekshiring.", true);
      }
    } finally {
      if (requestLifecycle === lifecycle) {
        sending = false;
        if (button) button.disabled = false;
        input?.focus();
      }
    }
  }

  function stop() {
    lifecycle += 1;
    if (pollHandle) window.clearInterval(pollHandle);
    pollHandle = null;
    sessionId = null;
    requestId = null;
    userId = null;
    client = null;
    loading = false;
    sending = false;
    setComposerEnabled(false);
  }

  async function start(detail) {
    stop();
    const currentLifecycle = lifecycle;
    const auth = window.IDEALAB_AUTH;
    client = auth?.getClient?.() || null;
    if (!client || !detail?.sessionId || !detail?.requestId ||
        !["teacher", "student"].includes(detail.role)) return;
    sessionId = detail.sessionId;
    requestId = detail.requestId;
    const sessionResult = await auth.getSession();
    if (currentLifecycle !== lifecycle || !sessionId) return;
    userId = sessionResult?.data?.session?.user?.id || null;
    if (!userId) {
      setHint("Chat uchun akkaunt sessiyasi tasdiqlanmadi.", true);
      return;
    }
    ensurePanel();
    setComposerEnabled(true);
    setHint("Chat yuklanmoqda…");
    await loadMessages();
    if (currentLifecycle !== lifecycle || !requestId) return;
    pollHandle = window.setInterval(loadMessages, 5000);
  }

  function markEnded(detail) {
    if (!detail?.sessionId || detail.sessionId !== sessionId) return;
    stop();
    setComposerEnabled(false);
    const list = $("icChatList");
    if (list) {
      const notice = document.createElement("p");
      notice.className = "ic-chat-hint";
      notice.textContent = "Ustoz darsni yakunladi. Jonli dars chati yopildi.";
      list.append(notice);
      list.scrollTop = list.scrollHeight;
    }
    setHint("Dars yakunlangan. Xabar yuborish yopildi.");
  }

  window.addEventListener("idea:classroom-connected", (event) => { start(event.detail); });
  window.addEventListener("idea:classroom-ended", (event) => markEnded(event.detail));
  window.addEventListener("idea:classroom-disconnected", stop);
})();
