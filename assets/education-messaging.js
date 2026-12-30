/* IDEA LAB Education — private messages attached to an existing lesson request. */
(() => {
  "use strict";
  const style = document.createElement("style");
  style.textContent = [
    ".education-chat{margin-top:12px;border:1px solid rgba(150,103,255,.22);border-radius:13px;background:rgba(8,12,25,.58);padding:12px}",
    ".education-chat-toggle{margin-top:10px;min-height:38px;padding:8px 12px;border:1px solid rgba(150,103,255,.42);border-radius:9px;background:rgba(112,72,207,.16);color:#e8ddff;font:700 11px Inter,system-ui;cursor:pointer}",
    ".education-chat-log{display:grid;gap:8px;max-height:300px;overflow:auto;padding:4px 2px 10px}",
    ".education-chat-message{max-width:92%;padding:9px 11px;border:1px solid rgba(255,255,255,.08);border-radius:11px;background:rgba(255,255,255,.045);justify-self:start;overflow-wrap:anywhere}",
    ".education-chat-message.own{justify-self:end;border-color:rgba(150,103,255,.25);background:rgba(112,72,207,.16)}",
    ".education-chat-message p{margin:0;white-space:pre-wrap;font-size:12px}",
    ".education-chat-meta{display:block;margin-top:5px;color:#9da6c1;font-size:9px}",
    ".education-chat-compose{display:grid;gap:8px;margin-top:10px}",
    ".education-chat-compose textarea{width:100%;min-height:74px;resize:vertical;padding:10px;border:1px solid rgba(255,255,255,.13);border-radius:9px;background:#0b1020;color:#f5f6ff;font:12px/1.5 Inter,system-ui}",
    ".education-chat-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}",
    ".education-chat-actions button{min-height:34px;padding:7px 11px;border:1px solid rgba(150,103,255,.35);border-radius:8px;background:rgba(112,72,207,.2);color:#eee7ff;font:700 10px Inter,system-ui;cursor:pointer}",
    ".education-chat-status{margin:0;color:#aeb5ca;font-size:10px}"
  ].join("");
  document.head.append(style);

  const make = (tag, className, value) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const timeLabel = (value) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("uz-UZ", {dateStyle:"medium",timeStyle:"short"}).format(date);
  };

  function attach(card, client, request) {
    const isTrialBooking = Boolean(request.booking_id);
    const conversationId = isTrialBooking ? request.booking_id : request.request_id;
    const listRpc = isTrialBooking ? "idea_lab_list_education_trial_messages" : "idea_lab_list_education_lesson_messages";
    const sendRpc = isTrialBooking ? "idea_lab_send_education_trial_message" : "idea_lab_send_education_lesson_message";
    const readRpc = isTrialBooking ? "idea_lab_mark_education_trial_messages_read" : "idea_lab_mark_education_lesson_messages_read";
    const rpcId = isTrialBooking ? {p_booking_id:conversationId} : {p_request_id:conversationId};
    const readOnly = isTrialBooking ? request.status !== "booked" : !["pending","accepted"].includes(request.status);
    const toggle = make("button","education-chat-toggle",readOnly ? "Xabarlar tarixi" : "Xabar yozish");
    toggle.type = "button";
    toggle.setAttribute("aria-expanded","false");
    const panel = make("section","education-chat");
    panel.hidden = true;
    const status = make("p","education-chat-status","Suhbat hali ochilmagan.");
    const log = make("div","education-chat-log");
    log.setAttribute("aria-live","polite");
    const actions = make("div","education-chat-actions");
    const refresh = make("button","","Yangilash");
    refresh.type = "button";
    actions.append(refresh);
    const form = make("form","education-chat-compose");
    const input = make("textarea","");
    input.maxLength = 2000;
    input.placeholder = readOnly ? "Bu suhbat faqat tarix sifatida ko‘rinadi." : "Xabaringizni yozing (2000 belgigacha)…";
    input.setAttribute("aria-label","Ustoz yoki o‘quvchiga xabar");
    input.disabled = readOnly;
    const send = make("button","","Yuborish");
    send.type = "submit";
    send.disabled = readOnly;
    if (!readOnly) form.append(input,send);
    panel.append(status,log,actions);
    if (!readOnly) panel.append(form);
    card.append(toggle,panel);

    let opened = false;
    let loading = false;
    let pollTimer = null;
    async function loadMessages(silent = false) {
      if (loading) return;
      loading = true;
      refresh.disabled = true;
      if (!silent) status.textContent = "Xabarlar yuklanmoqda…";
      try {
        const result = await client.rpc(listRpc,rpcId);
        if (result?.error || !Array.isArray(result?.data)) throw result?.error || new Error("Invalid response");
        const session = await window.IDEALAB_AUTH.getSession();
        const userId = session?.data?.session?.user?.id;
        if (!userId) throw new Error("Authentication required");
        log.replaceChildren();
        if (!result.data.length) log.append(make("p","education-chat-status","Bu suhbatda hali xabar yo‘q. Birinchi xabarni yuboring."));
        result.data.forEach((message) => {
          const own = message.sender_id === userId;
          const bubble = make("article","education-chat-message"+(own ? " own" : ""));
          bubble.append(make("p","",message.body));
          const meta = (own ? "Siz · " : (request.role === "teacher" ? "O‘quvchi · " : "Ustoz · "))
            + timeLabel(message.created_at) + (own && message.read_at ? " · O‘qildi" : "");
          bubble.append(make("small","education-chat-meta",meta));
          log.append(bubble);
        });
        log.scrollTop = log.scrollHeight;
        const marked = await client.rpc(readRpc,rpcId);
        if (marked?.error) throw marked.error;
        window.dispatchEvent(new Event("idea:education-messages-read"));
        status.textContent = readOnly ? "Suhbat tarixi. Yangi xabar yuborish yopiq." : isTrialBooking ? "Faqat shu sinov darsi ishtirokchilari ko‘ra oladi." : "Faqat shu dars so‘rovi ishtirokchilari ko‘ra oladi.";
      } catch (_) {
        if (!silent) status.textContent = "Xabarlar yuklanmadi. Ulanishni tekshirib, qayta urinib ko‘ring.";
      } finally {
        loading = false;
        refresh.disabled = false;
      }
    }
    toggle.addEventListener("click",async()=>{
      opened=!opened;
      panel.hidden=!opened;
      toggle.setAttribute("aria-expanded",String(opened));
      if(opened){
        toggle.textContent="Suhbatni yopish";
        await loadMessages();
        if (pollTimer) window.clearInterval(pollTimer);
        pollTimer = window.setInterval(() => {
          if (opened && document.visibilityState !== "hidden") void loadMessages(true);
        }, 5000);
      } else {
        toggle.textContent=readOnly ? "Xabarlar tarixi" : "Xabar yozish";
        if (pollTimer) window.clearInterval(pollTimer);
        pollTimer = null;
      }
    });
    refresh.addEventListener("click",loadMessages);
    form.addEventListener("submit",async(event)=>{
      event.preventDefault();
      if(loading)return;
      const body=input.value.trim();
      if(!body){status.textContent="Xabar matnini kiriting.";input.focus();return;}
      if(body.length>2000){status.textContent="Xabar 2000 belgidan oshmasligi kerak.";return;}
      send.disabled=true;input.disabled=true;status.textContent="Xabar yuborilmoqda…";
      try{
        const result=await client.rpc(sendRpc,{...rpcId,p_body:body});
        if(result?.error)throw result.error;
        input.value="";
        await loadMessages();
      }catch(_){
        status.textContent="Xabar yuborilmadi. So‘rov holati va internet aloqasini tekshiring.";
      }finally{send.disabled=false;input.disabled=false;}
    });
  }

  window.IDEALAB_EDUCATION_CHAT = {attach};
})();
