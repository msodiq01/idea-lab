/* IDEA LAB Education — learner's enrolled cohorts and applications. */
(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const days=["Yakshanba","Dushanba","Seshanba","Chorshanba","Payshanba","Juma","Shanba"];
  const make=(tag,cls,value)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!==undefined)el.textContent=String(value);return el;};
  function status(message,error=false){$("myGroupsStatus").textContent=message;$("myGroupsStatus").classList.toggle("error",Boolean(error));}
  function renderGroups(groups){
    const root=$("studentMyGroups");root.replaceChildren();
    const mine=groups.filter(g=>!g.teacher_owner);
    if(!mine.length){root.append(make("div","education-empty","Hozircha siz qabul qilingan guruhga ega emassiz. Ochiq guruhlarni ko‘rib, bepul sinov uchun ariza yuborishingiz mumkin."));return;}
    mine.forEach(group=>{
      const card=make("article","education-record");
      const head=make("div","education-record-top");
      head.append(make("h3","",group.title),make("span","education-status-pill",group.member_status==="trial"?"Bepul sinov":group.member_status==="active"?"Rasmiy a’zo":"A’zolik"));
      card.append(head,make("p","",group.course_title+" · "+group.level_title),
        make("p","",group.subject_label+" · "+group.member_count+" / "+group.capacity+" o‘quvchi"));
      (group.schedule_rules||[]).forEach(rule=>{
        const line=make("p","","");
        line.textContent=(rule.session_type==="lecture"?"Ma’ruza":"Amaliy")+" · "+days[Number(rule.weekday)]+" · "+rule.starts_at;
        card.append(line);
      });
      const room=make("a","education-action primary","Guruh xonasiga kirish →");
      room.href="education-group.html?id="+encodeURIComponent(group.group_id);
      const actions=make("div","education-group-toolbar");actions.append(room);
      if(group.member_status==="active"&&group.status==="active"&&group.level_id){
        const exam=make("a","education-action","Daraja yakuniy imtihoni →");
        exam.href="education-course-level-exam.html?level_id="+encodeURIComponent(group.level_id);
        actions.append(exam);
      }
      card.append(actions);
      root.append(card);
    });
  }
  function applicationLabel(app){
    if(app.status==="pending")return "Ustoz arizangizni ko‘rib chiqmoqda";
    if(app.status==="accepted_trial"&&app.member_status==="active")return "Rasmiy guruh a’zosiga aylandingiz";
    if(app.status==="accepted_trial"&&app.member_status==="trial")return "Bepul sinov guruhiga qabul qilindingiz";
    if(app.status==="accepted_trial")return "Sinovga qabul qarori saqlangan";
    if(app.status==="rejected")return "Ustoz bu safar arizani qabul qilmadi";
    if(app.status==="withdrawn")return "Sinov bosqichi yakunlandi; ushbu guruhga kirish yopilgan";
    return app.status||"Holat aniqlanmagan";
  }
  function renderApplications(apps){
    const root=$("studentApplications");root.replaceChildren();
    const mine=apps.filter(a=>a.learner_user_id===window.IDEALAB_CURRENT_USER_ID);
    if(!mine.length){root.append(make("div","education-empty","Hali guruhga ariza yubormagansiz."));return;}
    mine.forEach(app=>{
      const card=make("article","education-record");
      card.append(make("h3","",app.course_title+" · "+app.group_title),make("p","",applicationLabel(app)));
      if(app.status==="accepted_trial"&&["trial","active"].includes(app.member_status)){
        const link=make("a","education-action primary",app.member_status==="active"?"Rasmiy guruh xonasini ochish →":"Sinov guruhini ochish →");
        link.href="education-group.html?id="+encodeURIComponent(app.group_id);
        card.append(link);
      }
      root.append(card);
    });
  }
  async function init(){
    const auth=window.IDEALAB_AUTH;
    const configured=auth?.configure?.(window.IDEALAB_CONFIG,window.supabase);
    if(!configured?.ok){status("Akkaunt xizmati ulanmagan.",true);return;}
    const session=await auth.getSession();
    if(!session?.ok||!session.data?.session?.user?.id){location.replace("auth.html?next="+encodeURIComponent("education-my-groups.html"));return;}
    window.IDEALAB_CURRENT_USER_ID=session.data.session.user.id;
    const client=auth.getClient();
    const result=await client.rpc("idea_lab_list_my_education_courses_and_groups");
    if(result.error)throw result.error;
    const groups=Array.isArray(result.data?.groups)?result.data.groups:[];
    const apps=Array.isArray(result.data?.applications)?result.data.applications:[];
    renderGroups(groups);renderApplications(apps);
    status("Guruhlaringiz, a’zolik bosqichlari va arizalaringiz serverdan yangilandi.");
  }
  init().catch(error=>status(error.message||"Guruh ma’lumotlarini yuklab bo‘lmadi.",true));
})();
