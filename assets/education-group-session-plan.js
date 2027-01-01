/* IDEA LAB Education — teacher-authored lesson plan and exam editor for cohort sessions. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const sessionId=new URLSearchParams(location.search).get("sessionId")||"";
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  let client=null,session=null,questionRows=[],questionCounter=0;
  const make=(tag,cls,value)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(value!==undefined&&value!==null)el.textContent=String(value);
    return el;
  };
  function setStatus(message,error=false){
    $("sessionPlanStatus").textContent=message;
    $("sessionPlanStatus").classList.toggle("error",Boolean(error));
  }
  function field(labelText,control,wide=false){
    const box=make("div","education-field"+(wide?" wide":""));
    const label=make("label","",labelText);label.htmlFor=control.id;
    box.append(label,control);return box;
  }
  function input(type,id,placeholder,value){
    const el=make("input","");el.type=type;el.id=id;el.placeholder=placeholder||"";el.value=value||"";
    return el;
  }
  function textarea(id,placeholder,value,rows=3){
    const el=make("textarea","");el.id=id;el.placeholder=placeholder||"";el.value=value||"";el.rows=rows;
    return el;
  }
  function nextQuestionId(){
    questionCounter+=1;
    return "q-"+questionCounter;
  }
  function blankQuestion(){
    return {id:nextQuestionId(),question:"",options:["","","",""],correct_index:0,explanation:"",
      expected_answer:"",criteria:""};
  }
  function readQuestionRows(){
    return [...$("assessmentQuestionList").querySelectorAll("[data-question-row]")].map(card=>{
      const data={id:card.dataset.questionId};
      data.question=card.querySelector("[data-q=question]")?.value.trim()||"";
      if(card.querySelector("[data-q=option]")){
        data.options=[...card.querySelectorAll("[data-q=option]")].map(x=>x.value.trim());
        data.correct_index=Number(card.querySelector("[data-q=correct]")?.value||0);
        data.explanation=card.querySelector("[data-q=explanation]")?.value.trim()||"";
      }else{
        data.expected_answer=card.querySelector("[data-q=expected]")?.value.trim()||"";
        data.criteria=card.querySelector("[data-q=criteria]")?.value.trim()||"";
      }
      return data;
    });
  }
  function renderQuestions(){
    const root=$("assessmentQuestionList");root.replaceChildren();
    const type=$("assessmentType").value;
    questionRows.forEach((q,index)=>{
      const card=make("section","education-level-editor");
      card.dataset.questionRow="true";card.dataset.questionId=q.id||nextQuestionId();
      const head=make("div","education-level-editor-head");
      head.append(make("span","education-level-number","SAVOL "+(index+1)));
      const remove=make("button","education-small-button danger","O‘chirish");
      remove.type="button";remove.disabled=questionRows.length<=3;
      remove.addEventListener("click",()=>{
        if(questionRows.length<=3)return;
        questionRows=readQuestionRows().filter((row,i)=>i!==index);
        renderQuestions();
      });
      head.append(remove);
      const body=make("div","education-form-grid");
      const question=textarea("exam-question-"+index,"Savol matnini kiriting…",q.question,3);
      question.dataset.q="question";question.maxLength=700;question.required=true;
      body.append(field("Savol",question,true));
      if(type==="test"){
        (q.options||["","","",""]).forEach((value,optionIndex)=>{
          const choice=input("text","exam-option-"+index+"-"+optionIndex,
            (optionIndex+1)+"-variant",value);
          choice.dataset.q="option";choice.maxLength=300;choice.required=true;
          body.append(field((optionIndex+1)+"-variant",choice));
        });
        const correct=document.createElement("select");correct.id="exam-correct-"+index;correct.dataset.q="correct";
        [["0","1-variant"],["1","2-variant"],["2","3-variant"],["3","4-variant"]].forEach(([value,label])=>{
          const option=make("option","",label);option.value=value;correct.append(option);
        });
        correct.value=String(Number(q.correct_index)||0);
        const explanation=textarea("exam-explanation-"+index,"To‘g‘ri javob nima sababdan to‘g‘ri? Bu izoh o‘quvchiga natijadan keyin ko‘rsatiladi.",q.explanation,2);
        explanation.dataset.q="explanation";explanation.maxLength=700;explanation.required=true;
        body.append(field("To‘g‘ri javob",correct),field("Javob izohi",explanation));
      }else{
        const expected=textarea("exam-expected-"+index,"Kutiladigan javob yoki asosiy mazmun…",q.expected_answer,3);
        expected.dataset.q="expected";expected.maxLength=1200;expected.required=true;
        const criteria=textarea("exam-criteria-"+index,"AI va ustoz javobni qaysi mezonlar bilan baholashi kerak?",q.criteria,3);
        criteria.dataset.q="criteria";criteria.maxLength=1000;criteria.required=true;
        body.append(field("Kutiladigan javob",expected,true),field("Baholash mezoni",criteria,true));
      }
      card.append(head,body);root.append(card);
    });
  }
  function validateAndCollect(){
    questionRows=readQuestionRows();
    if(questionRows.length<3||questionRows.length>10)throw new Error("Imtihonda 3–10 ta savol bo‘lishi kerak.");
    const type=$("assessmentType").value;
    for(const [index,q] of questionRows.entries()){
      if(q.question.length<8||q.question.length>700)throw new Error((index+1)+"-savol matni kamida 8 belgi bo‘lsin.");
      if(type==="test"){
        if(q.options.length!==4||q.options.some(x=>x.length<1||x.length>300))throw new Error((index+1)+"-savol uchun 4 ta javob variantini kiriting.");
        if(!Number.isInteger(q.correct_index)||q.correct_index<0||q.correct_index>3)throw new Error((index+1)+"-savolning to‘g‘ri javobini tanlang.");
        if(!q.explanation)throw new Error((index+1)+"-savol uchun javob izohini kiriting.");
      }else{
        if(q.expected_answer.length<2||q.expected_answer.length>1200)throw new Error((index+1)+"-savolning kutiladigan javobini kiriting.");
        if(q.criteria.length<2||q.criteria.length>1000)throw new Error((index+1)+"-savolning baholash mezonini kiriting.");
      }
    }
    return questionRows;
  }
  function loadExistingPlan(plan){
    if(!plan)return;
    $("sessionTopic").value=plan.topic||session.topic_title||"";
    $("sessionLectureMaterial").value=plan.lecture_material||"";
    $("sessionPracticalTasks").value=plan.practical_tasks||"";
    $("assessmentType").value=plan.assessment_type||"test";
    $("assessmentPassScore").value=String(plan.pass_score||70);
    $("assessmentInstructions").value=plan.assessment_instructions||"";
    const rows=Array.isArray(plan.assessment_questions)?plan.assessment_questions:[];
    if(rows.length){
      questionRows=rows.map(row=>({
        id:String(row.id||nextQuestionId()),question:String(row.question||""),
        options:Array.isArray(row.options)?row.options.slice(0,4):["","","",""],
        correct_index:Number(row.correct_index)||0,explanation:String(row.explanation||""),
        expected_answer:String(row.expected_answer||""),criteria:String(row.criteria||"")
      }));
      while(questionRows.length<3)questionRows.push(blankQuestion());
      questionCounter=Math.max(questionCounter,questionRows.length);
    }
  }
  async function savePlan(event){
    event.preventDefault();
    const button=$("saveSessionPlan");
    if(button.disabled)return;
    button.disabled=true;button.textContent="Saqlanmoqda…";
    try{
      const questions=validateAndCollect();
      const topic=$("sessionTopic").value.trim();
      const passScore=Number($("assessmentPassScore").value);
      if(topic.length<3||topic.length>200)throw new Error("Dars mavzusini tekshiring.");
      if(!Number.isInteger(passScore)||passScore<40||passScore>100)throw new Error("O‘tish bali 40–100 oralig‘ida bo‘lishi kerak.");
      const result=await client.rpc("idea_lab_save_education_session_plan",{
        p_session_id:sessionId,p_session_kind:"group",p_topic:topic,
        p_lecture_material:$("sessionLectureMaterial").value.trim(),
        p_practical_tasks:$("sessionPracticalTasks").value.trim(),
        p_assessment_type:$("assessmentType").value,
        p_assessment_instructions:$("assessmentInstructions").value.trim(),
        p_pass_score:passScore,p_assessment_questions:questions
      });
      if(result.error)throw result.error;
      setStatus("Dars rejasi va "+questions.length+" ta imtihon savoli saqlandi. Dars tugagach o‘quvchilarda AI baholash jarayoni ochiladi.");
      button.textContent="O‘zgarishlarni saqlash";
    }catch(error){setStatus(error.message||"Dars rejasini saqlab bo‘lmadi.",true);button.textContent="Dars rejasi va imtihonni saqlash";}
    finally{button.disabled=false;}
  }
  function assessmentStatusLabel(status){
    if(status==="needs_review")return "Ustoz ko‘rigi kutilmoqda";
    if(status==="completed")return "Imtihondan o‘tgan";
    if(status==="needs_revision")return "Qayta mustahkamlash kerak";
    return status||"Holat noma’lum";
  }

  async function loadAssessmentResults(){
    const refresh=$("refreshAssessmentResults");
    const status=$("assessmentResultsStatus");
    const root=$("assessmentResultsList");
    if(!session||session.role!=="teacher"||!refresh||!status||!root)return;
    refresh.disabled=true;
    refresh.textContent="Yangilanmoqda…";
    status.textContent="O‘quvchilar topshirgan imtihonlar yuklanmoqda…";
    status.classList.remove("error");
    try{
      const result=await client.rpc("idea_lab_list_teacher_education_assessment_results",{p_session_id:sessionId});
      if(result.error)throw result.error;
      const attempts=Array.isArray(result.data)?result.data:[];
      root.replaceChildren();
      if(!attempts.length){
        status.textContent="Hozircha ushbu dars bo‘yicha topshirilgan imtihon yo‘q. O‘quvchi imtihonni topshirgach, natija shu yerda ko‘rinadi.";
        return;
      }
      status.textContent=attempts.length+" ta imtihon urinishlari topildi. Har bir natijani alohida ko‘rib chiqing.";
      attempts.forEach(attempt=>{
        const item=make("article","education-level-editor");
        const heading=make("div","education-level-editor-head");
        heading.append(
          make("strong","",attempt.learner_name||"O‘quvchi"),
          make("span","education-level-number",(Number(attempt.attempt_no)||1)+"-urinish")
        );
        item.append(heading);
        const aiScore=attempt.score===null||attempt.score===undefined?"—":Number(attempt.score).toFixed(0)+"/100";
        const teacherScore=attempt.teacher_score===null||attempt.teacher_score===undefined
          ?"Hali tasdiqlanmagan":Number(attempt.teacher_score).toFixed(0)+"/100";
        item.append(make("p","", "AI dastlabki bahosi: "+aiScore+" · Ustoz yakuniy bahosi: "+teacherScore));
        item.append(make("p","education-status-pill",assessmentStatusLabel(attempt.status)));
        const questions=Array.isArray(attempt.question_set)?attempt.question_set:[];
        const answers=Array.isArray(attempt.answers)?attempt.answers:[];
        const answerMap=new Map(answers.map(answer=>[String(answer.question_id),answer]));
        const details=make("details","education-assessment-answer-details");
        details.append(make("summary","","Savollar va o‘quvchi javoblarini ko‘rish"));
        questions.forEach((question,index)=>{
          const answer=answerMap.get(String(question.id))||{};
          details.append(make("p",""," "+(index+1)+". "+(question.question||"Savol")));
          if(attempt.assessment_type==="test"){
            const answerIndex=Number(answer.answer_index);
            const selected=Number.isInteger(answerIndex)&&Array.isArray(question.options)
              ?question.options[answerIndex]||"Javob berilmagan":"Javob berilmagan";
            const correct=Array.isArray(question.options)
              ?question.options[Number(question.correct_index)]||"—":"—";
            details.append(make("p","","O‘quvchi javobi: "+selected));
            details.append(make("p","","To‘g‘ri javob: "+correct));
            if(question.explanation)details.append(make("small","","Izoh: "+question.explanation));
          }else{
            details.append(make("p","","O‘quvchi javobi: "+(answer.answer||"Javob yo‘q")));
            details.append(make("p","","Kutiladigan javob: "+(question.expected_answer||"—")));
            details.append(make("p","","Baholash mezoni: "+(question.criteria||"—")));
          }
        });
        if(attempt.feedback)details.append(make("p","","AI izohi: "+attempt.feedback));
        item.append(details);
        const review=make("form","education-assessment-review-form");
        const scoreLabel=make("label","","Ustoz tasdiqlaydigan yakuniy ball (0–100)");
        const scoreInput=make("input","");
        scoreInput.type="number";scoreInput.min="0";scoreInput.max="100";scoreInput.step="1";
        scoreInput.required=true;
        const startingScore=attempt.teacher_score??attempt.score??0;
        scoreInput.value=String(Math.round(Number(startingScore)));
        scoreLabel.append(scoreInput);
        const feedbackLabel=make("label","","O‘quvchiga ustoz izohi");
        const feedbackInput=make("textarea","");
        feedbackInput.rows=3;feedbackInput.maxLength=3000;
        feedbackInput.value=attempt.teacher_feedback||"";
        feedbackInput.placeholder="Kuchli jihatlar, xatolar va keyingi mashq bo‘yicha tavsiya…";
        feedbackLabel.append(feedbackInput);
        const save=make("button","education-action primary",attempt.reviewed_at?"Yakuniy bahoni yangilash":"Bahoni tasdiqlash");
        save.type="submit";
        const note=make("p","education-workspace-status",attempt.reviewed_at
          ?"Bu urinish avval ustoz tomonidan ko‘rib chiqilgan. Bahoni yangilashingiz mumkin."
          :"AI bahosi dastlabki natija hisoblanadi. Yakuniy qaror ustoz tomonidan belgilanadi.");
        review.append(scoreLabel,feedbackLabel,save,note);
        review.addEventListener("submit",async event=>{
          event.preventDefault();
          const value=Number(scoreInput.value);
          if(!Number.isInteger(value)||value<0||value>100){
            note.textContent="Yakuniy ball 0–100 oralig‘idagi butun son bo‘lishi kerak.";
            return;
          }
          save.disabled=true;
          save.textContent="Saqlanmoqda…";
          try{
            const saved=await client.rpc("idea_lab_teacher_review_education_assessment",{
              p_attempt_id:attempt.attempt_id,
              p_teacher_score:value,
              p_teacher_feedback:feedbackInput.value.trim()
            });
            if(saved.error)throw saved.error;
            note.textContent=value>=Number(attempt.pass_score||60)
              ?"Yakuniy baho saqlandi. O‘quvchi ushbu imtihondan o‘tdi."
              :"Yakuniy baho saqlandi. O‘quvchiga mavzuni qayta mustahkamlash belgilanadi.";
            await loadAssessmentResults();
          }catch(error){
            note.textContent=error.message||"Yakuniy bahoni saqlab bo‘lmadi. Qayta urinib ko‘ring.";
            save.disabled=false;
            save.textContent=attempt.reviewed_at?"Yakuniy bahoni yangilash":"Bahoni tasdiqlash";
          }
        });
        item.append(review);
        root.append(item);
      });
    }catch(error){
      status.textContent=error.message||"Imtihon natijalarini yuklab bo‘lmadi.";
      status.classList.add("error");
    }finally{
      refresh.disabled=false;
      refresh.textContent="Natijalarni yangilash";
    }
  }

  async function init(){
    if(!uuid.test(sessionId)){setStatus("Dars identifikatori noto‘g‘ri.",true);return;}
    const auth=window.IDEALAB_AUTH;
    const config=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!config?.ok){setStatus("Akkaunt xizmati ulanmagan.",true);return;}
    client=auth.getClient();
    const authResult=await auth.getSession();
    if(!authResult?.ok||!authResult.data?.session?.user?.id){
      location.replace("auth.html?next="+encodeURIComponent("education-group-session.html?sessionId="+sessionId));return;
    }
    const result=await client.rpc("idea_lab_get_my_education_course_group_session",{p_session_id:sessionId});
    if(result.error)throw result.error;
    session=result.data;
    if(!session?.session_id)throw new Error("Dars sessiyasi topilmadi.");
    $("backToGroup").href="education-group.html?id="+encodeURIComponent(session.group_id);
    $("sessionPlanTitle").textContent=session.topic_title||"Dars rejasi va imtihon";
    $("sessionPlanSubtitle").textContent=(session.course_title||"Kurs")+" · "+(session.group_title||"Guruh")+" · "+(session.session_type==="lecture"?"Ma’ruza":"Amaliy mashg‘ulot");
    if(session.role!=="teacher"){
      $("studentSessionPlanCard").hidden=false;
      $("studentSessionPlanDetails").append(
        make("div","education-record", "Ustoz dars rejasi va imtihon savollarini belgilaydi. Dars yakunida AI bilan mustahkamlash va majburiy imtihon sinfxona ichida ochiladi.")
      );
      $("joinGroupLesson").href="education-classroom.html?sessionId="+encodeURIComponent(sessionId);
      $("sessionPlanFormCard").hidden=true;
      setStatus("Siz ushbu darsning o‘quvchi a’zosisiz. Rejani ustoz boshqaradi.");
      return;
    }
    $("sessionPlanFormCard").hidden=false;
    $("teacherAssessmentResultsCard").hidden=false;
    $("refreshAssessmentResults").addEventListener("click",loadAssessmentResults);
    const plan=await client.rpc("idea_lab_get_teacher_education_session_plan",{p_session_id:sessionId});
    if(plan.error)throw plan.error;
    $("sessionTopic").value=session.topic_title||"";
    $("assessmentType").addEventListener("change",()=>{
      questionRows=readQuestionRows();
      renderQuestions();
    });
    $("addAssessmentQuestion").addEventListener("click",()=>{
      if(questionRows.length>=10){setStatus("Imtihonga ko‘pi bilan 10 ta savol qo‘shish mumkin.",true);return;}
      questionRows=readQuestionRows();questionRows.push(blankQuestion());renderQuestions();
    });
    if(plan.data)loadExistingPlan(plan.data);
    else{questionRows=[blankQuestion(),blankQuestion(),blankQuestion()];}
    renderQuestions();
    $("sessionPlanForm").addEventListener("submit",savePlan);
    setStatus(plan.data?"Saqlangan dars rejasi yuklandi. O‘zgartirib qayta saqlashingiz mumkin.":"Dars uchun kamida 3 ta savol bilan imtihon yarating. Darsni boshlashdan oldin saqlash shart.");
    await loadAssessmentResults();
  }
  init().catch(error=>setStatus(error.message||"Dars rejasini yuklab bo‘lmadi.",true));
})();