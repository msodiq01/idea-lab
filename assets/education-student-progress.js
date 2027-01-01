/* IDEA LAB Education — learner's saved lesson attendance and assessment history. */
(() => {
  "use strict";
  const status = document.getElementById("student-progress-status");
  const list = document.getElementById("student-progress-list");
  if (!status || !list) return;

  const make = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined && value !== null) node.textContent = String(value);
    return node;
  };
  const labels = {
    attendance: { pending:"Hali qayd etilmagan", present:"Qatnashdi", absent:"Qatnashmadi", excused:"Sababli" },
    reinforcement: { pending:"Kutilmoqda", completed:"Bajarildi" },
    exam: { pending:"Imtihon kutilmoqda", in_progress:"Imtihon jarayonida", completed:"To‘liq yakunlandi", needs_revision:"Qayta mustahkamlash kerak", needs_review:"Ustoz ko‘rigi kutilmoqda" },
  };
  const formatTime = (value, timezone) => {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Sana-vaqt ko‘rsatilmagan";
    try {
      return new Intl.DateTimeFormat("uz-UZ", { dateStyle:"medium", timeStyle:"short", timeZone:timezone || "Asia/Tashkent" }).format(date);
    } catch (_) { return date.toLocaleString("uz-UZ"); }
  };

  const tile = (label, value) => {
    const box=make("div","");
    box.style.cssText="padding:12px;border:1px solid var(--line);border-radius:11px;background:rgba(255,255,255,.025)";
    const caption=make("small","",label);
    caption.style.cssText="display:block;color:var(--muted);font-size:9px";
    const metric=make("b","",value);
    metric.style.cssText="display:block;font-size:19px;line-height:1.3;margin-top:4px;color:#e8ddff";
    box.append(caption,metric);
    return box;
  };

  function buildProgressOverview(rows) {
    const wrap=make("section","student-progress-overview");
    wrap.style.cssText="display:grid;gap:13px;margin:0 0 14px";
    const scores=rows.map(x=>Number(x.best_score)).filter(x=>Number.isFinite(x));
    const attended=rows.filter(x=>x.attendance_status==="present").length;
    const completed=rows.filter(x=>x.exam_status==="completed").length;
    const reinforced=rows.filter(x=>x.reinforcement_status==="completed").length;
    const average=scores.length ? Math.round(scores.reduce((a,b)=>a+b,0)/scores.length) : null;
    const grid=make("div","");
    grid.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:8px";
    [
      ["Jami darslar",String(rows.length)],
      ["Davomat",attended+" / "+rows.length],
      ["Imtihon yakunlandi",String(completed)],
      ["O‘rtacha eng yaxshi ball",average===null?"—":average+"/100"],
      ["AI mustahkamlash",reinforced+" / "+rows.length]
    ].forEach(([a,b])=>grid.append(tile(a,b)));
    wrap.append(grid);

    const points=rows.flatMap(row=>(Array.isArray(row.score_history)?row.score_history:[])
      .map(attempt=>({score:Number(attempt.score),max:Number(attempt.max_score)||100,date:attempt.created_at||row.starts_at,topic:row.topic||row.lesson_title||"Dars"})))
      .filter(p=>Number.isFinite(p.score)&&p.max>0)
      .sort((a,b)=>new Date(a.date)-new Date(b.date));
    const chart=make("div","");
    chart.style.cssText="padding:13px;border:1px solid var(--line);border-radius:13px;background:rgba(255,255,255,.02)";
    const chartHead=make("div","");
    chartHead.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px";
    chartHead.append(make("b","","Imtihon natijalari dinamikasi"),make("small","subject-hint",points.length+" ta baholangan urinish"));
    chart.append(chartHead);
    if(!points.length) {
      chart.append(make("p","subject-hint","Hozircha grafik chizish uchun baholangan imtihon natijasi yo‘q. Imtihon topshirilgach, natijalar shu yerda paydo bo‘ladi."));
    } else {
      const ns="http://www.w3.org/2000/svg";
      const svg=document.createElementNS(ns,"svg");
      svg.setAttribute("viewBox","0 0 600 190");
      svg.setAttribute("role","img");
      svg.setAttribute("aria-label","Imtihon natijalari vaqt bo‘yicha o‘zgarish grafigi");
      svg.setAttribute("width","100%");
      svg.setAttribute("height","auto");
      const add=(name,attrs,value)=>{
        const el=document.createElementNS(ns,name);
        Object.entries(attrs||{}).forEach(([k,v])=>el.setAttribute(k,String(v)));
        if(value!==undefined) el.textContent=String(value);
        svg.append(el); return el;
      };
      [0,25,50,75,100].forEach(v=>{
        const y=155-(v/100)*125;
        add("line",{x1:42,y1:y,x2:585,y2:y,stroke:"rgba(255,255,255,.12)","stroke-width":1});
        add("text",{x:32,y:y+3,"text-anchor":"end",fill:"#9ba3bb","font-size":9},v);
      });
      const coords=points.map((p,i)=>{
        const x=points.length===1?313:48+(i/(points.length-1))*530;
        const percent=Math.max(0,Math.min(100,(p.score/p.max)*100));
        return {x,y:155-(percent/100)*125,p,percent};
      });
      if(coords.length>1) add("polyline",{points:coords.map(p=>p.x+","+p.y).join(" "),fill:"none",stroke:"#a98aff","stroke-width":3,"stroke-linecap":"round","stroke-linejoin":"round"});
      coords.forEach((p,i)=>{
        const dot=add("circle",{cx:p.x,cy:p.y,r:5,fill:"#65d8e8",stroke:"#111629","stroke-width":2});
        const title=document.createElementNS(ns,"title");
        title.textContent=p.p.topic+": "+p.p.score+"/"+p.p.max;
        dot.append(title);
        if(i===0||i===coords.length-1||coords.length<=5) add("text",{x:p.x,y:Math.max(14,p.y-10),"text-anchor":"middle",fill:"#e8ddff","font-size":10},Math.round(p.percent)+"%");
      });
      chart.append(svg);
      chart.append(make("small","subject-hint","Grafik baholangan imtihon urinishlarini vaqt bo‘yicha ko‘rsatadi."));
    }
    wrap.append(chart);
    return wrap;
  }

  function buildLearningTimeline(rows, plans) {
    const section=make("section","student-learning-timeline");
    section.style.cssText="display:grid;gap:10px;margin:0 0 14px;padding:14px;border:1px solid rgba(169,138,255,.32);border-radius:13px;background:rgba(115,78,190,.06)";
    section.append(make("b","","Yagona o‘quv rivojlanish tarixi"));
    const events=[];
    (Array.isArray(rows)?rows:[]).forEach(row=>{
      const topic=row.topic||row.lesson_title||"Dars";
      const when=row.starts_at||row.created_at;
      if(when) events.push({when,type:"lesson",title:"Dars",detail:topic+" · "+(row.teacher_display_name||"Ustoz")});
      if(row.attendance_status && row.attendance_status!=="pending" && when)
        events.push({when,type:"attendance",title:"Davomat: "+(labels.attendance[row.attendance_status]||row.attendance_status),detail:topic});
      if(row.reinforcement_status==="completed" && when)
        events.push({when,type:"reinforcement",title:"AI mustahkamlash yakunlandi",detail:topic});
      (Array.isArray(row.score_history)?row.score_history:[]).forEach(attempt=>{
        if(attempt.created_at) events.push({when:attempt.created_at,type:"exam",title:"Imtihon natijasi: "+(attempt.score??"—")+"/"+(attempt.max_score||100),detail:topic+(attempt.teacher_feedback?" · Ustoz izohi: "+attempt.teacher_feedback:"")});
      });
    });
    (Array.isArray(plans)?plans:[]).forEach(plan=>{
      const topic=plan.topic||plan.title||"Qo‘shimcha dars";
      if(plan.created_at) events.push({when:plan.created_at,type:"plan",title:"Ustoz qo‘shimcha reja yubordi",detail:(plan.title||topic)+" · "+topic});
      if(plan.learner_submitted_at) events.push({when:plan.learner_submitted_at,type:"report",title:"O‘quvchi hisobot yubordi",detail:plan.learner_report||topic});
      if(plan.reviewed_at) events.push({when:plan.reviewed_at,type:"review",title:plan.status==="completed"?"Ustoz ishni tasdiqladi":plan.status==="revision_requested"?"Ustoz tuzatish so‘radi":"Ustoz ko‘rib chiqdi",detail:plan.teacher_feedback||topic});
    });
    events.sort((a,b)=>new Date(b.when)-new Date(a.when));
    if(!events.length) {
      section.append(make("p","subject-hint","Hozircha o‘quv tarixiga qo‘shiladigan voqealar yo‘q. Darslar va qo‘shimcha topshiriqlar boshlangach, hammasi shu yerda ketma-ket ko‘rinadi."));
      return section;
    }
    const listNode=make("div","");
    listNode.style.cssText="display:grid;gap:0";
    events.forEach((event,index)=>{
      const item=make("article","");
      item.style.cssText="display:grid;grid-template-columns:12px minmax(0,1fr);gap:10px;padding:9px 0;border-bottom:"+(index===events.length-1?"0":"1px solid var(--line)");
      const dot=make("span","");
      dot.style.cssText="width:9px;height:9px;border-radius:50%;margin-top:5px;background:"+(event.type==="review"?"#76d6b2":event.type==="exam"?"#65d8e8":"#a98aff")+";box-shadow:0 0 9px currentColor";
      const body=make("div","");
      body.style.cssText="display:grid;gap:3px;min-width:0";
      body.append(make("b","",event.title),make("small","subject-hint",formatTime(event.when,"Asia/Tashkent")));
      const detail=make("p","subject-hint",event.detail);
      detail.style.cssText="white-space:pre-wrap;overflow-wrap:anywhere;margin:2px 0 0";
      body.append(detail);item.append(dot,body);listNode.append(item);
    });
    section.append(listNode);
    return section;
  }

  async function loadAiRecommendations(client, rows) {
    const panel=make("section","student-ai-recommendations");
    panel.style.cssText="display:grid;gap:9px;padding:14px;margin:0 0 14px;border:1px solid rgba(169,138,255,.38);border-radius:13px;background:rgba(115,78,190,.09)";
    const heading=make("b","","AI shaxsiy o‘quv tavsiyalari");
    const message=make("p","subject-hint","Natijalaringiz tahlil qilinmoqda…");
    panel.append(heading,message);
    const anchor=list.querySelector(".student-progress-overview");
    if(anchor) anchor.before(panel); else list.prepend(panel);
    try {
      const result=await client.functions.invoke("education-student-progress-advisor",{body:{}});
      if(result?.error || !result?.data) throw result?.error || new Error("AI javobi olinmadi.");
      message.textContent=result.data.summary || "Tavsiyalar natijalaringiz asosida tayyorlandi.";
      const recs=Array.isArray(result.data.recommendations)?result.data.recommendations:[];
      if(!recs.length) {
        panel.append(make("p","subject-hint","Hozircha alohida tavsiya yo‘q. Yangi dars natijalari qo‘shilgach, qayta tahlil qilishingiz mumkin."));
      } else {
        recs.forEach((rec,index)=>{
          const card=make("article","");
          card.style.cssText="padding:10px;border:1px solid var(--line);border-radius:10px;background:rgba(8,12,28,.35);display:grid;gap:4px";
          const priority=rec.priority==="high"?"Muhim":rec.priority==="low"?"Keyinroq":"Tavsiya";
          card.append(make("small","subject-hint",(index+1)+". "+priority+" · "+(rec.topic||"Mavzu")));
          card.append(make("b","",rec.action||""));
          if(rec.reason) card.append(make("p","subject-hint",rec.reason));
          panel.append(card);
        });
      }
    } catch(error) {
      message.textContent=error?.message || "AI tavsiyalarini yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.";
    }
  }

  async function loadIndividualPlans(client, providedPlans) {
    const section=make("section","student-individual-learning-plans");
    section.style.cssText="display:grid;gap:10px;margin:0 0 14px;padding:14px;border:1px solid rgba(169,138,255,.32);border-radius:13px;background:rgba(115,78,190,.07)";
    section.append(make("b","","Ustoz yuborgan qo‘shimcha dars rejalari"));
    const message=make("p","subject-hint","Rejalar yuklanmoqda…");
    section.append(message);
    list.prepend(section);
    try {
      const result=await client.rpc("idea_lab_list_my_education_individual_learning_plans");
      if(result?.error || !Array.isArray(result?.data)) throw result?.error || new Error("Rejalarni yuklab bo‘lmadi.");
      const plans=result.data;
      section.replaceChildren(make("b","","Ustoz yuborgan qo‘shimcha dars rejalari"));
      if(!plans.length) {
        section.append(make("p","subject-hint","Hozircha qo‘shimcha reja yuborilmagan. Ustoz tasdiqlagan rejalar shu yerda ko‘rinadi."));
        return;
      }
      plans.forEach(plan=>{
        const card=make("article","");
        card.style.cssText="display:grid;gap:7px;padding:11px;border:1px solid var(--line);border-radius:10px;background:rgba(8,12,28,.35)";
        const completed=plan.status==="completed";
        const submitted=plan.status==="submitted";
        const canSubmit=!completed && !submitted;
        card.append(make("b","",plan.title||"Qo‘shimcha mashg‘ulot"));
        card.append(make("small","subject-hint","Mavzu: "+(plan.topic||"—")+" · Ustoz: "+(plan.teacher_display_name||"Ustoz")));
        const instructions=make("p","subject-hint",plan.instructions||"");
        instructions.style.whiteSpace="pre-wrap";
        card.append(instructions);
        const statusText=completed?"Ustoz tasdiqladi — yakunlandi":submitted?"Hisobot yuborildi — ustoz ko‘rigi kutilmoqda":plan.status==="revision_requested"?"Ustoz tuzatish so‘radi":"Bajarish kutilmoqda";
        const statusLabel=make("small","",statusText);
        statusLabel.style.cssText="color:"+(completed?"#76d6b2":submitted?"#e8c77a":"#c6a5ff")+";font-weight:700";
        card.append(statusLabel);
        if (plan.learner_submitted_at) card.append(make("small","subject-hint","Hisobot yuborilgan: "+formatTime(plan.learner_submitted_at,"Asia/Tashkent")));
        if (plan.reviewed_at) card.append(make("small","subject-hint","Ustoz ko‘rib chiqqan: "+formatTime(plan.reviewed_at,"Asia/Tashkent")));
        if(plan.teacher_feedback) {
          const feedback=make("p","subject-hint","Ustoz izohi: "+plan.teacher_feedback);
          feedback.style.whiteSpace="pre-wrap";
          card.append(feedback);
        }
        if(plan.learner_report) {
          const report=make("p","subject-hint","Yuborilgan hisobot: "+plan.learner_report);
          report.style.whiteSpace="pre-wrap";
          card.append(report);
        }
        if(canSubmit) {
          const reportField=make("textarea","form-input");
          reportField.rows=4;reportField.maxLength=3000;
          reportField.placeholder="Nimani bajardingiz? Qanday natijaga erishdingiz? Qaysi joyi qiyin bo‘ldi?";
          reportField.value=plan.learner_report||"";
          const submit=make("button","profile-secondary","Hisobotni ustozga yuborish");
          submit.type="button";
          submit.addEventListener("click",async()=>{
            if(submit.disabled)return;
            if(reportField.value.trim().length<10) {
              message.textContent="Hisobot kamida 10 ta belgidan iborat bo‘lsin.";
              return;
            }
            submit.disabled=true;submit.textContent="Yuborilmoqda…";
            try {
              const saved=await client.rpc("idea_lab_submit_my_education_individual_learning_plan",{
                p_plan_id:plan.id,p_learner_report:reportField.value.trim()
              });
              if(saved?.error)throw saved.error;
              statusLabel.textContent="Hisobot yuborildi — ustoz ko‘rigi kutilmoqda";
              statusLabel.style.color="#e8c77a";
              submit.remove();reportField.disabled=true;
            } catch(error) {
              submit.disabled=false;submit.textContent="Hisobotni ustozga yuborish";
              message.textContent=error?.message||"Hisobotni yuborib bo‘lmadi.";
            }
          });
          card.append(reportField,submit);
        }
        section.append(card);
      });
    } catch(error) {
      message.textContent=error?.message||"Qo‘shimcha rejalarni yuklab bo‘lmadi.";
    }
  }

  function courseLevelLabel(level) {
    if(level.status==="completed") return "Daraja yakunlandi";
    if(level.status==="unlocked") return "Keyingi daraja ochildi";
    if(level.status==="in_progress" && level.entry_method==="placement") return "Bilim darajasi aniqlandi";
    if(level.status==="in_progress" && level.member_status==="active" && level.group_status==="active") return "Faol guruh";
    if(level.status==="in_progress") return "O‘qish davom etmoqda";
    if(level.status==="available") return "Boshlash mumkin";
    return "Hali ochilmagan";
  }

  async function loadCourseProgress(client) {
    const statusNode=document.getElementById("student-course-progress-status");
    const root=document.getElementById("student-course-progress-list");
    if(!statusNode||!root)return;
    statusNode.textContent="Kurs progressi serverdan olinmoqda…";
    try {
      const result=await client.rpc("idea_lab_list_my_education_course_progress");
      if(result?.error)throw result.error;
      const courses=Array.isArray(result?.data?.items)?result.data.items:[];
      root.replaceChildren();
      if(!courses.length) {
        root.append(make("div","empty","Siz hali kursga qo‘shilmagansiz. Ochiq guruhlarni ko‘rib, birinchi darajadan boshlashingiz mumkin."));
        statusNode.textContent="Hozircha kurs progressi yo‘q.";
        return;
      }
      courses.forEach(course=>{
        const levels=Array.isArray(course.levels)?course.levels:[];
        const completed=levels.filter(level=>level.status==="completed").length;
        const percent=levels.length?Math.round(completed*100/levels.length):0;
        const card=make("article","");
        card.style.cssText="display:grid;gap:11px;padding:14px;border:1px solid var(--line);border-radius:12px;background:rgba(8,12,28,.34);min-width:0";
        const head=make("div","");
        head.style.cssText="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap";
        const title=make("div","");
        title.style.cssText="min-width:0";
        title.append(make("b","",course.title||"Kurs"));
        title.append(make("small","subject-hint",(course.subject_label||"Fan")+(course.grade_label?" · "+course.grade_label:"")));
        const summary=make("span","tag",completed+" / "+levels.length+" daraja");
        head.append(title,summary);
        const track=make("div","");
        track.setAttribute("role","progressbar");
        track.setAttribute("aria-label",course.title+" bo‘yicha yakunlangan darajalar");
        track.setAttribute("aria-valuemin","0");
        track.setAttribute("aria-valuemax","100");
        track.setAttribute("aria-valuenow",String(percent));
        track.style.cssText="height:7px;border-radius:10px;background:rgba(255,255,255,.09);overflow:hidden";
        const fill=make("span","");
        fill.style.cssText="display:block;width:"+percent+"%;height:100%;border-radius:10px;background:linear-gradient(90deg,#8b68e8,#65d8e8)";
        track.append(fill);
        card.append(head,track);
        const listNode=make("div","");
        listNode.style.cssText="display:grid;gap:8px";
        levels.forEach(level=>{
          const item=make("div","");
          item.style.cssText="display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px;padding:10px;border:1px solid var(--line);border-radius:10px;background:rgba(255,255,255,.018)";
          const info=make("div","");
          info.style.cssText="min-width:0;display:grid;gap:3px";
          info.append(make("b","",level.level_number+"-daraja · "+level.title));
          info.append(make("small","subject-hint",courseLevelLabel(level)));
          const meta=[];
          if(level.attempt_count)meta.push(level.attempt_count+" ta urinish");
          if(level.last_score!==null&&level.last_score!==undefined)meta.push("Oxirgi ball: "+Number(level.last_score).toFixed(0)+"/100");
          if(level.best_score!==null&&level.best_score!==undefined)meta.push("Eng yaxshi: "+Number(level.best_score).toFixed(0)+"/100");
          if(meta.length)info.append(make("small","subject-hint",meta.join(" · ")));
          item.append(info);
          const badge=make("span","tag",level.status==="completed"?"✓":level.status==="locked"?"🔒":level.status==="unlocked"?"↗":"•");
          item.append(badge);
          listNode.append(item);
          let href=null,label=null;
          if(level.status==="locked"&&Number(level.level_number)>1&&level.assessment_ready) {
            href="education-course-level-exam.html?level_id="+encodeURIComponent(level.level_id);
            label="Darajani aniqlash testi";
          } else if(level.status==="in_progress"&&level.member_status==="active"&&level.group_status==="active") {
            href="education-course-level-exam.html?level_id="+encodeURIComponent(level.level_id);
            label="Yakuniy imtihon";
          } else if(["available","unlocked"].includes(level.status)
            ||(level.status==="in_progress"&&level.entry_method==="placement")) {
            href="education-courses.html";
            label=level.entry_method==="placement"?"Guruh tanlash":"Guruhlarni ko‘rish";
          }
          if(href) {
            const action=make("a","student-lesson-actions",label+" →");
            action.href=href;
            action.style.cssText="display:inline-flex;align-items:center;justify-content:center;justify-self:end;min-height:32px;padding:6px 9px;border:1px solid rgba(150,103,255,.3);border-radius:8px;color:#e4d8ff;font-size:10px;font-weight:700;white-space:nowrap";
            item.append(action);
          }
          if(level.status==="in_progress"&&level.group_status!=="active"&&level.entry_method!=="placement") {
            info.append(make("small","subject-hint","Yakuniy imtihon guruh rasmiy boshlangach ochiladi."));
          }
          const topics=Array.isArray(level.topic_progress)?level.topic_progress:[];
          if(topics.length){
            const details=make("details","student-level-topics");
            details.style.cssText="grid-column:1/-1;margin-top:7px;padding:9px 10px;border:1px solid var(--line);border-radius:9px;background:rgba(255,255,255,.018)";
            const summary=make("summary","","Mavzular va darslar · "+topics.length);
            summary.style.cssText="cursor:pointer;color:#d8cbff;font-size:10px;font-weight:700";
            details.append(summary);
            const topicList=make("div","");
            topicList.style.cssText="display:grid;gap:8px;margin-top:10px";
            topics.forEach(topic=>{
              const topicCard=make("section","");
              topicCard.style.cssText="display:grid;gap:5px;padding:9px;border-left:2px solid rgba(150,103,255,.6);background:rgba(255,255,255,.018)";
              topicCard.append(make("b","",topic.topic_number+"-mavzu · "+topic.title));
              if(topic.description)topicCard.append(make("p","subject-hint",topic.description));
              if(topic.learning_objective)topicCard.append(make("small","subject-hint","Maqsad: "+topic.learning_objective));
              const sessions=Array.isArray(topic.sessions)?topic.sessions:[];
              topicCard.append(make("small","subject-hint",
                "Darslar: "+(topic.session_count||0)+" · Qatnashilgan: "+(topic.attended_count||0)+" · Imtihoni yakunlangan: "+(topic.completed_count||0)));
              if(sessions.length){
                sessions.forEach(session=>{
                  const row=make("div","");
                  row.style.cssText="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;padding:6px 0;border-top:1px solid var(--line)";
                  const when=session.starts_at?new Intl.DateTimeFormat("uz-UZ",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Tashkent"}).format(new Date(session.starts_at)):"Vaqt belgilanmagan";
                  const type=session.session_type==="lecture"?"Ma’ruza":"Amaliy mashg‘ulot";
                  const title=make("small","subject-hint",type+" · "+(session.plan_topic||topic.title)+" · "+when);
                  const state=make("small","tag",
                    session.exam_status==="completed"?"Imtihon yakunlandi":
                    session.exam_status==="needs_review"?"Ustoz ko‘rigi":
                    session.attendance_status==="present"?"Qatnashildi":
                    session.attendance_status==="absent"?"Qatnashilmadi":"Rejalashtirilgan");
                  row.append(title,state);topicCard.append(row);
                });
              }else{
                topicCard.append(make("small","subject-hint","Bu mavzu uchun guruh darslari hali rejalashtirilmagan."));
              }
              topicList.append(topicCard);
            });
            details.append(topicList);
            item.append(details);
          }
        });
        card.append(listNode);
        root.append(card);
      });
      statusNode.textContent=courses.length+" ta kurs bo‘yicha daraja progressi yangilandi.";
    } catch(error) {
      statusNode.textContent=error?.message||"Kurs progressini yuklab bo‘lmadi.";
      root.replaceChildren(make("div","empty",statusNode.textContent));
    }
  }

  let loading=false;
  let lastLoadedAt=0;
  const refreshButton=document.getElementById("refresh-student-progress");

  async function load() {
    if(loading)return;
    loading=true;
    if(refreshButton){refreshButton.disabled=true;refreshButton.textContent="Yangilanmoqda…";}
    status.textContent = "Dars natijalari serverdan yuklanmoqda…";
    try {
      const auth = window.IDEALAB_AUTH;
      if (!auth || typeof auth.getClient !== "function") throw new Error("Akkaunt xizmati yuklanmadi.");
      const client = auth.getClient();
      if (!client) throw new Error("Ta’lim serveri ulanmagan.");
      const [result, plansResult] = await Promise.all([
        client.rpc("idea_lab_list_my_education_learning_progress"),
        client.rpc("idea_lab_list_my_education_individual_learning_plans")
      ]);
      void loadCourseProgress(client);
      if (result?.error || !Array.isArray(result?.data)) throw new Error("Dars natijalarini yuklab bo‘lmadi.");
      if (plansResult?.error || !Array.isArray(plansResult?.data)) throw new Error("Qo‘shimcha darslar tarixini yuklab bo‘lmadi.");
      list.replaceChildren();
      list.append(buildLearningTimeline(result.data, plansResult.data));
      void loadIndividualPlans(client, plansResult.data);
      if (!result.data.length) {
        list.append(make("div","empty","Hozircha yakunlangan yoki qatnashuv qayd etilgan dars yo‘q. Darsga kirganingizdan keyin natijalar shu yerda ko‘rinadi."));
        status.textContent = "Hozircha natijalar yo‘q.";
        return;
      }
      list.append(buildProgressOverview(result.data));
      void loadAiRecommendations(client, result.data);
      result.data.forEach((row) => {
        const card = make("article","intro-moderation-card");
        card.style.cssText = "padding:14px;border:1px solid var(--line);border-radius:12px;background:rgba(255,255,255,.025);margin:0 0 10px";
        const heading = make("div","");
        heading.style.cssText = "display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap";
        const title = make("b","",row.topic || row.lesson_title || "Dars");
        title.style.cssText = "font-size:13px";
        const badge = make("span","tag",labels.exam[row.exam_status] || "Holat noma’lum");
        heading.append(title,badge);
        const meta = make("p","subject-hint","Ustoz: " + (row.teacher_display_name || "Ustoz") + " · " + formatTime(row.starts_at,row.timezone));
        const details = make("div","");
        details.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-top:10px";
        [
          ["Davomat",labels.attendance[row.attendance_status] || row.attendance_status],
          ["AI mustahkamlash",labels.reinforcement[row.reinforcement_status] || row.reinforcement_status],
          ["Imtihon",labels.exam[row.exam_status] || row.exam_status],
          ["Eng yaxshi natija",row.best_score === null || row.best_score === undefined ? "Hali yo‘q" : Number(row.best_score).toFixed(0) + "/100"],
          ["Imtihon urinishlari",String(row.attempt_count || 0)],
          ["Oxirgi imtihon",row.latest_score === null || row.latest_score === undefined ? "Hali yo‘q" : Number(row.latest_score).toFixed(0) + "/100"],
        ].forEach(([label,value]) => {
          const tile=make("div","");
          tile.style.cssText="padding:9px;border:1px solid var(--line);border-radius:9px;background:rgba(255,255,255,.02)";
          tile.append(make("small","",label),make("b","",value));
          tile.querySelector("small").style.cssText="display:block;color:var(--muted);font-size:9px";
          tile.querySelector("b").style.cssText="display:block;font-size:11px;margin-top:3px";
          details.append(tile);
        });
        card.append(heading,meta,details);
        const teacherNotes=(Array.isArray(row.score_history)?row.score_history:[])
          .filter(attempt=>typeof attempt.teacher_feedback==="string" && attempt.teacher_feedback.trim())
          .slice(-2);
        if(teacherNotes.length) {
          const feedback=make("div","");
          feedback.style.cssText="display:grid;gap:6px;margin-top:10px;padding:10px;border-left:3px solid #a98aff;background:rgba(169,138,255,.07);border-radius:0 9px 9px 0";
          feedback.append(make("b","","Ustozning fikr-mulohazasi"));
          teacherNotes.forEach(note=>feedback.append(make("p","subject-hint",note.teacher_feedback)));
          card.append(feedback);
        }
        if(row.exam_status==="needs_revision") card.append(make("p","subject-hint","Natija qayta tayyorlanish kerakligini ko‘rsatmoqda. Jonli dars xonasiga qaytib, AI bilan mavzuni yana mustahkamlashingiz mumkin."));
        if(row.exam_status==="needs_review") card.append(make("p","subject-hint","Javoblar avtomatik baholash uchun yetarli aniqlik bermadi. Ustoz tekshiruvi kutilmoqda."));
        list.append(card);
      });
      status.textContent = result.data.length + " ta dars natijasi ko‘rsatildi.";
    } catch (error) {
      status.textContent = error?.message || "Natijalarni yuklashda xatolik yuz berdi.";
      list.replaceChildren(make("div","empty",status.textContent));
    } finally {
      loading=false;
      lastLoadedAt=Date.now();
      if(refreshButton){refreshButton.disabled=false;refreshButton.textContent="Natijalarni yangilash";}
    }
  }

  refreshButton?.addEventListener("click",()=>void load());
  const refreshWhenReturned=()=>{
    if(document.visibilityState==="hidden"||Date.now()-lastLoadedAt<15000)return;
    if(window.IDEALAB_AUTH?.getClient?.())void load();
  };
  document.addEventListener("visibilitychange",refreshWhenReturned);
  window.addEventListener("focus",refreshWhenReturned);

  const auth=window.IDEALAB_AUTH;
  if (auth?.getClient?.()) void load();
  else {
    window.addEventListener("idea:student-auth-ready", () => void load(), { once:true });
    window.addEventListener("idea:teacher-auth-ready", () => void load(), { once:true });
  }
})();
