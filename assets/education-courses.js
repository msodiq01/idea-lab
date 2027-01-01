/* IDEA LAB Education — public course/cohort discovery and enrolment requests. */
(() => {
  "use strict";
  const $=(id)=>document.getElementById(id);
  const weekdayNames=["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  let client=null;
  let searchTimer=null;
  let signedInUserId=null;
  let currentGroups=[];
  let myApplications=new Map();
  let myMemberships=new Map();

  const make=(tag,className,value)=>{
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(value!==undefined&&value!==null)el.textContent=String(value);
    return el;
  };
  const setStatus=(message,error=false)=>{
    const status=$("courseDirectoryStatus");
    status.textContent=message;
    status.classList.toggle("error",Boolean(error));
  };
  function scheduleText(rules){
    if(!Array.isArray(rules)||!rules.length)return "Jadval hozircha kiritilmagan";
    return rules.map(r=>(r.session_type==="lecture"?"Ma’ruza":"Amaliy")+" · "+weekdayNames[Number(r.weekday)]+" · "+r.starts_at).join("  /  ");
  }

  async function refreshMyGroupState(){
    if(!signedInUserId)return false;
    try{
      const result=await client.rpc("idea_lab_list_my_education_courses_and_groups");
      if(result.error)return false;
      const apps=Array.isArray(result.data?.applications)?result.data.applications:[];
      const groups=Array.isArray(result.data?.groups)?result.data.groups:[];
      myApplications=new Map(
        apps.filter(app=>app.learner_user_id===signedInUserId)
          .map(app=>[app.group_id,app])
      );
      myMemberships=new Map(
        groups.filter(group=>!group.teacher_owner&&["trial","active"].includes(group.member_status))
          .map(group=>[group.group_id,group])
      );
      return true;
    }catch(_){
      return false;
    }
  }

  function renderGroups(rows){
    currentGroups=Array.isArray(rows)?rows:[];
    const root=$("courseGroupList");root.replaceChildren();
    if(!currentGroups.length){
      root.append(make("div","education-empty","Bu qidiruv bo‘yicha hozircha ochiq guruh topilmadi. Boshqa fan yoki mavzu nomini qidirib ko‘ring."));
      return;
    }
    currentGroups.forEach(group=>{
      const application=myApplications.get(group.group_id);
      const membership=myMemberships.get(group.group_id);
      const card=make("article","education-workspace-card");
      const head=make("div","education-record-top");
      const titleBox=make("div","");
      titleBox.append(make("div","eyebrow","IDEA LAB · OCHIQ GURUH"));
      titleBox.append(make("h2","",group.course_title));
      titleBox.append(make("p","",group.subject_label+(group.grade_label?" · "+group.grade_label:"")));
      let badge="Arizalar ochiq";
      if(membership?.member_status==="active")badge="Rasmiy a’zo";
      else if(membership?.member_status==="trial")badge="Sinov a’zosi";
      else if(application?.status==="pending")badge="So‘rov yuborilgan";
      else if(application?.status==="accepted_trial")badge="Sinovga qabul";
      else if(application?.status==="rejected")badge="Oldingi so‘rov rad etilgan";
      else if(application?.status==="withdrawn")badge="Oldingi sinov yakunlangan";
      head.append(titleBox,make("span","education-status-pill",badge));
      card.append(head);
      card.append(make("p","",group.course_description||"Ustoz tomonidan tuzilgan bosqichma-bosqich kurs."));
      const levelEntryGranted=["unlocked","in_progress","completed"].includes(group.learner_level_status);
      if(Number(group.level_number)>1){
        card.append(make("p","education-level-exam-hint",
          !group.assessment_ready
            ?"Bu daraja uchun ustoz imtihon savollarini hali tayyorlamagan. Keyinroq qayta urinib ko‘ring."
            :levelEntryGranted
              ?"Siz bu darajaga kirish huquqini olgansiz. Endi guruhga ariza yuborishingiz mumkin."
              :"Bu darajaga kirishdan oldin bilim darajangiz qisqa imtihon orqali aniqlanadi."
        ));
      }
      const chips=make("div","education-record-meta");
      chips.append(
        make("span","",group.level_number+"-daraja · "+group.level_title),
        make("span","",group.group_title),
        make("span","",group.member_count+" / "+group.capacity+" o‘quvchi"),
        make("span","", "Ustoz: "+(group.teacher_display_name||"IDEA LAB ustoz"))
      );
      card.append(chips);
      const schedule=make("div","education-record");
      schedule.style.marginTop="12px";
      schedule.append(make("h3","","Haftalik jadval"),make("p","",scheduleText(group.schedule_rules)));
      card.append(schedule);

      const controls=make("div","education-group-toolbar");
      if(membership){
        const room=make("a","education-action primary","Guruh xonasiga kirish →");
        room.href="education-group.html?id="+encodeURIComponent(group.group_id);
        controls.append(room);
      }else if(application?.status==="pending"){
        const pending=make("button","education-action","So‘rov ustoz ko‘rib chiqishida");
        pending.type="button";pending.disabled=true;
        controls.append(pending);
      }else if(Number(group.level_number)>1&&!group.assessment_ready){
        const waiting=make("button","education-action","Imtihon savollari tayyorlanmoqda");
        waiting.type="button";waiting.disabled=true;
        controls.append(waiting);
      }else{
        const needsPlacement=Number(group.level_number)>1&&!levelEntryGranted;
        const label=needsPlacement
          ?"Darajani aniqlash imtihonini topshirish"
          :Number(group.level_number)>1
            ?"Guruhga ariza yuborish"
            :application?.status==="rejected"
              ?"Qayta sinov so‘rovini yuborish"
              :application?.status==="withdrawn"
                ?"Yangi sinov so‘rovini yuborish"
                :"Bepul sinov uchun so‘rov yuborish";
        const apply=make("button","education-action primary",label);
        apply.type="button";
        if(needsPlacement){
          apply.addEventListener("click",()=>{
            location.href="education-course-level-exam.html?level_id="+encodeURIComponent(group.level_id)+"&group_id="+encodeURIComponent(group.group_id);
          });
        }else{
          apply.addEventListener("click",()=>applyToGroup(group.group_id,apply));
        }
        controls.append(apply);
      }
      card.append(controls);
      root.append(card);
    });
  }

  async function load(search=""){
    setStatus("Ochiq guruhlar tekshirilmoqda…");
    const result=await client.rpc("idea_lab_list_public_education_course_groups",{
      p_search:search||null,p_limit:48,p_offset:0
    });
    if(result.error){setStatus(result.error.message||"Guruhlarni yuklab bo‘lmadi.",true);renderGroups([]);return;}
    const items=Array.isArray(result.data?.items)?result.data.items:[];
    renderGroups(items);
    const personalNote=signedInUserId
      ? " Siz yuborgan arizalar va a’zolik holatingiz kartalarda ko‘rsatiladi."
      : " Akkauntga kirganingizdan so‘ng ariza yuborishingiz mumkin.";
    setStatus(items.length+" ta ochiq guruh topildi. Ariza yuborish bepul; ustoz tasdiqlagach sinov guruhiga qo‘shilasiz."+personalNote);
  }

  async function applyToGroup(groupId,button){
    const originalText=button.textContent;
    button.disabled=true;button.textContent="So‘rov yuborilmoqda…";
    try{
      const auth=window.IDEALAB_AUTH;
      const session=await auth.getSession();
      if(!session?.ok||!session.data?.session?.user?.id){
        location.href="auth.html?next="+encodeURIComponent("education-courses.html");return;
      }
      signedInUserId=session.data.session.user.id;
      const quickLink=$("myGroupsQuickLink");if(quickLink)quickLink.hidden=false;
      const result=await client.rpc("idea_lab_apply_to_education_course_group",{
        p_group_id:groupId,p_message:""
      });
      if(result.error){
        const message=result.error.message||"So‘rov yuborilmadi.";
        if(message.includes("Student profile required")){
          setStatus("Guruhga ariza yuborish uchun o‘quvchi kabinetini faollashtiring.",true);
        }else if(message.toLowerCase().includes("darajani aniqlash imtihonidan")){
          const group=currentGroups.find(item=>item.group_id===groupId);
          if(group?.level_id){
            const link=make("a","education-action primary","Darajani aniqlash testini topshirish →");
            link.href="education-course-level-exam.html?level_id="+encodeURIComponent(group.level_id)+"&group_id="+encodeURIComponent(group.group_id);
            button.replaceWith(link);
            setStatus("Bu kurs darajasiga kirishdan oldin bilim darajangizni aniqlaymiz. Testdan o‘ting, so‘ng shu guruhga ariza yuboring.");
            return;
          }
          setStatus("Darajani aniqlash testi kerak, ammo daraja ma’lumoti yuklanmadi. Sahifani yangilang.",true);
        }else setStatus(message,true);
        button.disabled=false;button.textContent=originalText;return;
      }
      myApplications.set(groupId,{status:result.data?.status||"pending",group_id:groupId,learner_user_id:signedInUserId});
      await refreshMyGroupState();
      renderGroups(currentGroups);
      setStatus("So‘rovingiz saqlandi. Ustoz qaror qilgach, shu sahifada va bildirishnomalarda holat yangilanadi.");
    }catch(error){
      setStatus(error.message||"So‘rov yuborishda xatolik yuz berdi.",true);
      button.disabled=false;button.textContent=originalText;
    }
  }

  async function init(){
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){setStatus("Katalog xizmati hozircha ulanmagan. Sahifani yangilang.",true);return;}
    client=auth.getClient();
    const session=await auth.getSession();
    if(session?.ok&&session.data?.session?.user?.id){
      signedInUserId=session.data.session.user.id;
      const quickLink=$("myGroupsQuickLink");if(quickLink)quickLink.hidden=false;
      const loaded=await refreshMyGroupState();
      if(!loaded)setStatus("Shaxsiy ariza holatini yuklab bo‘lmadi. Ochiq guruhlar ko‘rsatiladi.",true);
    }
    $("courseSearchForm").addEventListener("submit",async(event)=>{
      event.preventDefault();await load($("courseSearch").value.trim());
    });
    $("clearCourseSearch").addEventListener("click",async()=>{
      $("courseSearch").value="";await load("");
    });
    $("courseSearch").addEventListener("input",()=>{
      clearTimeout(searchTimer);
      searchTimer=setTimeout(()=>load($("courseSearch").value.trim()),300);
    });
    await load(new URLSearchParams(location.search).get("q")||"");
    const q=new URLSearchParams(location.search).get("q");
    if(q)$("courseSearch").value=q;
  }
  init().catch(error=>setStatus(error.message||"Katalogni ishga tushirib bo‘lmadi.",true));
})();
