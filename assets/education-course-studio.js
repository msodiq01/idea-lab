/* IDEA LAB Education — teacher course, level and cohort workspace. */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const weekdayNames = ["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  const levelsRoot = $("courseLevels");
  const scheduleRoot = $("groupSchedule");
  const statusBox = $("studioStatus");
  const days = weekdayNames.map((name,index)=>({value:String(index),label:name}));
  let client = null;
  let snapshot = {courses:[],groups:[],applications:[]};
  let levelCounter = 0;

  const node = (tag, className, value) => {
    const el=document.createElement(tag);
    if(className) el.className=className;
    if(value!==undefined && value!==null) el.textContent=String(value);
    return el;
  };
  const setStatus=(message,error=false)=>{
    statusBox.textContent=message;
    statusBox.classList.toggle("error",Boolean(error));
  };
  const makeField=(labelText,control,id,wide=false)=>{
    const wrap=node("div","education-field"+(wide?" wide":""));
    const label=node("label","",labelText);
    label.htmlFor=id;
    control.id=id;
    wrap.append(label,control);
    return wrap;
  };
  const input=(type,placeholder,value="")=>{
    const el=document.createElement("input");
    el.type=type; el.placeholder=placeholder; el.value=value;
    return el;
  };
  const textarea=(placeholder)=>{
    const el=document.createElement("textarea");
    el.placeholder=placeholder;
    return el;
  };
  const smallButton=(text,className,action)=>{
    const b=node("button","education-small-button"+(className?" "+className:""),text);
    b.type="button"; b.addEventListener("click",action); return b;
  };

  function addTopic(levelCard,initial=false){
    const list=levelCard.querySelector(".education-topic-editor");
    const index=list.children.length+1;
    const row=node("div","education-topic-row");
    const title=input("text","Masalan: Tarixiy manbalar");
    title.maxLength=160; title.required=true;
    const description=input("text","Qisqacha mazmuni");
    description.maxLength=2000;
    const objective=input("text","Mavzuni o‘rganishdan kutiladigan natija");
    objective.maxLength=1500;
    row.append(
      makeField("Mavzu "+index,title,"topic-title-"+levelCard.dataset.levelKey+"-"+index),
      makeField("Qisqacha izoh",description,"topic-description-"+levelCard.dataset.levelKey+"-"+index),
      makeField("O‘quv maqsadi",objective,"topic-objective-"+levelCard.dataset.levelKey+"-"+index,true),
      smallButton("Mavzuni o‘chirish","danger",()=>{row.remove();renumberTopics(levelCard);})
    );
    row.dataset.topic="true";
    list.append(row);
    if(!initial) title.focus();
  }

  function renumberTopics(levelCard){
    [...levelCard.querySelectorAll(".education-topic-row")].forEach((row,i)=>{
      const label=row.querySelector("label");
      if(label) label.textContent="Mavzu "+(i+1);
    });
  }

  function addLevel(initial=false){
    const number=++levelCounter;
    const card=node("section","education-level-editor");
    card.dataset.levelKey=String(number);
    const head=node("div","education-level-editor-head");
    const label=node("span","education-level-number","DARAJA "+number);
    const remove=smallButton("Darajani o‘chirish","danger",()=>{
      card.remove();renumberLevels();
    });
    head.append(label,remove);

    const form=node("div","education-form-grid");
    const title=input("text",number===1?"Boshlang‘ich daraja":"Keyingi daraja",number===1?"1-daraja — Boshlang‘ich":"");
    title.maxLength=100;title.required=true;
    const pass=input("number","70","70");pass.min="40";pass.max="100";pass.required=true;
    const description=textarea("Bu darajada o‘quvchi nimalarni o‘rganadi?");
    description.maxLength=1500;
    form.append(
      makeField("Daraja nomi",title,"level-title-"+number),
      makeField("O‘tish bali (%)",pass,"level-pass-"+number),
      makeField("Daraja tavsifi",description,"level-description-"+number,true)
    );
    const topics=node("div","education-topic-editor");
    const topicHead=node("div","education-inline-actions");
    topicHead.append(node("span","education-level-number","DARJA MAVZULARI"),
      smallButton("+ Mavzu qo‘shish","",()=>addTopic(card)));
    card.append(head,form,topicHead,topics);
    levelsRoot.append(card);
    addTopic(card,true);
    if(!initial) title.focus();
  }

  function renumberLevels(){
    [...levelsRoot.querySelectorAll(".education-level-editor")].forEach((card,i)=>{
      const label=card.querySelector(".education-level-number");
      if(label) label.textContent="DARAJA "+(i+1);
    });
  }

  function collectLevels(){
    const cards=[...levelsRoot.querySelectorAll(".education-level-editor")];
    if(!cards.length) throw new Error("Kamida bitta daraja kiriting.");
    return cards.map((card)=>{
      const title=card.querySelector('input[id^="level-title-"]').value.trim();
      const pass=Number(card.querySelector('input[id^="level-pass-"]').value);
      const description=card.querySelector('textarea[id^="level-description-"]').value.trim();
      const topics=[...card.querySelectorAll(".education-topic-row")].map((row)=>({
        title:row.querySelector('input[id^="topic-title-"]').value.trim(),
        description:row.querySelector('input[id^="topic-description-"]').value.trim(),
        learning_objective:row.querySelector('input[id^="topic-objective-"]').value.trim()
      }));
      if(title.length<2) throw new Error("Har bir darajaga nom bering.");
      if(!Number.isInteger(pass)||pass<40||pass>100) throw new Error("Darajadan o‘tish bali 40–100 oralig‘ida bo‘lishi kerak.");
      if(!topics.length||topics.some(t=>t.title.length<3)) throw new Error("Har bir darajada kamida bitta mavzu bo‘lsin va mavzu nomi kamida 3 belgidan iborat bo‘lsin.");
      return {title,description,pass_score:pass,topics};
    });
  }

  function addScheduleSlot(type="lecture",day="1",time="17:00",duration="60"){
    const row=node("div","education-schedule-row");
    const typeSelect=document.createElement("select");
    [["lecture","Ma’ruza"],["practical","Amaliy"]].forEach(([value,label])=>{
      const o=document.createElement("option");o.value=value;o.textContent=label;typeSelect.append(o);
    });
    typeSelect.value=type;
    const daySelect=document.createElement("select");
    days.forEach(d=>{const o=document.createElement("option");o.value=d.value;o.textContent=d.label;daySelect.append(o);});
    daySelect.value=day;
    const timeInput=input("time","",time);timeInput.required=true;
    const durationInput=document.createElement("select");
    [[45,"45 daqiqa"],[60,"60 daqiqa"],[90,"90 daqiqa"],[120,"120 daqiqa"]].forEach(([value,label])=>{
      const option=node("option","",label);option.value=String(value);durationInput.append(option);
    });
    durationInput.value=String([45,60,90,120].includes(Number(duration))?Number(duration):60);
    durationInput.required=true;
    row.append(
      makeField("Mashg‘ulot",typeSelect,"slot-type-"+Math.random().toString(36).slice(2)),
      makeField("Hafta kuni",daySelect,"slot-day-"+Math.random().toString(36).slice(2)),
      makeField("Boshlanish",timeInput,"slot-time-"+Math.random().toString(36).slice(2)),
      makeField("Davomiyligi",durationInput,"slot-duration-"+Math.random().toString(36).slice(2)),
      smallButton("O‘chirish","danger",()=>row.remove())
    );
    row.dataset.slot="true";
    scheduleRoot.append(row);
  }

  function collectSchedule(){
    const rows=[...scheduleRoot.querySelectorAll(".education-schedule-row")];
    const slots=rows.map(row=>({
      session_type:row.querySelector("select").value,
      weekday:Number(row.querySelectorAll("select")[1].value),
      starts_at:row.querySelector('input[type="time"]').value,
      duration_minutes:Number(row.querySelectorAll("select")[2].value)
    }));
    const lectures=slots.filter(x=>x.session_type==="lecture").length;
    const practicals=slots.filter(x=>x.session_type==="practical").length;
    if(lectures<2||practicals<2) throw new Error("Haftalik jadvalda kamida 2 ta ma’ruza va 2 ta amaliy dars bo‘lishi shart.");
    if(slots.length>14) throw new Error("Bitta guruh uchun haftasiga ko‘pi bilan 14 ta takrorlanuvchi mashg‘ulot belgilang.");
    if(slots.some(x=>!x.starts_at||![45,60,90,120].includes(x.duration_minutes))) throw new Error("Jadvaldagi vaqt yoki davomiylikni tekshiring.");
    const keys=slots.map(x=>[x.session_type,x.weekday,x.starts_at].join("|"));
    if(new Set(keys).size!==keys.length) throw new Error("Bir xil turdagi ikki mashg‘ulotning kuni va vaqti takrorlangan.");
    return slots;
  }

  function populateCourseSelect(courses){
    const select=$("groupCourse"),level=$("groupLevel");
    const current=select.value;
    select.replaceChildren(node("option","","Kursni tanlang"));
    select.firstChild.value="";
    courses.filter(c=>c.status==="published").forEach(c=>{
      const o=node("option","",c.title+" · "+c.subject_label);o.value=c.course_id;select.append(o);
    });
    if(courses.some(c=>c.course_id===current&&c.status==="published"))select.value=current;
    updateLevelOptions();
  }

  function updateLevelOptions(){
    const course=snapshot.courses.find(c=>c.course_id===$("groupCourse").value);
    const level=$("groupLevel");
    level.replaceChildren();
    if(!course){const o=node("option","","Avval e’lon qilingan kursni tanlang");o.value="";level.append(o);level.disabled=true;return;}
    const first=node("option","","Darajani tanlang");first.value="";level.append(first);
    (course.levels||[]).forEach(l=>{
      const o=node("option","",l.level_number+"-daraja · "+l.title);o.value=l.level_id;level.append(o);
    });
    level.disabled=false;
  }

  function renderCourses(){
    const root=$("myCourses");root.replaceChildren();
    if(!snapshot.courses.length){root.append(node("div","education-empty","Hali kurs yaratilmagan. Chapdagi shakldan birinchi kurs va uning o‘quv dasturini tuzing."));}
    snapshot.courses.forEach(course=>{
      const card=node("article","education-record");
      const top=node("div","education-record-top");
      const title=node("h3","",course.title);
      const pill=node("span","education-status-pill",course.status==="published"?"E’lon qilingan":course.status==="archived"?"Arxiv":"Qoralama");
      top.append(title,pill);
      const levelCount=(course.levels||[]).length;
      const topicCount=(course.levels||[]).reduce((n,l)=>n+(l.topics||[]).length,0);
      card.append(top,node("p","",course.subject_label+(course.grade_label?" · "+course.grade_label:"")),
        node("p","",levelCount+" ta daraja · "+topicCount+" ta mavzu · O‘tish ballari daraja bo‘yicha belgilanadi."));
      if(course.description)card.append(node("p","",course.description));
      if(course.status==="draft"){
        const publish=smallButton("Kursni e’lon qilish","",async()=>{
          publish.disabled=true;publish.textContent="E’lon qilinmoqda…";
          const res=await client.rpc("idea_lab_publish_my_education_course",{p_course_id:course.course_id});
          if(res.error){setStatus(res.error.message||"Kursni e’lon qilib bo‘lmadi.",true);publish.disabled=false;publish.textContent="Kursni e’lon qilish";return;}
          setStatus("Kurs e’lon qilindi. Endi unga guruh ochishingiz mumkin.");
          await load();
        });
        card.append(publish);
      }
      root.append(card);
    });
  }

  function renderGroups(){
    const root=$("myGroups");root.replaceChildren();
    if(!snapshot.groups.length){root.append(node("div","education-empty","Hali guruh yo‘q. E’lon qilingan kurs uchun haftalik jadval bilan guruh oching."));return;}
    snapshot.groups.forEach(group=>{
      const card=node("article","education-record");
      const top=node("div","education-record-top");
      top.append(node("h3","",group.title),node("span","education-status-pill",group.status==="active"?"Faol":group.status==="trial"?"Sinov":"Nomzod yig‘ilmoqda"));
      card.append(top,node("p","",group.course_title+" · "+group.level_title),
        node("p","",group.member_count+" / "+group.capacity+" a’zo · "+group.subject_label),
        node("p","",formatSchedule(group.schedule_rules||[])));
      const tools=node("div","education-group-toolbar");
      const room=smallButton("Guruh xonasini ochish","",()=>location.href="education-group.html?id="+encodeURIComponent(group.group_id));
      tools.append(room);
      if(group.teacher_owner&&["collecting","trial"].includes(group.status)){
        const start=smallButton("Rasmiy guruhni boshlash","",async()=>{
          start.disabled=true;
          const result=await client.rpc("idea_lab_start_education_course_group",{p_group_id:group.group_id});
          if(result.error){setStatus(result.error.message||"Guruhni boshlashda xatolik.",true);start.disabled=false;return;}
          setStatus("Guruh rasmiy ravishda boshlandi.");
          await load();
        });
        tools.append(start);
      }
      card.append(tools);root.append(card);
    });
  }

  function formatSchedule(rules){
    return rules.map(r=>(r.session_type==="lecture"?"Ma’ruza":"Amaliy")+" · "+weekdayNames[r.weekday]+" · "+r.starts_at).join("  /  ");
  }

  function renderApplications(){
    const root=$("groupApplications");root.replaceChildren();
    const mine=snapshot.applications.filter(a=>snapshot.groups.some(g=>g.group_id===a.group_id&&g.teacher_owner));
    if(!mine.length){root.append(node("div","education-empty","Hozircha yangi qabul so‘rovlari yo‘q."));return;}
    mine.forEach(app=>{
      const group=snapshot.groups.find(g=>g.group_id===app.group_id&&g.teacher_owner);
      const item=node("article","education-application");
      const head=node("div","education-application-head");
      let stateLabel="Yopilgan";
      if(app.status==="pending")stateLabel="Ko‘rib chiqish kerak";
      else if(app.status==="accepted_trial"&&app.member_status==="trial")stateLabel="Bepul sinovda";
      else if(app.status==="accepted_trial"&&app.member_status==="active")stateLabel="Rasmiy a’zo";
      else if(app.status==="accepted_trial")stateLabel="A’zolik tekshirilmoqda";
      else if(app.status==="rejected")stateLabel="Rad etilgan";
      else if(app.status==="withdrawn")stateLabel="Sinov yakunlangan";
      head.append(node("strong","",app.learner_name||"O‘quvchi"),
        node("span","education-status-pill",stateLabel));
      item.append(head,node("p","",app.course_title+" · "+app.group_title));
      if(app.message)item.append(node("p","",app.message));
      const actions=node("div","education-group-toolbar");
      if(app.status==="pending"&&["collecting","trial"].includes(group?.status)){
        actions.append(
          smallButton("Bepul sinovga qabul","",()=>reviewApplication(app,"accept_trial")),
          smallButton("Rad etish","danger",()=>reviewApplication(app,"reject"))
        );
      }else if(app.status==="accepted_trial"&&app.member_status==="trial"&&["collecting","trial"].includes(group?.status)){
        actions.append(smallButton("Rasmiy guruhga o‘tkazish","",()=>promoteMember(app)));
        actions.append(smallButton("Guruh xonasi","",()=>location.href="education-group.html?id="+encodeURIComponent(app.group_id)));
      }else if(app.status==="accepted_trial"&&app.member_status==="active"){
        actions.append(smallButton("Rasmiy guruh xonasi","",()=>location.href="education-group.html?id="+encodeURIComponent(app.group_id)));
      }
      item.append(actions);root.append(item);
    });
  }

  async function reviewApplication(app,decision){
    setStatus(decision==="accept_trial"?"Nomzod sinov guruhiga qabul qilinmoqda…":"So‘rov rad etilmoqda…");
    const result=await client.rpc("idea_lab_review_education_course_group_application",{p_application_id:app.application_id,p_decision:decision});
    if(result.error){setStatus(result.error.message||"Ariza holatini yangilab bo‘lmadi.",true);return;}
    setStatus(decision==="accept_trial"?"Nomzod bepul sinov guruhiga qabul qilindi.":"So‘rov rad etildi.");
    await load();
  }

  async function promoteMember(app){
    const result=await client.rpc("idea_lab_promote_education_course_group_member",{p_group_id:app.group_id,p_learner_user_id:app.learner_user_id});
    if(result.error){setStatus(result.error.message||"O‘quvchini rasmiy guruhga o‘tkazib bo‘lmadi.",true);return;}
    setStatus("O‘quvchi rasmiy guruh a’zosiga aylandi. Endi guruhni boshlash mumkin.");
    await load();
  }

  async function load(){
    const result=await client.rpc("idea_lab_list_my_education_courses_and_groups");
    if(result.error)throw result.error;
    snapshot=result.data||{courses:[],groups:[],applications:[]};
    renderCourses();renderGroups();renderApplications();populateCourseSelect(snapshot.courses||[]);
  }

  async function init(){
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){setStatus("Ta’lim akkaunt xizmati ulanmagan. Sahifani yangilang yoki tizimga qayta kiring.",true);return;}
    client=auth.getClient();
    const session=await auth.getSession();
    if(!session?.ok||!session.data?.session?.user?.id){
      location.replace("auth.html?next="+encodeURIComponent("education-course-studio.html"));return;
    }
    try{
      levelsRoot.replaceChildren();addLevel(true);
      scheduleRoot.replaceChildren();
      addScheduleSlot("lecture","1","17:00","60");
      addScheduleSlot("lecture","4","17:00","60");
      addScheduleSlot("practical","2","17:00","60");
      addScheduleSlot("practical","6","10:00","60");
      $("addLevel").addEventListener("click",()=>addLevel(false));
      $("addScheduleSlot").addEventListener("click",()=>addScheduleSlot());
      $("groupCourse").addEventListener("change",updateLevelOptions);
      $("courseForm").addEventListener("submit",async(event)=>{
        event.preventDefault();
        const button=$("createCourseButton");button.disabled=true;
        try{
          const levels=collectLevels();
          const payload={p_title:$("courseTitle").value.trim(),p_subject_label:$("courseSubject").value.trim(),
            p_grade_label:$("courseGrade").value.trim(),p_description:$("courseDescription").value.trim(),p_levels:levels};
          const result=await client.rpc("idea_lab_create_my_education_course",payload);
          if(result.error)throw result.error;
          $("courseForm").reset();levelsRoot.replaceChildren();levelCounter=0;addLevel(true);
          setStatus("Kurs va "+levels.length+" ta daraja serverda saqlandi. Guruh ochishdan oldin kursni e’lon qiling.");
          await load();
        }catch(error){setStatus(error.message||"Kursni saqlab bo‘lmadi.",true);}
        finally{button.disabled=false;}
      });
      $("groupForm").addEventListener("submit",async(event)=>{
        event.preventDefault();const button=$("createGroupButton");button.disabled=true;
        try{
          const schedule=collectSchedule();
          const payload={p_course_id:$("groupCourse").value,p_level_id:$("groupLevel").value,
            p_title:$("groupTitle").value.trim(),p_capacity:Number($("groupCapacity").value),
            p_timezone:$("groupTimezone").value.trim(),p_schedule_rules:schedule};
          if(!payload.p_course_id||!payload.p_level_id)throw new Error("Guruh ochish uchun kurs va darajani tanlang.");
          const result=await client.rpc("idea_lab_create_my_education_course_group",payload);
          if(result.error)throw result.error;
          $("groupTitle").value="";
          setStatus("Guruh ochildi. Endi o‘quvchilar qabul so‘rovini yuborishi mumkin.");
          await load();
        }catch(error){setStatus(error.message||"Guruhni ochib bo‘lmadi.",true);}
        finally{button.disabled=false;}
      });
      await load();
      setStatus("Kurs studiyasi tayyor. Kurs, daraja, mavzu va guruhlarni shu yerdan boshqarishingiz mumkin.");
    }catch(error){setStatus(error.message||"Kurs ma’lumotlarini yuklab bo‘lmadi.",true);}
  }

  init();
})();