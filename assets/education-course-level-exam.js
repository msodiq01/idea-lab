/* IDEA LAB Education — secure learner-side course-level exam flow. */
(() => {
  "use strict";
  const $=(id)=>document.getElementById(id);
  const params=new URLSearchParams(location.search);
  const levelId=params.get("level_id");
  const groupId=params.get("group_id");
  let client=null;
  let attempt=null;
  let questions=[];

  const make=(tag,className,value)=>{
    const el=document.createElement(tag);
    if(className)el.className=className;
    if(value!==undefined&&value!==null)el.textContent=String(value);
    return el;
  };
  const setStatus=(message,error=false)=>{
    $("examStatus").textContent=message;
    $("examStatus").classList.toggle("error",Boolean(error));
  };

  function renderExam(payload){
    attempt=payload;
    questions=Array.isArray(payload.questions)?payload.questions:[];
    $("examCard").hidden=false;
    $("examResultCard").hidden=true;
    $("examPageTitle").textContent=payload.level_number+"-daraja · "+payload.level_title;
    $("examPageDescription").textContent=payload.attempt_purpose==="placement"
      ?"Bu bosqich sizning bilim darajangizni aniqlaydi. Yetarli natija ko‘rsatsangiz, shu darajaga kirish imkoniyati ochiladi."
      :"Daraja bo‘yicha yakuniy imtihon. O‘tish bali to‘plansa, keyingi daraja ochiladi.";
    $("examCourseTitle").textContent=payload.course_title;
    $("examInstructions").textContent=payload.instructions||"Har bir savol uchun bitta javobni tanlang.";
    $("examAttemptLabel").textContent=payload.attempt_no+"-urinish";
    const meta=$("examMeta");meta.replaceChildren(
      make("span","","O‘tish bali: "+payload.pass_score+"%"),
      make("span","",questions.length+" ta savol"),
      make("span","",payload.attempt_purpose==="placement"?"Darajani aniqlash":"Yakuniy imtihon")
    );
    const root=$("levelExamQuestions");root.replaceChildren();
    questions.forEach((question,index)=>{
      const card=make("section","education-level-exam-question");
      card.append(make("h3","",(index+1)+". "+question.question));
      const options=make("div","education-level-exam-option-list");
      (Array.isArray(question.options)?question.options:[]).forEach((option,optionIndex)=>{
        const label=make("label","education-level-exam-option");
        const radio=document.createElement("input");
        radio.type="radio";radio.name="answer-"+question.id;radio.value=String(optionIndex);
        radio.required=true;
        label.append(radio,make("span","",option));
        options.append(label);
      });
      card.append(options);root.append(card);
    });
    setStatus("Imtihon ochildi. "+questions.length+" ta savolga javob bering.");
  }

  function renderResult(result){
    $("examCard").hidden=true;
    $("examResultCard").hidden=false;
    $("examResultActions").replaceChildren();
    $("examResultScore").textContent=Number(result.score).toFixed(2)+"%";
    if(result.status==="completed"){
      $("examResultTitle").textContent=result.attempt_purpose==="placement"?"Darajaga kirish ochildi":"Daraja muvaffaqiyatli yakunlandi";
      $("examResultNote").textContent=result.attempt_purpose==="placement"
        ?"Bilim darajangiz tasdiqlandi. Endi tanlangan darajadagi ochiq guruhga ariza yuborishingiz mumkin."
        :(result.next_level_title
          ?"Keyingi bosqich ochildi: "+result.next_level_title+". Endi shu darajadagi guruhga ariza berishingiz mumkin."
          :"Kursning oxirgi darajasini muvaffaqiyatli yakunladingiz.");
      if(result.attempt_purpose==="placement"&&groupId){
        const apply=make("button","education-action primary","Tanlangan guruhga ariza yuborish");
        apply.type="button";apply.addEventListener("click",()=>applyToLinkedGroup(apply));
        $("examResultActions").append(apply);
      }else{
        const browse=make("a","education-action primary","Ochiq guruhlarni ko‘rish →");
        browse.href="education-courses.html";
        $("examResultActions").append(browse);
      }
    }else{
      $("examResultTitle").textContent="Yana tayyorgarlik kerak";
      $("examResultNote").textContent="O‘tish bali "+result.pass_score+"%. Bu urinishda "+result.correct_count+" / "+result.question_count+" ta savol to‘g‘ri. Mavzularni takrorlab, qayta urinib ko‘ring.";
      const retry=make("button","education-action primary","Qayta topshirish");
      retry.type="button";retry.addEventListener("click",startExam);
      $("examResultActions").append(retry);
      const catalog=make("a","education-action","Kurs guruhlariga qaytish →");
      catalog.href="education-courses.html";$("examResultActions").append(catalog);
    }
  }

  async function applyToLinkedGroup(button){
    const control=button||$("examResultActions").querySelector("button");
    if(!groupId){setStatus("Guruh havolasi topilmadi. Ochiq guruhlar sahifasidan qayta urinib ko‘ring.",true);return;}
    control.disabled=true;control.textContent="Ariza yuborilmoqda…";
    try{
      const result=await client.rpc("idea_lab_apply_to_education_course_group",{p_group_id:groupId,p_message:""});
      if(result.error)throw result.error;
      $("examResultTitle").textContent="Ariza yuborildi";
      $("examResultNote").textContent="Ustoz so‘rovingizni ko‘rib chiqadi. Ariza holatini o‘quvchi kabinetingizda kuzatishingiz mumkin.";
      $("examResultActions").replaceChildren();
      const link=make("a","education-action primary","Mening guruhlarim →");
      link.href="education-my-groups.html";$("examResultActions").append(link);
    }catch(error){
      setStatus(error.message||"Guruhga ariza yuborilmadi.",true);
      control.disabled=false;control.textContent="Tanlangan guruhga ariza yuborish";
    }
  }

  async function startExam(){
    if(!levelId){setStatus("Daraja identifikatori topilmadi. Guruhlar sahifasidan testni qayta oching.",true);return;}
    $("examResultCard").hidden=true;
    setStatus("Imtihon tayyorlanmoqda…");
    try{
      const result=await client.rpc("idea_lab_start_education_course_level_exam",{p_level_id:levelId});
      if(result.error)throw result.error;
      renderExam(result.data||{});
    }catch(error){
      $("examCard").hidden=true;
      setStatus(error.message||"Imtihonni ochib bo‘lmadi.",true);
      const link=make("a","education-action","Ochiq guruhlarga qaytish →");
      link.href="education-courses.html";
      $("examStatus").append(document.createTextNode(" "));
      $("examStatus").append(link);
    }
  }

  async function submitExam(event){
    event.preventDefault();
    if(!attempt)return;
    const answers=[];
    for(const question of questions){
      const selected=$("levelExamQuestions").querySelector('input[name="answer-'+CSS.escape(String(question.id))+'"]:checked');
      if(!selected){setStatus("Topshirishdan oldin barcha savollarga javob bering.",true);return;}
      answers.push({question_id:String(question.id),answer_index:Number(selected.value)});
    }
    const button=$("submitLevelExam");
    button.disabled=true;button.textContent="Natija hisoblanmoqda…";
    try{
      const result=await client.rpc("idea_lab_submit_education_course_level_exam",{
        p_attempt_id:attempt.attempt_id,p_answers:answers
      });
      if(result.error)throw result.error;
      renderResult(result.data||{});
      setStatus("Javoblar tekshirildi.");
    }catch(error){
      setStatus(error.message||"Javoblarni topshirib bo‘lmadi.",true);
    }finally{
      button.disabled=false;button.textContent="Javoblarni topshirish";
    }
  }

  async function init(){
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){setStatus("Ta’lim akkaunt xizmati ulanmagan. Sahifani yangilang.",true);return;}
    client=auth.getClient();
    const session=await auth.getSession();
    if(!session?.ok||!session.data?.session?.user?.id){
      const next=location.pathname+location.search;
      location.replace("auth.html?next="+encodeURIComponent(next));return;
    }
    $("levelExamForm").addEventListener("submit",submitExam);
    await startExam();
  }
  init().catch(error=>setStatus(error.message||"Imtihon sahifasini ishga tushirib bo‘lmadi.",true));
})();