/* IDEA LAB Education — member-gated private cohort room. */
(() => {
  "use strict";
  const $=(id)=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const groupId=params.get("id")||"";
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const weekdayNames=["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  let client=null,activeUserId=null,currentGroup=null,pollTimer=null,busy=false,groupTopics=[],groupSessions=[];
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

  async function renderMessages(rows){
    const root=$("groupMessages");
    const atBottom=root.scrollHeight-root.scrollTop-root.clientHeight<90;
    root.replaceChildren();
    if(!rows.length){root.append(make("div","education-empty","Guruhda hali xabar yo‘q. Birinchi xabarni yuboring."));return;}
    const rendered=await Promise.all(rows.map(async message=>{
      const own=message.sender_user_id===activeUserId;
      const bubble=make("article","education-chat-message"+(own?" mine":""));
      bubble.append(make("strong","",own?"Siz":message.sender_name||"Ishtirokchi"));
      if(message.body)bubble.append(make("p","",message.body));
      if(message.attachment_path){
        const attachment=make("div","education-chat-attachment");
        const result=await client.storage.from("education-group-media").createSignedUrl(message.attachment_path,3600);
        if(result.error){
          attachment.append(make("span","education-chat-attachment-error","Biriktirilgan faylni ochib bo‘lmadi."));
        }else{
          const url=result.data.signedUrl;
          const type=message.message_type;
          if(type==="image"){
            const preview=document.createElement("img");
            preview.src=url;preview.alt=message.attachment_name||"Guruh rasmi";preview.loading="lazy";
            attachment.append(preview);
          }else if(type==="video"){
            const preview=document.createElement("video");
            preview.src=url;preview.controls=true;preview.preload="metadata";
            attachment.append(preview);
          }else if(type==="audio"){
            const preview=document.createElement("audio");
            preview.src=url;preview.controls=true;preview.preload="metadata";
            attachment.append(preview);
          }
          const link=make("a","education-chat-file-link",message.attachment_name||"Biriktirilgan fayl");
          link.href=url;link.target="_blank";link.rel="noopener noreferrer";
          attachment.append(link);
        }
        bubble.append(attachment);
      }
      bubble.append(make("time","",formatTime(message.created_at)));
      return bubble;
    }));
    rendered.forEach(node=>root.append(node));
    if(atBottom)root.scrollTop=root.scrollHeight;
  }


  function renderGroupTopics(){
    const root=$("groupTopicList");
    root.replaceChildren();
    if(!groupTopics.length){
      root.append(make("div","education-empty","Bu daraja uchun mavzular hali kiritilmagan."));
      return;
    }
    groupTopics.forEach(topic=>{
      const card=make("article","education-group-topic");
      const heading=make("div","education-group-topic-heading");
      heading.append(
        make("span","education-group-topic-number",String(topic.topic_number||"")),
        make("strong","",topic.title||"Mavzu")
      );
      card.append(heading);
      if(topic.description)card.append(make("p","",topic.description));
      if(topic.learning_objective){
        const objective=make("div","education-group-topic-objective");
        objective.append(make("small","","O‘QUV MAQSADI"),make("span","",topic.learning_objective));
        card.append(objective);
      }
      root.append(card);
    });
  }

  function todayInTimezone(timezone){
    return new Intl.DateTimeFormat("en-CA",{timeZone:timezone||"Asia/Tashkent",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  }

  function localTimeToIso(dateText,timeText,timezone){
    const [year,month,day]=dateText.split("-").map(Number);
    const [hour,minute]=timeText.split(":").map(Number);
    const target=Date.UTC(year,month-1,day,hour,minute,0);
    let guess=target;
    for(let i=0;i<3;i++){
      const parts=new Intl.DateTimeFormat("en-US",{
        timeZone:timezone||"Asia/Tashkent",year:"numeric",month:"2-digit",day:"2-digit",
        hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"
      }).formatToParts(new Date(guess));
      const values=Object.fromEntries(parts.filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
      const represented=Date.UTC(Number(values.year),Number(values.month)-1,Number(values.day),
        Number(values.hour),Number(values.minute),Number(values.second));
      guess-=represented-target;
    }
    return new Date(guess).toISOString();
  }

  function populateSessionSlots(){
    const type=$("groupSessionType");
    const slot=$("groupSessionSlot");
    if(!type||!slot||!currentGroup)return;
    slot.replaceChildren();
    const placeholder=make("option","","Mashg‘ulot vaqtini tanlang");
    placeholder.value="";slot.append(placeholder);
    const options=(currentGroup.schedule_rules||[]).filter(rule=>rule.session_type===type.value);
    options.forEach((rule,index)=>{
      const option=make("option","",weekdayNames[Number(rule.weekday)]+" · "+rule.starts_at+" · "+rule.duration_minutes+" daqiqa");
      option.value=String(index);
      slot.append(option);
    });
    slot.disabled=options.length===0;
  }

  function renderCourseSessions(){
    const root=$("groupSessionList");root.replaceChildren();
    if(!groupSessions.length){
      root.append(make("div","education-empty","Hali taqvimga dars qo‘shilmagan. Ustoz haftalik jadvaldagi vaqtni tanlab, mavzuga bog‘langan dars yaratishi mumkin."));
      return;
    }
    groupSessions.forEach(session=>{
      const card=make("article","education-session-record");
      const type=session.session_type==="lecture"?"Ma’ruza":"Amaliy";
      const date=new Date(session.starts_at);
      let when="";
      try{when=new Intl.DateTimeFormat("uz-UZ",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit",timeZone:session.timezone||"Asia/Tashkent"}).format(date);}
      catch(_){when=date.toLocaleString("uz-UZ");}
      card.append(make("h3","",session.topic_title||"Dars mavzusi"));
      card.append(make("p","",type+" · "+when));
      card.append(make("p","",session.participant_count+" nafar qatnashuvchi ro‘yxatda"));
      const actions=make("div","education-session-actions");
      const plan=make("a","","Dars rejasi va imtihon sozlamalari");
      plan.href="education-group-session.html?sessionId="+encodeURIComponent(session.session_id);
      if(currentGroup?.teacher_owner)actions.append(plan);
      const startAt=date.getTime();
      const endAt=new Date(session.ends_at).getTime();
      const now=Date.now();
      const joinable=now>=startAt-15*60*1000&&now<=endAt+30*60*1000;
      const join=make("a",joinable?"primary":"","Jonli sinfxonaga kirish →");
      join.href="education-classroom.html?sessionId="+encodeURIComponent(session.session_id);
      if(!joinable){
        join.removeAttribute("href");
        join.setAttribute("aria-disabled","true");
        join.textContent=now<startAt-15*60*1000?"Dars vaqti yaqinlashganda ochiladi":"Dars oynasi yopilgan";
      }
      actions.append(join);
      card.append(actions);root.append(card);
    });
  }

  async function loadGroupLearning(){
    const [topicsResult,sessionsResult]=await Promise.all([
      client.rpc("idea_lab_list_education_course_group_topics",{p_group_id:groupId}),
      client.rpc("idea_lab_list_my_education_course_group_sessions",{p_group_id:groupId})
    ]);
    if(topicsResult.error)throw topicsResult.error;
    if(sessionsResult.error)throw sessionsResult.error;
    groupTopics=Array.isArray(topicsResult.data)?topicsResult.data:[];
    groupSessions=Array.isArray(sessionsResult.data)?sessionsResult.data:[];
    renderGroupTopics();
    const topicSelect=$("groupSessionTopic");
    topicSelect.replaceChildren();
    const placeholder=make("option","","Mavzuni tanlang");placeholder.value="";topicSelect.append(placeholder);
    groupTopics.forEach(topic=>{
      const option=make("option","",topic.topic_number+". "+topic.title);
      option.value=topic.topic_id;topicSelect.append(option);
    });
    const form=$("groupSessionCreateForm");
    const canManage=currentGroup?.teacher_owner&&["trial","active"].includes(currentGroup.status);
    form.hidden=!canManage;
    $("groupSessionDate").min=todayInTimezone(currentGroup?.timezone||"Asia/Tashkent");
    const maxDate=new Date(Date.now()+90*24*60*60*1000);
    $("groupSessionDate").max=todayInTimezone(currentGroup?.timezone||"Asia/Tashkent");
    $("groupSessionDate").max=new Intl.DateTimeFormat("en-CA",{timeZone:currentGroup?.timezone||"Asia/Tashkent",year:"numeric",month:"2-digit",day:"2-digit"}).format(maxDate);
    $("groupSessionTimezone").textContent="Vaqt mintaqasi: "+(currentGroup?.timezone||"Asia/Tashkent")+". Sana va vaqt guruh kalendariga muvofiq.";
    populateSessionSlots();
    renderCourseSessions();
  }

  async function createCourseGroupSession(event){
    event.preventDefault();
    const button=$("createGroupSessionButton");
    if(button.disabled)return;
    const topicId=$("groupSessionTopic").value;
    const dateText=$("groupSessionDate").value;
    const type=$("groupSessionType").value;
    const slotIndex=Number($("groupSessionSlot").value);
    const rules=(currentGroup?.schedule_rules||[]).filter(rule=>rule.session_type===type);
    const rule=rules[slotIndex];
    if(!topicId||!dateText||!rule){setStatus("Dars mavzusi, sana va jadvaldagi vaqtni tanlang.",true);return;}
    button.disabled=true;button.textContent="Dars taqvimga qo‘shilmoqda…";
    try{
      const startsAt=localTimeToIso(dateText,rule.starts_at,currentGroup?.timezone||"Asia/Tashkent");
      const result=await client.rpc("idea_lab_create_education_course_group_session",{
        p_group_id:groupId,p_topic_id:topicId,p_session_type:type,p_starts_at:startsAt
      });
      if(result.error)throw result.error;
      setStatus("Dars taqvimga qo‘shildi. Endi uning reja va imtihon savollarini sozlang.");
      $("groupSessionCreateForm").reset();
      populateSessionSlots();
      await loadGroupLearning();
    }catch(error){setStatus(error.message||"Darsni taqvimga qo‘shib bo‘lmadi.",true);}
    finally{button.disabled=false;button.textContent="Darsni taqvimga qo‘shish";}
  }

  async function loadMessages(silent=false){
    const result=await client.rpc("idea_lab_list_education_course_group_messages",{p_group_id:groupId,p_limit:80});
    if(result.error){
      if(!silent)setStatus(result.error.message||"Guruh xabarlarini yuklab bo‘lmadi.",true);
      return;
    }
    await renderMessages(Array.isArray(result.data)?result.data:[]);
  }

  function classifyFile(file){
    const type=file.type||"";
    if(type.startsWith("image/")&&["image/jpeg","image/png","image/webp","image/gif"].includes(type))return "image";
    if(type.startsWith("video/")&&["video/mp4","video/webm"].includes(type))return "video";
    if(type.startsWith("audio/")&&["audio/webm","audio/ogg","audio/mpeg","audio/wav"].includes(type))return "audio";
    if(type==="application/pdf")return "file";
    throw new Error("Bu fayl turi qo‘llab-quvvatlanmaydi. Rasm, MP4/WebM video, audio yoki PDF yuboring.");
  }

  async function sendMessage(event){
    event.preventDefault();
    if(busy)return;
    const field=$("groupMessageText"),fileInput=$("groupMessageFile");
    const button=$("sendGroupMessage"),value=field.value.trim(),file=fileInput.files?.[0]||null;
    if(!value&&!file)return;
    if(file&&file.size>25*1024*1024){setStatus("Fayl hajmi 25 MB dan oshmasligi kerak.",true);return;}
    busy=true;button.disabled=true;button.textContent="Yuborilmoqda…";
    let uploadedPath=null;
    try{
      let attachmentPath=null,attachmentType="text";
      if(file){
        attachmentType=classifyFile(file);
        const cleanName=file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g,"_").slice(-120)||"attachment";
        const extension=(cleanName.match(/\.([a-zA-Z0-9]{1,8})$/)||[])[1]||"bin";
        uploadedPath=groupId+"/"+activeUserId+"/"+crypto.randomUUID()+"."+extension;
        const upload=await client.storage.from("education-group-media").upload(uploadedPath,file,{contentType:file.type,upsert:false});
        if(upload.error)throw upload.error;
        attachmentPath=uploadedPath;
      }
      const result=await client.rpc("idea_lab_send_education_course_group_message",{
        p_group_id:groupId,p_body:value,p_attachment_path:attachmentPath,
        p_attachment_name:file?.name||null,p_message_type:attachmentType
      });
      if(result.error)throw result.error;
      field.value="";fileInput.value="";
      $("groupMessageFileName").textContent="25 MB gacha";
      await loadMessages();
      setStatus(file?"Xabar va biriktirma guruhga yuborildi.":"Xabar guruhga yuborildi.");
    }catch(error){
      if(uploadedPath)await client.storage.from("education-group-media").remove([uploadedPath]).catch(()=>{});
      setStatus(error.message||"Xabar yuborilmadi.",true);
    }finally{
      busy=false;button.disabled=false;button.textContent="Yuborish";field.focus();
    }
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
    await loadGroupLearning();
    await loadMessages();
    setStatus("Guruh xonasi ochildi. Guruh darslari, taqvim va xabarlar faqat a’zolarga ko‘rinadi.");
    $("groupMessageForm").addEventListener("submit",sendMessage);
    $("groupMessageFile").addEventListener("change",()=>{$("groupMessageFileName").textContent=$("groupMessageFile").files?.[0]?.name||"25 MB gacha";});
    $("groupSessionCreateForm").addEventListener("submit",createCourseGroupSession);
    $("groupSessionType").addEventListener("change",populateSessionSlots);
    $("groupMessageText").addEventListener("keydown",(event)=>{
      if(event.key==="Enter"&&!event.shiftKey){event.preventDefault();$("groupMessageForm").requestSubmit();}
    });
    pollTimer=window.setInterval(()=>loadMessages(true),7000);
    window.addEventListener("pagehide",()=>{if(pollTimer)clearInterval(pollTimer);},{once:true});
  }
  init().catch(error=>setStatus(error.message||"Guruh xonasini ochib bo‘lmadi.",true));
})();