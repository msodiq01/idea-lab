/* IDEA LAB Education — member-gated private cohort room. */
(() => {
  "use strict";
  const $=(id)=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const groupId=params.get("id")||"";
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const weekdayNames=["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  let client=null,activeUserId=null,currentGroup=null,pollTimer=null,busy=false;
  const make=(tag,className,value)=>{
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(value!==undefined&&value!==null)el.textContent=String(value);
    return el;
  };
  function setStatus(message,error=false){
    const el=$("groupRoomStatus");el.textContent=message;el.classList.toggle("error",Boolean(error));
  }
  function formatTime(value){
    try{return new Intl.DateTimeFormat("uz-UZ",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Tashkent"}).format(new Date(value));}
    catch(_){return String(value||"");}
  }
  function renderGroup(group){
    currentGroup=group;
    $("groupRoomTitle").textContent=group.title||"Guruh xonasi";
    $("groupRoomSubtitle").textContent=(group.course_title||"Kurs")+" · "+(group.level_title||"Daraja")+" · "+(group.subject_label||"Ta’lim yo‘nalishi");
    $("groupMemberStatus").textContent=group.teacher_owner?"Ustoz":group.member_status==="trial"?"Bepul sinov a’zosi":"Rasmiy guruh a’zosi";
    const info=$("groupCourseInfo");info.replaceChildren();
    const rows=[
      ["Kurs",group.course_title],
      ["Yo‘nalish",group.subject_label],
      ["Daraja",group.level_title],
      ["Guruh",group.title],
      ["A’zolar",group.member_count+" / "+group.capacity],
      ["Holat",group.status==="active"?"Faol":group.status==="trial"?"Sinov":"Yig‘ilish"]
    ];
    rows.forEach(([label,value])=>{
      const entry=make("div","education-schedule-item");
      entry.append(make("b","",label),make("span","",value||"—"));info.append(entry);
    });
    const schedule=$("groupScheduleInfo");schedule.replaceChildren();
    const rules=Array.isArray(group.schedule_rules)?group.schedule_rules:[];
    if(!rules.length){schedule.append(make("div","education-empty","Haftalik jadval hali belgilanmagan."));return;}
    rules.forEach(rule=>{
      const entry=make("div","education-schedule-item");
      entry.append(make("b","",(rule.session_type==="lecture"?"Ma’ruza":"Amaliy")+" · "+weekdayNames[Number(rule.weekday)]),
        make("span","",rule.starts_at+" · "+rule.duration_minutes+" daqiqa"));
      schedule.append(entry);
    });
  }

  function renderMessages(rows){
    const root=$("groupMessages");
    const atBottom=root.scrollHeight-root.scrollTop-root.clientHeight<90;
    root.replaceChildren();
    if(!rows.length){root.append(make("div","education-empty","Guruhda hali xabar yo‘q. Birinchi xabarni yuboring."));return;}
    rows.forEach(message=>{
      const own=message.sender_user_id===activeUserId;
      const bubble=make("article","education-chat-message"+(own?" mine":""));
      bubble.append(make("strong","",own?"Siz":message.sender_name||"Ishtirokchi"));
      bubble.append(make("p","",message.body||"Biriktirilgan fayl"));
      bubble.append(make("time","",formatTime(message.created_at)));
      root.append(bubble);
    });
    if(atBottom)root.scrollTop=root.scrollHeight;
  }

  async function loadMessages(silent=false){
    const result=await client.rpc("idea_lab_list_education_course_group_messages",{p_group_id:groupId,p_limit:80});
    if(result.error){
      if(!silent)setStatus(result.error.message||"Guruh xabarlarini yuklab bo‘lmadi.",true);
      return;
    }
    renderMessages(Array.isArray(result.data)?result.data:[]);
  }

  async function sendMessage(event){
    event.preventDefault();
    if(busy)return;
    const field=$("groupMessageText"),button=$("sendGroupMessage"),value=field.value.trim();
    if(!value)return;
    busy=true;button.disabled=true;button.textContent="Yuborilmoqda…";
    try{
      const result=await client.rpc("idea_lab_send_education_course_group_message",{p_group_id:groupId,p_body:value});
      if(result.error)throw result.error;
      field.value="";
      await loadMessages();
      setStatus("Xabar guruhga yuborildi.");
    }catch(error){setStatus(error.message||"Xabar yuborilmadi.",true);}
    finally{busy=false;button.disabled=false;button.textContent="Yuborish";field.focus();}
  }

  async function init(){
    if(!uuid.test(groupId)){setStatus("Guruh manzili noto‘g‘ri.",true);return;}
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){setStatus("Akkaunt xizmati ulanmagan.",true);return;}
    client=auth.getClient();
    const session=await auth.getSession();
    if(!session?.ok||!session.data?.session?.user?.id){
      location.replace("auth.html?next="+encodeURIComponent("education-group.html?id="+groupId));return;
    }
    activeUserId=session.data.session.user.id;
    const result=await client.rpc("idea_lab_list_my_education_courses_and_groups");
    if(result.error)throw result.error;
    const groups=Array.isArray(result.data?.groups)?result.data.groups:[];
    const group=groups.find(item=>item.group_id===groupId);
    if(!group){
      setStatus("Bu guruh siz uchun yopiq. Xonaga faqat guruh ustozlari va qabul qilingan a’zolar kira oladi.",true);
      $("groupMessages").replaceChildren(make("div","education-empty","Guruh xonasi siz uchun ochiq emas."));
      $("groupMessageForm").hidden=true;
      return;
    }
    renderGroup(group);
    await loadMessages();
    setStatus("Guruh xonasi ochildi. Xabarlar faqat shu guruh a’zolariga ko‘rinadi.");
    $("groupMessageForm").addEventListener("submit",sendMessage);
    $("groupMessageText").addEventListener("keydown",(event)=>{
      if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();$("groupMessageForm").requestSubmit();}
    });
    pollTimer=window.setInterval(()=>loadMessages(true),7000);
    window.addEventListener("pagehide",()=>{if(pollTimer)clearInterval(pollTimer);},{once:true});
  }
  init().catch(error=>setStatus(error.message||"Guruh xonasini ochib bo‘lmadi.",true));
})();