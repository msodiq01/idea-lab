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

  function renderLevelAssessmentEditor(course,level){
    const savedQuestions=Array.isArray(level.assessment_questions)?level.assessment_questions:[];
    let questions=savedQuestions.map((q,index)=>({
      id:String(q.id||("level-"+level.level_id+"-"+(index+1))),
      question:String(q.question||""),
      options:Array.isArray(q.options)?q.options.slice(0,4).map(String):["","","",""],
      correct_index:Number(q.correct_index)||0,
      explanation:String(q.explanation||"")
    }));
    if(!questions.length)questions=[1,2,3].map(i=>({
      id:"level-"+level.level_id+"-"+i,question:"",options:["","","",""],correct_index:0,explanation:""
    }));

    const details=node("details","education-level-exam-editor");
    const summary=node("summary","",level.level_number+"-daraja · Yakuniy imtihon");
    const count=node("span","education-status-pill",savedQuestions.length?savedQuestions.length+" ta savol":"Sozlanmagan");
    summary.append(count);details.append(summary);
    details.append(node("p","education-level-exam-hint",
      "Ushbu test darajaga kirishni aniqlaydi va keyingi bosqichga o‘tish natijasini belgilaydi. To‘g‘ri javoblar o‘quvchiga ko‘rsatilmaydi."));

    const settings=node("div","education-form-grid");
    const passScore=input("number","70",String(level.pass_score||70));
    passScore.min="40";passScore.max="100";passScore.required=true;
    const instructions=textarea("Imtihon bo‘yicha qisqa ko‘rsatma: vaqt, mavzular yoki talablar…");
    instructions.value=String(level.assessment_instructions||"");
    instructions.maxLength=2000;
    settings.append(
      makeField("O‘tish bali (%)",passScore,"level-exam-pass-"+level.level_id),
      makeField("O‘quvchiga ko‘rinadigan ko‘rsatma",instructions,"level-exam-instructions-"+level.level_id,true)
    );

    const list=node("div","education-level-exam-question-list");
    const actions=node("div","education-inline-actions");
    const add=smallButton("+ Savol qo‘shish","",()=>{
      questions=readRows();
      if(questions.length>=10){setStatus("Bir daraja imtihonida ko‘pi bilan 10 ta savol bo‘lishi mumkin.",true);return;}
      questions.push({id:"level-"+level.level_id+"-"+Date.now()+"-"+Math.random().toString(36).slice(2,7),
        question:"",options:["","","",""],correct_index:0,explanation:""});
      renderRows();
    });
    const save=smallButton("Imtihonni saqlash","primary",saveAssessment);
    actions.append(add,save);

    function readRows(){
      return [...list.querySelectorAll("[data-level-exam-question]")].map(row=>({
        id:row.dataset.questionId,
        question:row.querySelector('[data-exam-field="question"]').value.trim(),
        options:[...row.querySelectorAll('[data-exam-field="option"]')].map(x=>x.value.trim()),
        correct_index:Number(row.querySelector('[data-exam-field="correct"]').value),
        explanation:row.querySelector('[data-exam-field="explanation"]').value.trim()
      }));
    }

    function renderRows(){
      list.replaceChildren();
      questions.forEach((q,index)=>{
        const row=node("section","education-level-exam-question");
        row.dataset.levelExamQuestion="true";row.dataset.questionId=q.id;
        const head=node("div","education-record-top");
        head.append(node("strong","","Savol "+(index+1)),
          smallButton("O‘chirish","danger",()=>{
            questions=readRows().filter((_,i)=>i!==index);
            renderRows();
          }));
        const question=textarea("Savol matnini kiriting…");
        question.value=q.question;question.maxLength=700;question.dataset.examField="question";
        const fields=node("div","education-form-grid");
        fields.append(makeField("Savol matni",question,"level-exam-question-"+level.level_id+"-"+index,true));
        const optionFields=node("div","education-level-exam-options");
        q.options.forEach((value,optionIndex)=>{
          const option=input("text",(optionIndex+1)+"-variant",value);
          option.maxLength=300;option.dataset.examField="option";
          optionFields.append(makeField((optionIndex+1)+"-variant",option,"level-exam-option-"+level.level_id+"-"+index+"-"+optionIndex));
        });
        const correct=document.createElement("select");
        correct.dataset.examField="correct";
        for(let optionIndex=0;optionIndex<4;optionIndex++){
          const option=node("option","",(optionIndex+1)+"-variant");
          option.value=String(optionIndex);correct.append(option);
        }
        correct.value=String(q.correct_index);
        const explanation=textarea("To‘g‘ri javob nima uchun to‘g‘ri ekanini yozing…");
        explanation.value=q.explanation;explanation.maxLength=1200;
        explanation.dataset.examField="explanation";
        fields.append(optionFields,
          makeField("To‘g‘ri javob",correct,"level-exam-correct-"+level.level_id+"-"+index),
          makeField("Javob izohi (ixtiyoriy)",explanation,"level-exam-explanation-"+level.level_id+"-"+index,true));
        row.append(head,fields);list.append(row);
      });
    }

    async function saveAssessment(){
      const rows=readRows();
      const threshold=Number(passScore.value);
      if(!Number.isInteger(threshold)||threshold<40||threshold>100){
        setStatus("Imtihon o‘tish bali 40–100 oralig‘ida bo‘lishi kerak.",true);return;
      }
      if(rows.length<3||rows.length>10){
        setStatus("Daraja yakuniy imtihonida 3–10 ta savol bo‘lishi kerak.",true);return;
      }
      for(const [index,q] of rows.entries()){
        if(q.question.length<8||q.question.length>700){
          setStatus((index+1)+"-savol matni kamida 8 belgidan iborat bo‘lishi kerak.",true);return;
        }
        if(q.options.length!==4||q.options.some(option=>option.length<1||option.length>300)){
          setStatus((index+1)+"-savol uchun 4 ta javob variantini to‘ldiring.",true);return;
        }
        if(!Number.isInteger(q.correct_index)||q.correct_index<0||q.correct_index>3){
          setStatus((index+1)+"-savolning to‘g‘ri javobini belgilang.",true);return;
        }
        if(q.explanation.length>1200){setStatus("Javob izohi 1200 belgidan oshmasin.",true);return;}
      }
      save.disabled=true;save.textContent="Saqlanmoqda…";
      try{
        const result=await client.rpc("idea_lab_save_education_course_level_assessment",{
          p_level_id:level.level_id,p_pass_score:threshold,
          p_assessment_instructions:instructions.value.trim(),p_assessment_questions:rows
        });
        if(result.error)throw result.error;
        level.pass_score=threshold;
        level.assessment_instructions=instructions.value.trim();
        level.assessment_questions=rows;
        setStatus(course.title+" · "+level.level_number+"-daraja imtihoni saqlandi. "+rows.length+" ta savol tayyor.");
        await load();
      }catch(error){
        setStatus(error.message||"Daraja imtihonini saqlab bo‘lmadi.",true);
      }finally{
        save.disabled=false;save.textContent="Imtihonni saqlash";
      }
    }

    renderRows();details.append(settings,list,actions);
    return details;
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
        node("p","",levelCount+" ta daraja · "+topicCount+" ta mavzu · Har bir daraja yakuniy imtihon bilan tugaydi."));
      if(course.description)card.append(node("p","",course.description));
      (course.levels||[]).forEach(level=>card.append(renderLevelAssessmentEditor(course,level)));
      if(course.status==="draft"){
        const publish=smallButton("Kursni e’lon qilish","",async()=>{
          publish.disabled=true;publish.textContent="E’lon qilinmoqda…";
          const res=await client.rpc("idea_lab_publish_my_education_course",{p_course_id:course.course_id});
          if(res.error){setStatus(res.error.message||"Kursni e’lon qilib bo‘lmadi.",true);publish.disabled=false;publish.textContent="Kursni e’lon qilish";return;}
          setStatus("Kurs e’lon qilindi. Daraja imtihonlarini ham sozlab qo‘ying.");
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
          smallButton("Bepul sinovga qabul","",event=>reviewApplication(app,"accept_trial",event.currentTarget)),
          smallButton("Rad etish","danger",event=>reviewApplication(app,"reject",event.currentTarget))
        );
      }else if(app.status==="accepted_trial"&&app.member_status==="trial"&&["collecting","trial"].includes(group?.status)){
        actions.append(smallButton("Rasmiy guruhga o‘tkazish","",event=>promoteMember(app,event.currentTarget)));
        actions.append(smallButton("Guruh xonasi","",()=>location.href="education-group.html?id="+encodeURIComponent(app.group_id)));
      }else if(app.status==="accepted_trial"&&app.member_status==="active"){
        actions.append(smallButton("Rasmiy guruh xonasi","",()=>location.href="education-group.html?id="+encodeURIComponent(app.group_id)));
      }
      item.append(actions);root.append(item);
    });
  }

  async function reviewApplication(app,decision,button){
    if(button?.disabled)return;
    if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent="Bajarilmoqda…";}
    setStatus(decision==="accept_trial"?"Nomzod sinov guruhiga qabul qilinmoqda…":"So‘rov rad etilmoqda…");
    try{
      const result=await client.rpc("idea_lab_review_education_course_group_application",{p_application_id:app.application_id,p_decision:decision});
      if(result.error)throw result.error;
      setStatus(decision==="accept_trial"?"Nomzod bepul sinov guruhiga qabul qilindi.":"So‘rov rad etildi.");
      await load();
    }catch(error){
      setStatus(error.message||"Ariza holatini yangilab bo‘lmadi.",true);
      if(button){button.disabled=false;button.textContent=button.dataset.originalText||"Qayta urinish";}
    }
  }

  async function promoteMember(app,button){
    if(button?.disabled)return;
    if(button){button.disabled=true;button.dataset.originalText=button.textContent;button.textContent="O‘tkazilmoqda…";}
    try{
      const result=await client.rpc("idea_lab_promote_education_course_group_member",{p_group_id:app.group_id,p_learner_user_id:app.learner_user_id});
      if(result.error)throw result.error;
      setStatus("O‘quvchi rasmiy guruh a’zosiga aylandi. Endi guruhni boshlash mumkin.");
      await load();
    }catch(error){
      setStatus(error.message||"O‘quvchini rasmiy guruhga o‘tkazib bo‘lmadi.",true);
      if(button){button.disabled=false;button.textContent=button.dataset.originalText||"Qayta urinish";}
    }
  }

  async function load(){
    const result=await client.rpc("idea_lab_list_my_education_courses_and_groups");
    if(result.error)throw result.error;
    snapshot=result.data||{courses:[],groups:[],applications:[]};
    const exams=await client.rpc("idea_lab_list_my_education_course_level_assessments");
    if(!exams.error){
      const byLevel=new Map((Array.isArray(exams.data?.items)?exams.data.items:[]).map(item=>[item.level_id,item]));
      (snapshot.courses||[]).forEach(course=>(course.levels||[]).forEach(level=>{
        const exam=byLevel.get(level.level_id);
        if(exam){
          level.assessment_instructions=exam.assessment_instructions||"";
          level.assessment_questions=Array.isArray(exam.assessment_questions)?exam.assessment_questions:[];
          level.pass_score=exam.pass_score||level.pass_score;
        }
      }));
    }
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