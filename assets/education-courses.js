/* IDEA LAB Education — public course/cohort discovery and enrolment requests. */
(() => {
  "use strict";
  const $=(id)=>document.getElementById(id);
  const weekdayNames=["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  let client=null;
  let searchTimer=null;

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
  function renderGroups(rows){
    const root=$("courseGroupList");root.replaceChildren();
    if(!rows.length){
      root.append(make("div","education-empty","Bu qidiruv bo‘yicha hozircha ochiq guruh topilmadi. Boshqa fan yoki mavzu nomini qidirib ko‘ring."));
      return;
    }
    rows.forEach(group=>{
      const card=make("article","education-workspace-card");
      const head=make("div","education-record-top");
      const titleBox=make("div","");
      titleBox.append(make("div","education-workspace-hero eyebrow","IDEA LAB · OCHIQ GURUH"));
      titleBox.append(make("h2","",group.course_title));
      titleBox.append(make("p","",group.subject_label+(group.grade_label?" · "+group.grade_label:"")));
      head.append(titleBox,make("span","education-status-pill","Arizalar ochiq"));
      card.append(head);
      card.append(make("p","",group.course_description||"Ustoz tomonidan tuzilgan bosqichma-bosqich kurs."));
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
      const apply=make("button","education-action primary","Bepul sinov uchun so‘rov yuborish");
      apply.type="button";
      apply.addEventListener("click",()=>applyToGroup(group.group_id,apply));
      controls.append(apply);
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
    setStatus(items.length+" ta ochiq guruh topildi. Ariza yuborish bepul; ustoz tasdiqlagach sinov guruhiga qo‘shilasiz.");
  }

  async function applyToGroup(groupId,button){
    button.disabled=true;button.textContent="So‘rov yuborilmoqda…";
    try{
      const auth=window.IDEALAB_AUTH;
      const session=await auth.getSession();
      if(!session?.ok||!session.data?.session?.user?.id){
        location.href="auth.html?next="+encodeURIComponent("education-courses.html");return;
      }
      const result=await client.rpc("idea_lab_apply_to_education_course_group",{
        p_group_id:groupId,p_message:""
      });
      if(result.error){
        const message=result.error.message||"So‘rov yuborilmadi.";
        if(message.includes("Student profile required")){
          setStatus("Guruhga ariza yuborish uchun o‘quvchi kabinetini faollashtiring.",true);
        }else setStatus(message,true);
        button.disabled=false;button.textContent="Bepul sinov uchun so‘rov yuborish";return;
      }
      button.textContent=result.data?.status==="pending"?"So‘rov yuborildi":"So‘rov holati: "+(result.data?.status||"saqlandi");
      setStatus("So‘rovingiz saqlandi. Ustoz ko‘rib chiqqach, kabinetda bildirishnoma olasiz.");
    }catch(error){
      setStatus(error.message||"So‘rov yuborishda xatolik yuz berdi.",true);
      button.disabled=false;button.textContent="Bepul sinov uchun so‘rov yuborish";
    }
  }

  async function init(){
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){setStatus("Katalog xizmati hozircha ulanmagan. Sahifani yangilang.",true);return;}
    client=auth.getClient();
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