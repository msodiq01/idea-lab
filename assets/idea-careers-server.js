/* IDEA LAB — server-backed career centre.
 * Vacancies display the employer-provided work contact. Applications remain visible only
 * to the applicant and the organization that published the vacancy.
 */
(() => {
  "use strict";
  const auth=window.IDEALAB_AUTH, data=window.IDEALAB_DATA;
  const $=id=>document.getElementById(id);
  const clean=value=>String(value??"").trim();
  const typeLabels={full_time:"To‘liq ish kuni",part_time:"Yarim stavka",remote:"Masofaviy",internship:"Amaliyot",freelance:"Frilans"};
  const statusLabels={submitted:"Ko‘rib chiqilmoqda",interview:"Suhbatga taklif",accepted:"Qabul qilindi",declined:"Rad etildi",withdrawn:"Qaytarib olindi"};
  let userId=null,jobs=[],ownedJobs=[],selectedJob=null,activeMode="seeker",appliedJobIds=new Set();
  const section=$("career-section"),jobList=$("jobList"),form=$("jobForm");
  function setCareerMode(mode){
    const active=["seeker","employer","cabinet"].includes(mode)?mode:"seeker";
    activeMode=active;
    const main=document.querySelector("main.wrap");
    if(main)main.dataset.careerWorkspace=active;

    // Notifications belong to both roles and must remain available in each view.
    const myActivity=$("ilMyActivitySection");
    if(myActivity){myActivity.dataset.careerFlow="both";myActivity.hidden=false;}
    document.querySelectorAll("[data-career-flow]").forEach(node=>{
      if(node.dataset.careerFlow==="both")node.hidden=false;
    });

    // Keep the three workspace controls and CSS visibility rules in sync.
    $("careerWorkspaceTabs")?.querySelectorAll("[data-career-tab-button]").forEach(button=>{
      const selected=button.dataset.careerTabButton===active;
      button.classList.toggle("is-active",selected);
      button.setAttribute("aria-selected",String(selected));
    });
    document.querySelectorAll(".career-apply-action").forEach(button=>{
      button.hidden=active==="employer";
    });
    const seekerButton=$("modeSeeker");
    const employerButton=$("modeEmployer");
    if(seekerButton)seekerButton.className=active==="seeker"?"btn green":"btn secondary";
    if(employerButton)employerButton.className=active==="employer"?"btn green":"btn secondary";

    const orgPanel=$("employerOrgPanel"),jobPanel=$("jobFormPanel");
    if(active==="employer"){
      if(orgPanel){orgPanel.hidden=false;orgPanel.removeAttribute("aria-hidden");}
      if(jobPanel){jobPanel.hidden=false;jobPanel.removeAttribute("aria-hidden");}
    }
  }
  $("careerWorkspaceTabs")?.addEventListener("click",event=>{
    const tab=event.target.closest("[data-career-tab-button]")?.dataset.careerTabButton;
    if(["seeker","employer","cabinet"].includes(tab))setCareerMode(tab);
  });
  $("modeSeeker")?.addEventListener("click",()=>setCareerMode("seeker"));
  // Register employer actions before the rest of the page runtime. A failure in
  // an unrelated feature must never disable the employer workspace controls.
  $("modeEmployer")?.addEventListener("click",()=>{
    setCareerMode("employer");
    const orgPanel=$("employerOrgPanel"),jobPanel=$("jobFormPanel");
    [orgPanel,jobPanel].forEach(panel=>{
      if(panel){panel.hidden=false;panel.removeAttribute("aria-hidden");panel.style.display="";}
    });
    loadOrganizations();
    orgPanel?.scrollIntoView({behavior:"smooth",block:"start"});
  });
  $("openJobPostForm")?.addEventListener("click",()=>{
    setCareerMode("employer");
    const orgPanel=$("employerOrgPanel"),jobPanel=$("jobFormPanel");
    [orgPanel,jobPanel].forEach(panel=>{
      if(panel){panel.hidden=false;panel.removeAttribute("aria-hidden");panel.style.display="";}
    });
    loadOrganizations();
    jobPanel?.scrollIntoView({behavior:"smooth",block:"start"});
  });
  const resumeForm=$("jobSeekerResumeForm"),matchBox=$("matchingJobs"),employerOrgForm=$("employerOrgForm");
  if(!section||!jobList||!form)return;
  jobList.replaceChildren();
  const legacyEmployerPanel=$("employerApplications")?.closest(".section");
  if(legacyEmployerPanel){legacyEmployerPanel.hidden=false;legacyEmployerPanel.removeAttribute("aria-hidden");legacyEmployerPanel.style.display="";}

  // The HTML already keeps the vacancy catalogue as a sibling after the resume section.
  // Do not move it after #matching-section: that would nest it inside #resume-section,
  // which is hidden in employer/cabinet modes and would hide the entire catalogue.
  const vacancyMap=$("ilJobMap");
  const careerHead=section.querySelector(".section-head");
  const vacancyFilters=section.querySelector(".searchrow");
  const vacancySummary=$("jobResultSummary");
  if(careerHead&&vacancyFilters&&vacancySummary&&jobList){
    const filterHeading=document.createElement("div");
    filterHeading.className="il-vacancy-filter-heading";
    filterHeading.innerHTML='<strong>Vakansiyalarni filtrlash</strong><span>Lavozim, hudud, maosh va ish turini tanlang</span>';
    careerHead.insertAdjacentElement("afterend",filterHeading);
    filterHeading.insertAdjacentElement("afterend",vacancyFilters);
    vacancyFilters.insertAdjacentElement("afterend",vacancySummary);
    if(vacancyMap){vacancySummary.insertAdjacentElement("afterend",vacancyMap);vacancyMap.insertAdjacentElement("afterend",jobList);}
    else vacancySummary.insertAdjacentElement("afterend",jobList);
    vacancySummary.style.marginTop="12px";
    jobList.style.marginBottom="20px";
  }
  section.style.display="block";
  section.style.visibility="visible";
  section.style.contentVisibility="visible";
  const notice=document.createElement("p");
  notice.className="notice";
  notice.setAttribute("role","status");
  notice.textContent="Xavfsizlik: vakansiya shartlari, ish beruvchi va yosh bo‘yicha talablarni ariza yuborishdan oldin ishonchli katta bilan tekshiring. E’londa aloqa uchun kiritilgan ism va ish telefoni hammaga ko‘rinadi; shaxsiy raqamingizni kiritmang.";
  section.insertBefore(notice,form.parentElement);

  const myPosts=document.createElement("section");
  myPosts.id="ilMyPostsSection";
  myPosts.className="section";
  myPosts.dataset.careerFlow="employer";
  myPosts.innerHTML='<div class="section-head"><div><h2>Mening e’lonlarim</h2><p>Bu yerda aynan shu IDEA LAB akkauntidan joylangan vakansiyalar va ularning holati ko‘rinadi. Boshqa qurilmada ham shu akkauntga kiring.</p></div><button class="btn secondary" id="ilRefreshCareerData" type="button">Ma’lumotlarni yangilash</button></div><div class="panel" id="ilEmployerDailyDashboard"><h3>Kunlik nomzodlar nazorati</h3><p class="notice">Keyingi bog‘lanish sanasi belgilangan nomzodlar, bugungi vazifalar va muddati o‘tgan eslatmalar.</p><div class="cards" id="ilEmployerFollowups"></div><h4>Bog‘lanilgan nomzodlar</h4><div class="cards" id="ilEmployerContactedCandidates"></div><h4>Suhbat bosqichidagi nomzodlar</h4><div class="cards" id="ilEmployerInterviewCandidates"></div></div><div class="panel" id="ilCentralApplicationsPanel"><h3>Yagona arizalar markazi</h3><p class="notice">Barcha vakansiyalaringizga kelgan arizalar bitta ro‘yxatda. Holat bo‘yicha filtrlashingiz mumkin.</p><div class="form-grid il-app-filter-grid"><div class="field"><label for="ilCentralApplicationSearch">Nomzod yoki vakansiya</label><input id="ilCentralApplicationSearch" type="search" placeholder="Ism, lavozim yoki shahar"></div><div class="field"><label for="ilCentralApplicationVacancy">Vakansiya</label><select id="ilCentralApplicationVacancy"><option value="">Barcha vakansiyalar</option></select></div><div class="field"><label for="ilCentralApplicationStatus">Ariza holati</label><select id="ilCentralApplicationStatus"><option value="">Barcha holatlar</option><option value="submitted">Yangi / ko‘rib chiqilmoqda</option><option value="interview">Suhbatga taklif</option><option value="accepted">Qabul qilindi</option><option value="declined">Rad etildi</option><option value="withdrawn">Qaytarib olindi</option></select></div><div class="field"><label for="ilCentralApplicationSort">Saralash</label><select id="ilCentralApplicationSort"><option value="newest">Eng yangi arizalar</option><option value="oldest">Eng eski arizalar</option><option value="candidate">Nomzod A–Z</option><option value="interview_first">Suhbat ustuvor</option></select></div></div><div id="ilCentralApplicationQuickFilters" class="il-app-quick-filters" aria-label="Ariza holati bo‘yicha tezkor filtrlar"></div><div class="il-app-results-head"><span id="ilCentralApplicationResultCount" aria-live="polite">Arizalar yuklanmoqda…</span><button class="btn secondary" id="ilClearCentralApplicationFilters" type="button">Filtrlarni tozalash</button></div><div class="cards" id="ilCentralApplications"></div></div><div id="ilMyJobPosts" class="cards"></div><h3 style="margin-top:22px">Vakansiya bo‘yicha arizalar</h3><p class="notice">Arizalarni alohida vakansiya bo‘yicha ham ko‘rishingiz mumkin.</p><div id="ilJobOwnerApplications" class="cards"></div>';
  section.append(myPosts);
  const myApps=document.createElement("section");
  myApps.id="ilMyApplicationsSection";
  myApps.className="section";
  myApps.dataset.careerFlow="seeker";
  myApps.innerHTML='<div class="section-head"><div><h2>Men yuborgan arizalar</h2><p>Vakansiyalarga yuborgan arizalaringiz va ularning holati.</p></div></div><div id="ilMyJobApplications" class="cards"></div>';
  section.append(myApps);
  const myActivity=document.createElement("section");
  myActivity.id="ilMyActivitySection";
  myActivity.className="section";
  myActivity.dataset.careerFlow="both";
  myActivity.innerHTML='<div class="section-head"><div><h2>Bildirishnomalar</h2><p>Ariza holati va ish beruvchi javoblari haqidagi yangilanishlar.</p></div></div><div id="ilMyJobActivity" class="cards"></div>';
  section.append(myActivity);

  // A single, calm overview for job seekers: resume readiness, applications and updates.
  const seekerCabinet=document.createElement("section");
  seekerCabinet.id="ilSeekerCabinetOverview";
  seekerCabinet.className="section il-seeker-cabinet";
  seekerCabinet.dataset.careerFlow="cabinet";
  seekerCabinet.innerHTML='<div class="section-head"><div><h2>Ish izlovchi kabineti</h2><p>Rezyumeingiz, arizalaringiz va ish beruvchilardan kelgan javoblar — bitta joyda.</p></div><span class="il-cabinet-live">Shaxsiy kabinet</span></div><div class="il-seeker-overview-grid"><article class="il-seeker-overview-card il-seeker-resume-card"><span class="il-seeker-overview-label">Rezyume tayyorligi</span><strong id="ilSeekerResumePercent">0%</strong><div class="il-seeker-progress" role="progressbar" aria-label="Rezyume tayyorligi" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="ilSeekerResumeProgress"></span></div><p id="ilSeekerResumeHint">Rezyumeni to‘ldiring — mos vakansiyalar aniqroq tanlanadi.</p><button class="btn secondary" type="button" data-seeker-cabinet-target="resume">Rezyumeni to‘ldirish</button></article><article class="il-seeker-overview-card"><span class="il-seeker-overview-label">Yuborilgan arizalar</span><strong id="ilSeekerApplicationCount">0</strong><p>Arizalaringiz holatini va ish beruvchi javobini kuzating.</p><button class="btn secondary" type="button" data-seeker-cabinet-target="applications">Arizalarimni ko‘rish</button></article><article class="il-seeker-overview-card"><span class="il-seeker-overview-label">Yangi bildirishnomalar</span><strong id="ilSeekerUnreadCount">0</strong><p>Suhbat taklifi va ariza holati o‘zgarishlarini shu yerda ko‘ring.</p><button class="btn secondary" type="button" data-seeker-cabinet-target="activity">Bildirishnomalarni ochish</button></article><article class="il-seeker-overview-card il-seeker-match-card"><span class="il-seeker-overview-label">Sizga mos imkoniyatlar</span><strong>Vakansiyalar</strong><p>Rezyumeingiz asosida mos ishlarni ko‘rib chiqing.</p><button class="btn green" type="button" data-seeker-cabinet-target="matches">Mos vakansiyalarni ko‘rish</button></article></div>';
  section.append(seekerCabinet);
  seekerCabinet.addEventListener("click",event=>{
    const target=event.target.closest("[data-seeker-cabinet-target]")?.dataset.seekerCabinetTarget;
    if(!target)return;
    const destinations={resume:["seeker","resume-section"],matches:["seeker","matching-section"],applications:["cabinet","ilMyApplicationsSection"],activity:["cabinet","ilMyActivitySection"]};
    const destination=destinations[target];if(!destination)return;
    setCareerMode(destination[0]);
    $(destination[1])?.scrollIntoView({behavior:"smooth",block:"start"});
  });

  const quickNav=document.createElement("div");
  quickNav.className="hero-actions";
  quickNav.innerHTML='<a class="btn secondary" href="#career-section">Ochiq vakansiyalar</a><a class="btn secondary" href="#ilMyPostsSection" data-career-flow="employer">Mening e’lonlarim</a><a class="btn secondary" href="#ilMyApplicationsSection" data-career-flow="seeker">Arizalarim</a><a class="btn secondary" href="#ilMyActivitySection" data-career-flow="both">Bildirishnomalar</a>';
  document.querySelector(".hero")?.append(quickNav);

  const oldCompany=$("companyName");
  if(oldCompany){
    const select=document.createElement("select");select.id="jobOrganization";select.required=true;select.className=oldCompany.className;
    select.innerHTML='<option value="">Tashkilotni tanlang</option>';
    const field=oldCompany.closest(".field");oldCompany.replaceWith(select);
    const label=field?.querySelector("label");if(label)label.textContent="Ish beruvchi tashkilot *";
  }
  const phoneField=$("employerPhone")?.closest(".field");if(phoneField)phoneField.remove();
  const formHint=document.createElement("p");formHint.className="notice";formHint.textContent="Vakansiya joylashtirish uchun IDEA LAB’da faol tashkilot egasi bo‘lishingiz kerak. Yuborilgan vakansiya moderator tekshiruviga tushadi; tasdiqlangach ochiq katalogda ko‘rinadi. Aloqa uchun mas’ul shaxs ismi va ish telefon raqami ochiq e’londa ko‘rinadi; faqat ish uchun mo‘ljallangan raqamni kiriting.";
  form.insertBefore(formHint,form.firstChild);

  const applicationPanel=document.createElement("div");
  applicationPanel.className="form-panel";
  applicationPanel.hidden=true;
  applicationPanel.innerHTML='<h3 id="ilApplyTitle">Vakansiyaga ariza</h3><p class="notice">Ariza yuborilganda ism-familiya, kasb yo‘nalishi, ko‘nikmalar, ta’lim va tajriba ma’lumotlaringiz ushbu ish beruvchiga ko‘rinadi. Telefon, pasport yoki uy manzilingizni kiritmang.</p><div id="ilApplyFeedback" class="notice" role="status" aria-live="polite" hidden></div><form id="ilApplyForm"><div class="field"><label for="ilApplyMessage">Ish beruvchiga xabar (10–2000 belgi)</label><textarea id="ilApplyMessage" required minlength="10" maxlength="2000" rows="5" placeholder="Tajriba, qiziqish va mosligingiz haqida yozing. Telefon, manzil yoki boshqa maxfiy ma’lumotlarni kiritmang."></textarea><div class="il-apply-message-meta"><small id="ilApplyMessageHint">Kamida 10 ta belgi kiriting.</small><small id="ilApplyMessageCount" aria-live="polite">0 / 2000</small></div></div><button class="btn btn-green" id="ilApplySubmit" type="submit" disabled>Ariza yuborish</button><button class="btn btn-secondary" id="ilApplyCancel" type="button">Bekor qilish</button></form>';
  jobList.insertAdjacentElement("afterend",applicationPanel);
  const applyMessage=$("ilApplyMessage"),applySubmit=$("ilApplySubmit");
  function updateApplyMessageState(){
    const length=clean(applyMessage?.value).length;
    const count=$("ilApplyMessageCount"),hint=$("ilApplyMessageHint");
    if(count)count.textContent=length+" / 2000";
    if(hint)hint.textContent=length<10?"Yana "+(10-length)+" ta belgi kiriting.":"Xabar yuborishga tayyor.";
    if(applySubmit)applySubmit.disabled=length<10||length>2000;
  }
  applyMessage?.addEventListener("input",updateApplyMessageState);
  updateApplyMessageState();

  function card(title,lines=[]){
    const node=document.createElement("article");node.className="card career-card";
    const h=document.createElement("h3");h.textContent=title;node.append(h);
    lines.filter(Boolean).forEach(value=>{const p=document.createElement("p");p.textContent=value;node.append(p);});
    return node;
  }
  function empty(node,message){node.replaceChildren();const p=document.createElement("p");p.className="empty";p.textContent=message;node.append(p);}
  function setStatus(message,isError=false){
    notice.textContent=message;
    notice.style.borderColor=isError?"rgba(255,100,124,.65)":"rgba(22,199,181,.35)";
  }
  function errorText(result){return result?.error?.message||"Server amali bajarilmadi. Qayta urinib ko‘ring.";}
  function attachJobChat(node,applicationId){
    if(!node||!applicationId||!data?.listJobChatMessages||!data?.sendJobChatMessage)return;
    const toggle=document.createElement("button");toggle.className="btn secondary il-job-chat-toggle";toggle.type="button";toggle.textContent="Muloqotni ochish";
    const panel=document.createElement("section");panel.className="il-job-chat-panel";panel.hidden=true;
    const heading=document.createElement("div");heading.className="il-job-chat-heading";
    const title=document.createElement("strong");title.textContent=activeMode==="employer"?"Nomzod bilan muloqot":"Ish beruvchi bilan muloqot";
    const refresh=document.createElement("button");refresh.className="btn secondary";refresh.type="button";refresh.textContent="Yangilash";
    heading.append(title,refresh);
    const messages=document.createElement("div");messages.className="il-job-chat-messages";messages.setAttribute("aria-live","polite");
    const privacy=document.createElement("p");privacy.className="il-job-chat-privacy";privacy.textContent="Xavfsizlik: telefon raqami, uy manzili, parol yoki pasport ma’lumotlarini yubormang. Muloqotni IDEA LAB ichida olib boring.";
    const form=document.createElement("form");form.className="il-job-chat-form";
    const input=document.createElement("textarea");input.rows=3;input.maxLength=2000;input.required=true;input.placeholder="Xabaringizni yozing (1–2000 belgi)…";input.setAttribute("aria-label","Muloqot xabari");
    const meta=document.createElement("div");meta.className="il-job-chat-meta";meta.textContent="0 / 2000";
    const send=document.createElement("button");send.className="btn green";send.type="submit";send.textContent="Yuborish";send.disabled=true;
    const status=document.createElement("p");status.className="il-job-chat-status";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
    input.addEventListener("input",()=>{const length=clean(input.value).length;meta.textContent=length+" / 2000";send.disabled=length<1||length>2000;});
    form.append(input,meta,send,status);panel.append(heading,privacy,messages,form);
    let loading=false;
    async function loadMessages(){
      if(loading)return false;loading=true;refresh.disabled=true;toggle.disabled=true;
      const hasExistingMessages=!!messages.querySelector(".il-job-chat-bubble");
      if(!hasExistingMessages){messages.replaceChildren();const pending=document.createElement("p");pending.className="empty";pending.textContent="Xabarlar yuklanmoqda…";messages.append(pending);}
      else status.textContent="Xabarlar yangilanmoqda…";
      try{
        const result=await data.listJobChatMessages(applicationId);
        if(!result.ok){if(hasExistingMessages)status.textContent="Yangilash amalga oshmadi: "+errorText(result);else empty(messages,errorText(result));return false;}
        status.textContent="";
        const entries=Array.isArray(result.data)?result.data:[];
        messages.replaceChildren();
        if(!entries.length){empty(messages,"Hozircha xabar yo‘q. Birinchi xabarni yuborishingiz mumkin.");return true;}
        entries.forEach(entry=>{
          const own=entry.sender_id===userId;
          const bubble=document.createElement("article");bubble.className="il-job-chat-bubble"+(own?" is-own":"");
          const who=document.createElement("strong");who.textContent=own?"Siz":(activeMode==="employer"?"Nomzod":"Ish beruvchi");
          const body=document.createElement("p");body.textContent=entry.body||"";
          const time=document.createElement("time");const date=new Date(entry.created_at);time.textContent=Number.isNaN(date.getTime())?"":date.toLocaleString("uz-UZ");
          bubble.append(who,body,time);messages.append(bubble);
        });
        messages.scrollTop=messages.scrollHeight;
        return true;
      }catch(error){const message=error?.message||"Xabarlarni yuklab bo‘lmadi.";if(hasExistingMessages)status.textContent="Yangilash amalga oshmadi: "+message;else empty(messages,message);return false;}
      finally{loading=false;refresh.disabled=false;toggle.disabled=false;}
    }
    toggle.setAttribute("aria-expanded","false");
    toggle.addEventListener("click",async()=>{panel.hidden=!panel.hidden;toggle.setAttribute("aria-expanded",panel.hidden?"false":"true");toggle.textContent=panel.hidden?"Muloqotni ochish":"Muloqotni yopish";if(!panel.hidden&&!panel.dataset.loaded){const loaded=await loadMessages();if(loaded)panel.dataset.loaded="true";}});
    refresh.addEventListener("click",loadMessages);
    form.addEventListener("submit",async event=>{
      event.preventDefault();const body=clean(input.value);if(!body||body.length>2000)return;
      send.disabled=true;refresh.disabled=true;status.textContent="Xabar yuborilmoqda…";
      try{
        const result=await data.sendJobChatMessage(applicationId,body);
        if(!result.ok){status.textContent=errorText(result);send.disabled=false;refresh.disabled=false;return;}
        input.value="";meta.textContent="0 / 2000";status.textContent="Xabar yuborildi.";await loadMessages();
      }catch(error){status.textContent=error?.message||"Xabar yuborilmadi. Qayta urinib ko‘ring.";send.disabled=false;refresh.disabled=false;}
    });
    node.append(toggle,panel);
  }
  function employmentType(raw){
    const found=Object.entries(typeLabels).find(([key])=>key===raw);return found?found[1]:"Boshqa";
  }
  function locationLabel(job){
    return [clean(job.region_label),clean(job.district_label),clean(job.location_label)].filter(Boolean).join(" · ")||"Hudud ko‘rsatilmagan";
  }
  function updateCounts(visibleCount=jobs.length){
    const allExternal=Array.isArray(window.IDEALAB_EXTERNAL_VACANCIES)?window.IDEALAB_EXTERNAL_VACANCIES:[];
    const externalStats=allExternal.map(job=>{
      const placeParts=clean(job.place).split("·").map(part=>part.trim()).filter(Boolean);
      return {
        title:clean(job.title)||"Lavozim ko‘rsatilmagan",
        region_label:clean(job.region)||"Hudud ko‘rsatilmagan",
        district_label:placeParts[0]||"Joylashuv ko‘rsatilmagan",
        location_label:placeParts.slice(1).join(" · "),
        company_name:clean(job.company)||"Tashqi e’lon",
        openings_count:1,
        published_at:(clean(job.date).match(/\d{2}\.\d{2}\.\d{4}/)?.[0]||"").split(".").reverse().join("-")||null
      };
    });
    const visibleExternalCount=jobList.querySelectorAll('[data-il-external-vacancy="true"]').length;
    const statsJobs=jobs.filter(job=>!isTestVacancy(job)).concat(externalStats);
    const statsVisibleCount=visibleCount+visibleExternalCount;
    const statsSummary=$("jobResultSummary");if(statsSummary)statsSummary.textContent=statsVisibleCount+" ta vakansiya ko‘rsatildi. Jami "+statsJobs.length+" ta faol e’lon hisobga olindi.";
    if($("jobCount"))$("jobCount").textContent=String(statsJobs.length);
    const statsRows=$("vacancyStatsRows");
    if(statsRows){
      statsRows.replaceChildren();
      [["Jami faol e’lonlar",statsJobs.length],["Jami ish o‘rinlari",statsJobs.reduce((sum,job)=>sum+(Number(job.openings_count)||1),0)],["Filtrdan keyin ko‘rinayotgan e’lonlar",statsVisibleCount],["E’lon joylangan hududlar",new Set(statsJobs.map(job=>clean(job.region_label)||clean(job.location_label)||"Hudud ko‘rsatilmagan")).size]].forEach(([label,value])=>{
        const row=document.createElement("tr"),left=document.createElement("td"),right=document.createElement("td");
        left.textContent=label;right.textContent=String(value);right.style.textAlign="right";
        [left,right].forEach(cell=>{cell.style.padding="10px";cell.style.borderTop="1px solid var(--border,rgba(255,255,255,.12))";});
        row.append(left,right);statsRows.append(row);
      });
    }
    const employerTotals=new Map();
    statsJobs.forEach(job=>{
      const employer=clean(job.company_name)||"Tashkilot ko‘rsatilmagan";
      const totals=employerTotals.get(employer)||{posts:0,openings:0};
      totals.posts+=1;totals.openings+=Number(job.openings_count)||1;employerTotals.set(employer,totals);
    });
    const employerRows=$("vacancyEmployerRows");
    if(employerRows){
      employerRows.replaceChildren();
      [...employerTotals.entries()].sort((a,b)=>b[1].openings-a[1].openings||a[0].localeCompare(b[0],"uz")).slice(0,10).forEach(([employer,totals])=>{
        const row=document.createElement("tr"),left=document.createElement("td"),posts=document.createElement("td"),openings=document.createElement("td");
        left.textContent=employer;posts.textContent=String(totals.posts);openings.textContent=String(totals.openings);
        posts.style.textAlign="right";openings.style.textAlign="right";
        [left,posts,openings].forEach(cell=>{cell.style.padding="10px";cell.style.borderTop="1px solid var(--border,rgba(255,255,255,.12))";});
        row.append(left,posts,openings);employerRows.append(row);
      });
      if(!employerTotals.size){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=3;cell.textContent="Ish beruvchilar statistikasi uchun ma’lumot topilmadi.";cell.style.padding="10px";row.append(cell);employerRows.append(row);}
    }
    const monthTotals=new Map();
    const now=new Date();
    for(let offset=5;offset>=0;offset--){
      const date=new Date(now.getFullYear(),now.getMonth()-offset,1);
      const key=date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0");
      monthTotals.set(key,{label:date.toLocaleDateString("uz-UZ",{month:"long",year:"numeric"}),posts:0,openings:0});
    }
    statsJobs.forEach(job=>{
      const rawDate=job.published_at||job.created_at;
      if(!rawDate)return;
      const date=new Date(rawDate);if(Number.isNaN(date.getTime()))return;
      const key=date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0");
      const totals=monthTotals.get(key);if(totals){totals.posts+=1;totals.openings+=Number(job.openings_count)||1;}
    });
    const trendRows=$("vacancyTrendRows");
    if(trendRows){
      trendRows.replaceChildren();
      [...monthTotals.values()].forEach(totals=>{
        const row=document.createElement("tr"),left=document.createElement("td"),posts=document.createElement("td"),openings=document.createElement("td");
        left.textContent=totals.label;posts.textContent=String(totals.posts);openings.textContent=String(totals.openings);
        posts.style.textAlign="right";openings.style.textAlign="right";
        [left,posts,openings].forEach(cell=>{cell.style.padding="10px";cell.style.borderTop="1px solid var(--border,rgba(255,255,255,.12))";});
        row.append(left,posts,openings);trendRows.append(row);
      });
    }
    const regions=new Map();
    statsJobs.forEach(job=>{
      const region=clean(job.region_label)||"Hudud ko‘rsatilmagan";
      const district=clean(job.district_label)||clean(job.location_label)||"Tuman ko‘rsatilmagan";
      const key=region+"|||"+district;
      const totals=regions.get(key)||{region,district,posts:0,openings:0};
      totals.posts+=1;totals.openings+=Number(job.openings_count)||1;regions.set(key,totals);
    });
    const professionTotals=new Map();
    statsJobs.forEach(job=>{
      const profession=clean(job.title)||"Lavozim ko‘rsatilmagan";
      const totals=professionTotals.get(profession)||{posts:0,openings:0};
      totals.posts+=1;totals.openings+=Number(job.openings_count)||1;professionTotals.set(profession,totals);
    });
    const professionRows=$("vacancyProfessionRows");
    if(professionRows){
      professionRows.replaceChildren();
      [...professionTotals.entries()].sort((a,b)=>b[1].openings-a[1].openings||a[0].localeCompare(b[0],"uz")).forEach(([profession,totals])=>{
        const row=document.createElement("tr"),left=document.createElement("td"),posts=document.createElement("td"),openings=document.createElement("td");
        left.textContent=profession;posts.textContent=String(totals.posts);openings.textContent=String(totals.openings);
        posts.style.textAlign="right";openings.style.textAlign="right";
        [left,posts,openings].forEach(cell=>{cell.style.padding="10px";cell.style.borderTop="1px solid var(--border,rgba(255,255,255,.12))";});
        row.append(left,posts,openings);professionRows.append(row);
      });
      if(!professionTotals.size){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=3;cell.textContent="Kasblar statistikasi uchun vakansiya topilmadi.";cell.style.padding="10px";row.append(cell);professionRows.append(row);}
    }
    const regionRows=$("vacancyRegionRows");
    if(regionRows){
      regionRows.replaceChildren();
      [...regions.values()].sort((a,b)=>b.posts-a.posts||a.region.localeCompare(b.region,"uz")||a.district.localeCompare(b.district,"uz")).forEach(totals=>{
        const row=document.createElement("tr"),regionCell=document.createElement("td"),districtCell=document.createElement("td"),posts=document.createElement("td"),openings=document.createElement("td");
        regionCell.textContent=totals.region;districtCell.textContent=totals.district;posts.textContent=String(totals.posts);openings.textContent=String(totals.openings);
        posts.style.textAlign="right";openings.style.textAlign="right";
        [regionCell,districtCell,posts,openings].forEach(cell=>{cell.style.padding="10px";cell.style.borderTop="1px solid var(--border,rgba(255,255,255,.12))";});
        row.append(regionCell,districtCell,posts,openings);regionRows.append(row);
      });
      if(!regions.size){const row=document.createElement("tr"),cell=document.createElement("td");cell.colSpan=4;cell.textContent="Hududiy statistika uchun vakansiya topilmadi.";cell.style.padding="10px";row.append(cell);regionRows.append(row);}
    }
  }
    window.IDEALAB_REFRESH_VACANCY_STATS=()=>renderJobs();
  function contactBlock(job){
    if(!job.contact_name&&!job.contact_phone)return null;
    const box=document.createElement("p");box.className="notice";
    const label=document.createElement("strong");label.textContent="Aloqa uchun: ";box.append(label);
    if(job.contact_name){const name=document.createElement("span");name.textContent=job.contact_name;box.append(name);}
    if(job.contact_name&&job.contact_phone){box.append(document.createTextNode(" · "));}
    if(job.contact_phone){
      const phone=document.createElement("a");phone.href="tel:"+String(job.contact_phone).replace(/[^0-9+]/g,"");
      phone.textContent=job.contact_phone;phone.style.color="var(--career-secondary)";phone.style.fontWeight="700";box.append(phone);
    }
    return box;
  }
  function isTestVacancy(job){
    const title=clean(job.title).toLocaleLowerCase("uz-UZ");
    // Only classify a listing as a placeholder from its identity fields.
    // A real vacancy must not disappear just because its description or one
    // required skill contains a common word such as "test".
    const identity=[title,clean(job.company_name).toLocaleLowerCase("uz-UZ")].filter(Boolean);
    const placeholders=identity.some(value=>
      /^(appexs|nome|ish qilish|test|sss+|a{6,}|sdgdfg+)$/i.test(value)
      || /^(a{6,}|s{5,}|[a-z]{2,}(g{3,}|d{3,}|f{3,})[a-z]*)$/i.test(value)
    );
    const pizzaTest=/^pizza(?: maker)?$/i.test(title)
      &&(!clean(job.company_name)||!clean(job.description));
    return placeholders||pizzaTest;
  }
  function buildExternalVacancyFallback(job){
    const node=document.createElement("article");
    node.className="card career-vacancy-card";
    node.dataset.ilExternalVacancy="true";
    const heading=document.createElement("h3");
    heading.textContent=clean(job.title)||"Lavozim ko‘rsatilmagan";
    node.append(heading);
    const meta=document.createElement("p");
    meta.textContent=[job.place,"Joylangan: "+job.date,job.pay,job.schedule].filter(Boolean).join(" · ");
    node.append(meta);
    const details=document.createElement("p");
    details.className="career-description";
    details.textContent=clean(job.details);
    node.append(details);
    const contact=document.createElement("p");
    contact.className="notice";
    const phones=Array.isArray(job.contacts)?job.contacts:[];
    if(job.contact_public_consent===true&&phones.length){
      contact.append(document.createTextNode("Aloqa: "));
      phones.forEach((phone,index)=>{
        if(index)contact.append(document.createTextNode(" · "));
        const link=document.createElement("a");
        link.href="tel:"+String(phone).replace(/[^0-9+]/g,"");
        link.textContent=phone;
        contact.append(link);
      });
    }else if(job.contact_public_consent===true&&job.telegram){
      const link=document.createElement("a");
      link.href="https://t.me/"+encodeURIComponent(job.telegram);
      link.target="_blank";link.rel="noopener noreferrer";
      link.textContent="@"+job.telegram;
      contact.append(document.createTextNode("Telegram: "),link);
    }else contact.textContent="Aloqa uchun asl manbaga o‘ting; kontakt ma’lumoti manbadan ko‘chirilmagan.";
    node.append(contact);
    const source=document.createElement("p");
    source.className="career-description";
    const link=document.createElement("a");
    link.href=job.source;link.target="_blank";link.rel="noopener noreferrer";
    link.textContent="Asl e’lon / manba";
    source.append(document.createTextNode("Manba: "),link);
    node.append(source);
    return node;
  }
  function renderJobs(){
    jobList.replaceChildren();
    const q=clean($("jobSearch")?.value).toLocaleLowerCase("uz-UZ");
    const f=clean($("jobFilter")?.value);
    const locationQuery=clean($("jobLocationFilter")?.value).toLocaleLowerCase("uz-UZ");
    const category=clean($("jobCategoryFilter")?.value);
    const salaryFloor=Number($("jobSalaryFilter")?.value||0);
    const sortMode=$("jobSort")?.value||"newest";
    const categoryOf=job=>{
      const text=[job.title,job.company_name,job.description,job.details,job.company].map(clean).join(" ").toLocaleLowerCase("uz-UZ");
      const patterns={
        office:/administrator|admin|operator|menejer|manager|kotib|hisobchi|buxgalter|hr|kadr|ofis/,
        sales:/sotuv|savdo|agent|konsultant|maslahatchi|diler|merchand|кассир/,
        service:/ofitsiant|oshpaz|povar|farrosh|tozal|mehmonxona|hotel|resepshen|resepsion|haydovchi|usta|xizmat/,
        education:/o‘qituvchi|oqituvchi|teacher|tarbiyachi|psixolog|repetitor|ustoz|ta’lim|kurs/,
        production:/ishlab chiqar|sex|qadoq|fabrika|zavod|tikuvchi|payvand|slesar/
      };
      return Object.entries(patterns).find(([,pattern])=>pattern.test(text))?.[0]||"other";
    };
    const publishedTime=job=>{
      const raw=clean(job.date||job.created_at||job.published_at);
      const match=raw.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      if(match)return new Date(Number(match[3]),Number(match[2])-1,Number(match[1])).getTime();
      const time=Date.parse(raw);return Number.isFinite(time)?time:0;
    };
    const salaryNumber=job=>{
      const label=clean(job.salary_label).toLocaleLowerCase("uz-UZ");
      const first=label.match(/\d[\d\s.,]*/);if(!first)return 0;
      const raw=first[0].trim().replace(/\s/g,"").replace(/,/g,".");
      const amount=Number(raw);if(!Number.isFinite(amount))return 0;
      if(/mln|million|млн/.test(label))return amount*1000000;
      if(/ming|тыс/.test(label))return amount*1000;
      return amount;
    };
    const visible=jobs.filter(job=>{
      if(isTestVacancy(job))return false;
      const hay=[job.title,job.company_name,job.region_label,job.district_label,job.location_label,job.description,job.schedule_label,employmentType(job.employment_type),...(job.required_skills||[])].join(" ").toLocaleLowerCase("uz-UZ");
      const location=[job.region_label,job.district_label,job.location_label].map(clean).join(" ").toLocaleLowerCase("uz-UZ");
      const salary=salaryNumber(job);
      return hay.includes(q)&&(!locationQuery||location.includes(locationQuery))&&(!f||employmentType(job.employment_type)===f)&&(!category||categoryOf(job)===category)&&(!salaryFloor||(salary>0&&salary>=salaryFloor));
    });
    const externalJobs=Array.isArray(window.IDEALAB_EXTERNAL_VACANCIES)?window.IDEALAB_EXTERNAL_VACANCIES:[];
    const externalSalary=job=>{
      // External vacancy sources commonly group UZS amounts with spaces
      // (for example, "7 500 000–11 000 000 so‘m"). Parse the first
      // stated amount as the minimum salary for filtering and sorting.
      const label=clean(job.pay).toLocaleLowerCase("uz-UZ");
      const match=label.match(/(\d{1,3}(?:[\s\u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*(mln|million|млн|ming|тыс)?/i);
      if(!match)return 0;
      const amount=Number(match[1].replace(/[\s\u00a0]/g,"").replace(",","."));
      if(!Number.isFinite(amount))return 0;
      return /mln|million|млн/.test(match[2]||"")?amount*1000000:/ming|тыс/.test(match[2]||"")?amount*1000:amount;
    };
    const externalVisible=externalJobs.filter(job=>{
      const hay=[job.title,job.region,job.place,job.company,job.pay,job.schedule,job.details,job.date,...(job.contacts||[]),job.telegram].join(" ").toLocaleLowerCase("uz-UZ");
      const location=[job.region,job.place].map(clean).join(" ").toLocaleLowerCase("uz-UZ");
      const schedule=clean(job.schedule).toLocaleLowerCase("uz-UZ");
      const kind=/masofaviy|remote/.test(schedule)?"Masofaviy":/amaliyot|intern/.test(schedule)?"Amaliyot":/yarim|part.?time/.test(schedule)?"Yarim stavka":/to‘liq|to'liq|08:00|09:00|10:00|11:00/.test(schedule)?"To‘liq ish kuni":"";
      const salary=externalSalary(job);
      return hay.includes(q)&&(!locationQuery||location.includes(locationQuery))&&(!f||kind===f)&&(!category||categoryOf(job)===category)&&(!salaryFloor||(salary>0&&salary>=salaryFloor));
    });
    const entries=[
      ...externalVisible.map(job=>({kind:"external",job,title:clean(job.title),salary:externalSalary(job)})),
      ...visible.map(job=>({kind:"internal",job,title:clean(job.title),salary:salaryNumber(job)}))
    ];
    if(sortMode==="title")entries.sort((a,b)=>a.title.localeCompare(b.title,"uz"));
    else if(sortMode==="salary")entries.sort((a,b)=>b.salary-a.salary||a.title.localeCompare(b.title,"uz"));
    else if(sortMode==="newest")entries.sort((a,b)=>publishedTime(b.job)-publishedTime(a.job)||a.title.localeCompare(b.title,"uz"));
    if(!entries.length){
      const emptyNotice=document.createElement("p");
      emptyNotice.className="empty";
      emptyNotice.textContent="Faol vakansiyalar topilmadi. Qidiruv va filtrlarni o‘zgartirib ko‘ring.";
      jobList.append(emptyNotice);
    }
    entries.forEach(entry=>{
      if(entry.kind==="external"){
        const node=typeof window.IDEALAB_BUILD_EXTERNAL_VACANCY_CARD==="function"
          ?window.IDEALAB_BUILD_EXTERNAL_VACANCY_CARD(entry.job)
          :buildExternalVacancyFallback(entry.job);
        if(!node){jobList.append(buildExternalVacancyFallback(entry.job));return;}
        const status=document.createElement("p");
        status.className="notice";
        status.textContent="Tashqi e’lon — ish o‘rni holati ish beruvchi bilan qayta tasdiqlanmagan.";
        node.insertBefore(status,node.children[1]||null);
        jobList.append(node);
        return;
      }
      const job=entry.job;
      const node=card(job.title,[job.company_name,job.description]);
      node.dataset.ilTitle=clean(job.title);
      node.dataset.ilRegion=clean(job.region_label);
      node.dataset.ilDistrict=clean(job.district_label);
      node.dataset.ilLocation=clean(job.location_label);
      node.dataset.ilCompany=clean(job.company_name);
      node.dataset.ilSalary=clean(job.salary_label)||"Maosh kelishiladi";
      node.dataset.ilSchedule=clean(job.schedule_label)||employmentType(job.employment_type);
      node.dataset.ilPublished=clean(job.created_at||job.published_at);
      node.dataset.ilVacancyOrigin="platform";
      node.dataset.ilEmployerConfirmed=job.employer_confirmed_at?"true":"false";
      const latitude=Number(job.latitude??job.lat??job.location_latitude);
      const longitude=Number(job.longitude??job.lng??job.location_longitude);
      if(Number.isFinite(latitude)&&Math.abs(latitude)<=90&&(job.latitude??job.lat??job.location_latitude)!=null)node.dataset.ilLatitude=String(latitude);
      if(Number.isFinite(longitude)&&Math.abs(longitude)<=180&&(job.longitude??job.lng??job.location_longitude)!=null)node.dataset.ilLongitude=String(longitude);
      const paragraphs=node.querySelectorAll("p");
      if(paragraphs[1]){
        const description=paragraphs[1];description.className="career-description";
        const details=document.createElement("details");details.className="il-vacancy-description";
        const summary=document.createElement("summary");summary.textContent="Vazifalar va talablarni ko‘rish";
        details.append(summary,description);description.replaceWith(details);
      }
      const meta=document.createElement("div");meta.className="career-meta";
      const chips=[locationLabel(job),employmentType(job.employment_type),job.schedule_label||"",Number(job.openings_count)>1?String(job.openings_count)+" ta ish o‘rni":"1 ta ish o‘rni",job.experience_years_min>0?"Tajriba: "+job.experience_years_min+" yil":"Tajriba shart emas",job.salary_label||"Maosh kelishiladi"];
      chips.filter(Boolean).forEach((label,index)=>{const chip=document.createElement("span");chip.className="career-chip"+(index===5?" career-salary":"");chip.textContent=label;meta.append(chip);});
      const skills=job.required_skills||[];
      if(skills.length){const skillLine=document.createElement("p");skillLine.textContent="Ko‘nikmalar: "+skills.join(", ");node.append(skillLine);}
      node.insertBefore(meta,node.children[1]||null);
      const contact=contactBlock(job);if(contact)node.append(contact);
      const actions=document.createElement("div");actions.className="card-actions";
      const apply=document.createElement("button");apply.className="btn btn-green";apply.type="button";
      const alreadyApplied=appliedJobIds.has(job.id);
      apply.textContent=alreadyApplied?"Avval ariza yuborilgan":userId?"Ariza yuborish":"Kirish orqali ariza yuborish";
      apply.disabled=alreadyApplied;
      apply.setAttribute("aria-label",alreadyApplied?job.title+" vakansiyasiga avval ariza yuborilgan":job.title+" vakansiyasiga ariza yuborish");
      apply.classList.add("career-apply-action");apply.hidden=activeMode==="employer";
      apply.addEventListener("click",()=>{
        if(!userId){location.href="auth.html?next=career.html";return;}
        selectedJob=job;$("ilApplyTitle").textContent=job.title+" — ariza";
        $("ilApplyMessage").value="";$("ilApplyFeedback").hidden=true;$("ilApplyFeedback").textContent="";updateApplyMessageState();applicationPanel.hidden=false;applicationPanel.scrollIntoView({behavior:"smooth",block:"center"});
      });
      actions.append(apply);node.append(actions);jobList.append(node);

    });
    applyVacancyCardPresentation();
    updateCounts(visible.length);
  }
  function applyVacancyCardPresentation(){
    // Apply contrast directly to rendered cards so global theme CSS cannot
    // turn headings dark on the dark vacancy-card background.
    Array.from(jobList.children).forEach(node=>{
      if(!node.classList.contains("card"))return;
      node.classList.add("career-vacancy-card");
      node.style.setProperty("color","#f4f6ff","important");
      node.style.setProperty("-webkit-text-fill-color","#f4f6ff","important");
      node.style.setProperty("opacity","1","important");
      node.style.setProperty("visibility","visible","important");
      node.querySelectorAll("*").forEach(el=>{
        let color="#f4f6ff";
        if(el.matches("a"))color="#8ee9dc";
        else if(el.classList.contains("career-salary"))color="#8cf1df";
        else if(el.classList.contains("career-chip"))color="#e0d9f5";
        else if(el.matches("p,small,li,.notice"))color="#d4d8e8";
        else if(el.matches("button"))color="#ffffff";
        el.style.setProperty("color",color,"important");
        el.style.setProperty("-webkit-text-fill-color",color,"important");
        el.style.setProperty("opacity","1","important");
        el.style.setProperty("visibility","visible","important");
      });
    });
  }
  function splitTags(value,max){
    return clean(value).split(",").map(x=>x.trim()).filter(Boolean).slice(0,max);
  }
  function getResumeProgressChecks(){
    const years=Number($("resumeYears")?.value);
    return [
      Boolean(clean($("resumeFullName")?.value)),
      Boolean(clean($("resumeCity")?.value)),
      splitTags($("resumeRoles")?.value||"",8).length>0,
      splitTags($("resumeSkills")?.value||"",30).length>0,
      Number.isInteger(years)&&years>=0&&years<=50,
      Boolean(clean($("resumeEducation")?.value)),
      Boolean($("resumeEmploymentTypes")?.querySelector('input[type="checkbox"]:checked'))
    ];
  }
  function updateSeekerCabinet(applicationCount,unreadCount){
    if(Number.isFinite(applicationCount))seekerApplicationCount=applicationCount;
    if(Number.isFinite(unreadCount))seekerUnreadCount=unreadCount;
    const guidance=[
      {id:"resumeFullName",title:"Ism-familiyangizni kiriting",description:"Ish beruvchi sizni rezyumeda tanishi uchun to‘liq ism-familiyangizni yozing."},
      {id:"resumeCity",title:"Hududingizni kiriting",description:"Qaysi shahar yoki hududda ishlashingiz mumkinligini ko‘rsating."},
      {id:"resumeRoles",title:"Qidirayotgan kasbingizni yozing",description:"Masalan: administrator, sotuvchi yoki yordamchi. Bir nechta kasbni vergul bilan ajrating."},
      {id:"resumeSkills",title:"Ko‘nikmalaringizni qo‘shing",description:"Excel, tillar, muloqot yoki kasbiy dasturlar kabi bilimingizni yozing."},
      {id:"resumeYears",title:"Tajriba yilingizni belgilang",description:"Tajribangiz bo‘lmasa, 0 ni qoldiring. Bu boshlang‘ich lavozimlarni topishga yordam beradi."},
      {id:"resumeEducation",title:"Ta’lim va kurslarni kiriting",description:"O‘qish joyingiz, yo‘nalishingiz yoki tugatgan kurslaringizni yozing."},
      {id:"resumeEmploymentTypes",title:"Sizga mos ish turini tanlang",description:"To‘liq ish kuni, yarim stavka, masofaviy ish yoki amaliyotni tanlang."}
    ];
    const checks=getResumeProgressChecks();
    const completed=checks.filter(Boolean).length,percent=Math.round(completed/checks.length*100);
    [["resumeProgressValue","resumeProgressBar","resumeProgressHint"],["ilSeekerResumePercent","ilSeekerResumeProgress","ilSeekerResumeHint"]].forEach(([valueId,barId,hintId])=>{
      const value=$(valueId),bar=$(barId),track=bar?.parentElement;
      if(value)value.textContent=percent+"%";
      if(bar)bar.style.width=percent+"%";
      if(track)track.setAttribute("aria-valuenow",String(percent));
      const hint=$(hintId);
      if(hint)hint.textContent=percent===100?"Barcha 7 ta asosiy bo‘lim to‘ldirilgan. Rezyumeni yangilab turishni unutmang.":completed+" / 7 ta asosiy bo‘lim to‘ldirilgan. Qolganini to‘ldiring.";
    });
    const nextIndex=checks.findIndex(done=>!done),next=guidance[nextIndex];
    const nextTitle=$("resumeNextTitle"),nextDescription=$("resumeNextDescription"),nextButton=$("resumeNextButton");
    if(nextTitle)nextTitle.textContent=next?"Keyingi qadam: "+next.title:"Ajoyib! Rezyumening 7 ta asosiy bo‘limi to‘liq.";
    if(nextDescription)nextDescription.textContent=next?next.description:"Endi mos vakansiyalarni ko‘rib chiqing va rezyumeni kerak bo‘lsa yangilab boring.";
    if(nextButton){nextButton.disabled=!next;nextButton.textContent=next?"To‘ldirishga o‘tish":"Rezyume tayyor";}
    if(nextButton&&!nextButton.dataset.bound){
      nextButton.dataset.bound="true";
      nextButton.addEventListener("click",()=>{
        const index=getResumeProgressChecks().findIndex(done=>!done),target=guidance[index]?.id;
        const field=target==="resumeEmploymentTypes"?$("resumeEmploymentTypes"):$(target);
        if(!field)return;
        field.scrollIntoView({behavior:"smooth",block:"center"});
        const focusTarget=target==="resumeEmploymentTypes"?field.querySelector('input[type="checkbox"]'):field;
        focusTarget?.focus({preventScroll:true});
      });
    }
    if($("ilSeekerApplicationCount"))$("ilSeekerApplicationCount").textContent=String(seekerApplicationCount);
    if($("ilSeekerUnreadCount"))$("ilSeekerUnreadCount").textContent=String(seekerUnreadCount);
  }
  let seekerApplicationCount=0,seekerUnreadCount=0,resumeSavedSnapshot=null;
  function resumeSnapshot(){
    if(!resumeForm)return "";
    const values=["resumeFullName","resumeCity","resumeRoles","resumeSkills","resumeYears","resumeAvailability","resumeExperience","resumeEducation","resumeMinSalary","resumeMaxSalary"].map(id=>$(id)?.value??"");
    values.push(Array.from($("resumeEmploymentTypes")?.querySelectorAll('input[type="checkbox"]')||[]).filter(option=>option.checked).map(option=>option.value).sort().join(","));
    return JSON.stringify(values);
  }
  function updateResumeDirtyStatus(){
    if(resumeSavedSnapshot===null)return;
    const status=$("resumeSaveStatus");
    if(!status)return;
    status.textContent=resumeSnapshot()===resumeSavedSnapshot
      ?"Barcha o‘zgarishlar saqlangan."
      :"Saqlanmagan o‘zgarishlar bor. Rezyumeni saqlashni unutmang.";
  }
  resumeForm?.addEventListener("input",()=>{updateSeekerCabinet();updateResumeDirtyStatus();});
  resumeForm?.addEventListener("change",()=>{updateSeekerCabinet();updateResumeDirtyStatus();});
  function fillResume(profile){
    if(!resumeForm||!profile)return;
    $("resumeFullName").value=profile.full_name||"";
    $("resumeCity").value=profile.city||"";
    $("resumeRoles").value=(profile.desired_roles||[]).join(", ");
    $("resumeSkills").value=(profile.skill_tags||[]).join(", ");
    $("resumeYears").value=String(profile.experience_years??0);
    $("resumeExperience").value=profile.experience_summary||"";
    $("resumeEducation").value=profile.education_summary||"";
    $("resumeMinSalary").value=profile.min_salary_uzs??"";
    $("resumeMaxSalary").value=profile.max_salary_uzs??"";
    $("resumeAvailability").value=profile.availability_status||"open";
    const selected=new Set(profile.employment_types||["full_time"]);
    Array.from($("resumeEmploymentTypes").querySelectorAll('input[type="checkbox"]')).forEach(option=>option.checked=selected.has(option.value));
    resumeSavedSnapshot=resumeSnapshot();
  }
  async function callCareerAI(payload){
    const client=auth.getClient?.();
    if(!client?.functions?.invoke)throw new Error("Supabase sessiyasi topilmadi. Qayta kiring.");
    const response=await client.functions.invoke("idea-career-ai",{body:payload});
    if(response.error||!response.data?.result)throw new Error(response.data?.error||response.error?.message||"AI xizmati javob bermadi.");
    return String(response.data.result);
  }
  // Resume AI review panel removed to keep the resume workspace compact.
  async function loadResume(){
    if(!resumeForm)return;
    if(!userId){resumeForm.querySelectorAll("input,textarea,select,button").forEach(x=>x.disabled=true);$("resumeSaveStatus").textContent="Rezyumeni yaratish uchun avval IDEA LAB akkauntiga kiring.";return;}
    const r=await data.getMyJobSeekerProfile();
    if(!r.ok){$("resumeSaveStatus").textContent=errorText(r);return;}
    const profile=Array.isArray(r.data)?r.data[0]:r.data;
    if(profile){fillResume(profile);$("resumeSaveStatus").textContent="Saqlangan rezyume yuklandi.";}
    else{$("resumeSaveStatus").textContent="Rezyumeni to‘ldirib saqlang — mos vakansiyalar shundan keyin ko‘rinadi.";resumeSavedSnapshot=resumeSnapshot();}
    updateSeekerCabinet();
  }
  async function saveResume(event){
    event.preventDefault();
    if(!userId){location.href="auth.html?next=career.html";return;}
    const types=Array.from($("resumeEmploymentTypes").querySelectorAll('input[type="checkbox"]:checked')).map(x=>x.value);
    const input={
      fullName:clean($("resumeFullName").value),
      city:clean($("resumeCity").value),
      desiredRoles:splitTags($("resumeRoles").value,8),
      skills:splitTags($("resumeSkills").value,30),
      experienceYears:Number($("resumeYears").value||0),
      experienceSummary:clean($("resumeExperience").value),
      educationSummary:clean($("resumeEducation").value),
      minSalary:$("resumeMinSalary").value,
      maxSalary:$("resumeMaxSalary").value,
      employmentTypes:types.length?types:["full_time"],
      availabilityStatus:$("resumeAvailability").value
    };
    if(!input.desiredRoles.length){$("resumeSaveStatus").textContent="Kamida bitta kasb yoki lavozimni kiriting.";return;}
    const min=Number(input.minSalary||0),max=Number(input.maxSalary||0);
    if(input.minSalary!==""&&input.maxSalary!==""&&min>max){$("resumeSaveStatus").textContent="Maosh oralig‘ida eng kam qiymat yuqori qiymatdan oshmasligi kerak.";return;}
    const button=resumeForm.querySelector('[type="submit"]');button.disabled=true;
    $("resumeSaveStatus").textContent="Rezyume xavfsiz tarzda akkauntingizga saqlanmoqda…";
    try{
      const r=await data.upsertJobSeekerProfile(input);
      if(!r?.ok){
        $("resumeSaveStatus").textContent="Saqlanmadi: "+errorText(r)+" Kiritgan ma’lumotlaringiz formadagi maydonlarda saqlanib turibdi — qayta urinib ko‘ring.";
        return;
      }
      // Read-after-write verification: do not report success until the server returns the saved profile.
      const check=await data.getMyJobSeekerProfile();
      if(!check?.ok){
        $("resumeSaveStatus").textContent="Serverga yuborildi, lekin saqlangan rezyumeni qayta tekshirib bo‘lmadi: "+errorText(check);
        return;
      }
      const saved=Array.isArray(check.data)?check.data[0]:check.data;
      if(!saved || saved.full_name!==input.fullName || !(saved.desired_roles||[]).length){
        $("resumeSaveStatus").textContent="Saqlash tasdig‘i olinmadi. Ma’lumotlar serverdan qayta o‘qilmadi — qayta urinib ko‘ring.";
        return;
      }
      fillResume(saved);
      $("resumeSaveStatus").textContent="Rezyume server akkauntingizda saqlandi va tekshirildi. Mos vakansiyalar yangilanmoqda…";
      updateSeekerCabinet();
      await loadMatches();
      $("resumeSaveStatus").textContent="Rezyume saqlandi va tekshirildi. Mos vakansiyalar qayta hisoblandi.";
    }catch(error){
      $("resumeSaveStatus").textContent="Saqlashda texnik xatolik: "+(error?.message||"noma’lum xatolik")+". Qayta urinib ko‘ring.";
    }finally{
      button.disabled=false;
    }
  }
  resumeForm?.addEventListener("submit",saveResume);
  function normalizeMatchText(value){
    return String(value||"").toLocaleLowerCase("uz-UZ")
      .replace(/[ʻ’‘`]/g,"'")
      .replace(/[^a-z0-9а-яёғқҳўү\s]/gi," ")
      .replace(/\s+/g," ").trim();
  }
  function scorePlatformVacancy(job,profile){
    const roles=(profile.desired_roles||[]).map(normalizeMatchText).filter(Boolean);
    const skills=(profile.skill_tags||[]).map(normalizeMatchText).filter(Boolean);
    const title=normalizeMatchText(job.title);
    const description=normalizeMatchText(job.description);
    const required=(Array.isArray(job.required_skills)?job.required_skills:[]).map(normalizeMatchText).filter(Boolean);
    const whole=(haystack,needle)=>!!needle&&(" "+haystack+" ").includes(" "+needle+" ");
    const roleHit=roles.some(role=>whole(title,role));
    const matchedSkills=skills.filter(skill=>skill.length>1&&(required.length
      ?required.some(item=>item===skill||whole(item,skill)||whole(skill,item))
      :whole(title+" "+description,skill)));
    let score=roleHit?35:0;
    const skillTotal=required.length||Math.min(skills.length,5);
    if(matchedSkills.length&&skillTotal)score+=Math.min(35,Math.round(35*matchedSkills.length/Math.max(1,Math.min(skillTotal,5))));
    const years=Math.max(0,Number(profile.experience_years)||0);
    const requiredYears=Math.max(0,Number(job.experience_years_min)||0);
    if(years>=requiredYears){score+=15;if(requiredYears>0){}}
    const city=normalizeMatchText(profile.city||"");
    const place=normalizeMatchText([job.region_label,job.district_label,job.location_label].filter(Boolean).join(" "));
    const cityHit=!!city&&whole(place,city);
    if(cityHit)score+=10;
    const typeHit=(profile.employment_types||[]).includes(job.employment_type);
    if(typeHit)score+=5;
    const reasons=[];
    if(roleHit)reasons.push("Kasbiy yo‘nalishingiz lavozim nomiga mos");
    if(matchedSkills.length)reasons.push("Mos ko‘nikmalar: "+matchedSkills.slice(0,5).join(", "));
    if(requiredYears>0&&years>=requiredYears)reasons.push("Tajriba talabi mos");
    else if(requiredYears>years)reasons.push("Tajriba talabini ish beruvchi bilan aniqlashtiring");
    if(cityHit)reasons.push("Hudud mos");
    if(typeHit)reasons.push("Bandlik turi mos");
    return {score:Math.min(100,score),reasons};
  }
  function scoreExternalVacancy(job,profile){
    const roles=(profile.desired_roles||[]).map(normalizeMatchText).filter(Boolean);
    const skills=(profile.skill_tags||[]).map(normalizeMatchText).filter(Boolean);
    const title=normalizeMatchText(job.title);
    const details=normalizeMatchText(job.details);
    const all=" "+title+" "+details+" ";
    const titleWords=new Set(title.split(" ").filter(Boolean));
    const hasWholePhrase=(haystack,needle)=>!!needle&&(" "+haystack+" ").includes(" "+needle+" ");
    const reasons=[];let score=0;
    // A role must match the title as a complete phrase or complete word.
    // A shared generic word buried in a longer role must not create a false match.
    const roleHit=roles.some(role=>hasWholePhrase(title,role)||(role.split(" ").length===1&&titleWords.has(role)));
    if(roleHit){score+=35;reasons.push("Kasbiy yo‘nalishingiz vakansiya lavozimiga mos");}
    const matchedSkills=skills.filter(skill=>skill.length>1&&hasWholePhrase(all.trim(),skill));
    if(matchedSkills.length){score+=Math.min(35,Math.round(35*matchedSkills.length/Math.max(1,Math.min(skills.length,4))));reasons.push("Mos ko‘nikmalar: "+matchedSkills.slice(0,5).join(", "));}
    const years=Math.max(0,Number(profile.experience_years)||0);
    const experience=clean(job.experience||job.details||"").toLocaleLowerCase("uz-UZ");
    const minExperience=experience.match(/(?:kamida|min(?:imum)?|ot)\s*(\d+)\s*yil|(\d+)\s*[-–]\s*\d+\s*yil|(\d+)\s*\+\s*yil/);
    const requiredYears=minExperience?Number(minExperience[1]||minExperience[2]||minExperience[3]||0):0;
    if(requiredYears>0&&years>=requiredYears){score+=10;reasons.push("Tajriba talabi rezyumeingizga mos");}
    else if(requiredYears>0&&years<requiredYears){reasons.push("Vakansiyada "+requiredYears+" yil tajriba talabi bor — ish beruvchi bilan aniqlashtiring");}
    else if(/tajriba talab qilinmaydi|tajribasiz|без опыта/.test(experience)){score+=10;reasons.push("Tajriba talab qilinmaydi");}
    const city=normalizeMatchText(profile.city||"");
    const place=normalizeMatchText(job.place||"");
    if(city&&(/samarqand|samarkand/.test(city))&&/samarqand|samarkand/.test(place)){score+=10;reasons.push("Hudud mos: Samarqand");}
    else if(city&&hasWholePhrase(place,city)){score+=10;reasons.push("Hudud mos");}
    const salaryLabel=String(job.pay||"").toLocaleLowerCase("uz-UZ");
    const salaryAmounts=Array.from(salaryLabel.matchAll(/(\d{1,3}(?:[\s\u00a0]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)\s*(mln|million|млн|ming|тыс)?/gi))
      .map(match=>{
        const amount=Number(match[1].replace(/[\s\u00a0]/g,"").replace(",","."));
        if(!Number.isFinite(amount))return 0;
        return /mln|million|млн/i.test(match[2]||"")?amount*1000000:/ming|тыс/i.test(match[2]||"")?amount*1000:amount;
      }).filter(amount=>amount>0);
    const vacancySalaryMin=salaryAmounts[0]||0;
    const vacancySalaryMax=salaryAmounts[1]||vacancySalaryMin;
    const expectedMin=Math.max(0,Number(profile.min_salary_uzs)||0);
    if(expectedMin>0&&vacancySalaryMax>0){
      if(vacancySalaryMax>=expectedMin){score+=5;reasons.push("Maosh kutilmangizga mos yoki undan yuqori");}
      else{score-=8;reasons.push("Ko‘rsatilgan maosh kutilmangizdan past bo‘lishi mumkin");}
    }
    const preferredTypes=Array.isArray(profile.employment_types)?profile.employment_types:[];
    const schedule=normalizeMatchText(job.schedule||"");
    const typeSignals={
      part_time:/yarim stavka|qisman band|part time|part-time|soatbay/,
      remote:/masofaviy|remote|uydan ishlash/,
      internship:/amaliyot|stajirovka|internship/,
      freelance:/frilans|freelance|loyiha asosida/,
      full_time:/to'liq ish kuni|to'liq bandlik|full time|full-time/
    };
    const matchedType=preferredTypes.find(type=>typeSignals[type]?.test(schedule));
    if(matchedType){score+=10;reasons.push("Bandlik turi mos: "+({part_time:"yarim stavka",remote:"masofaviy",internship:"amaliyot",freelance:"frilans",full_time:"to‘liq ish kuni"}[matchedType]));}
    return {score:Math.min(95,score),reasons};
  }
  function renderExternalMatches(profile){
    const external=Array.isArray(window.IDEALAB_EXTERNAL_VACANCIES)?window.IDEALAB_EXTERNAL_VACANCIES:[];
    if(!external.length)return;
    // Resume data has no age/student eligibility field. Keep listings with
    // explicit age or student exclusions out of automatic recommendations.
    // They remain visible in the full vacancy catalogue with their source details.
    const eligibilityLimited=external.filter(job=>/(?:\b\d{1,2}\s*(?:[-–]\s*\d{1,2}|\+)?\s*yosh|yosh talabi|talabalar?[^.]{0,50}(?:qabul qilinmaydi|murojaat qilmasin|qabul qilinmasligi))/i.test(String(job.details||"")));
    const eligible=external.filter(job=>!eligibilityLimited.includes(job));
    const matches=eligible.map(job=>({job,...scoreExternalVacancy(job,profile)}))
      .filter(item=>item.score>=25)
      .sort((a,b)=>b.score-a.score);
    if(eligibilityLimited.length){
      const note=document.createElement("p");note.className="notice";
      note.textContent=eligibilityLimited.length+" ta tashqi e’lon yosh yoki talabalik bo‘yicha alohida talab qo‘ygani uchun avtomatik moslikka kiritilmadi. Barcha vakansiyalar bo‘limida e’lon shartlarini ko‘rishingiz mumkin.";
      matchBox.append(note);
    }
    if(!matches.length)return;
    const heading=document.createElement("h3");heading.className="career-match-source-heading";
    heading.textContent="Qo‘shimcha mos vakansiyalar — tashqi e’lonlar ("+matches.length+")";
    matchBox.append(heading);
    matches.forEach(({job,score,reasons})=>{
      const node=card(job.title,[job.place,"Joylangan: "+job.date,job.pay,job.schedule,job.details]);
      node.classList.add("career-match-card","career-external-match-card");
      const panel=document.createElement("section");panel.className="career-match-panel";
      const top=document.createElement("div");top.className="career-match-top";
      const label=document.createElement("strong");label.textContent="Rezyumega taxminiy mosligi";
      const value=document.createElement("span");value.className="career-match-score";value.textContent=score+"%";
      top.append(label,value);panel.append(top);
      const track=document.createElement("div");track.className="career-match-track";track.setAttribute("role","meter");track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(score));
      const fill=document.createElement("span");fill.className="career-match-fill";fill.style.width=score+"%";track.append(fill);panel.append(track);
      if(reasons.length){const list=document.createElement("ul");reasons.forEach(reason=>{const li=document.createElement("li");li.textContent=reason;list.append(li);});panel.append(list);}
      const note=document.createElement("p");note.className="career-match-disclaimer";note.textContent="Tashqi e’lon. Moslik matndagi ma’lumotlar asosida taxmin qilindi; ish beruvchi bilan talablarni tasdiqlang.";panel.append(note);
      node.append(panel);
      const contact=document.createElement("p");contact.className="notice";
      if(job.contacts?.length){contact.append(document.createTextNode("Aloqa: "));job.contacts.forEach((phone,index)=>{if(index)contact.append(document.createTextNode(" · "));const a=document.createElement("a");a.href="tel:"+phone.replace(/[^0-9+]/g,"");a.textContent=phone;contact.append(a);});}
      else if(job.telegram){const a=document.createElement("a");a.href="https://t.me/"+job.telegram;a.target="_blank";a.rel="noopener noreferrer";a.textContent="@"+job.telegram;contact.append(document.createTextNode("Telegram: "),a);}
      else contact.textContent="Ochiq aloqa ma’lumoti berilmagan.";
      node.append(contact);
      const source=document.createElement("a");source.href=job.source;source.target="_blank";source.rel="noopener noreferrer";source.textContent="Asl e’lonni ko‘rish";node.append(source);
      matchBox.append(node);
    });
  }
  function currentResumeMatchProfile(){
    return {
      desired_roles:splitTags($("resumeRoles")?.value||"",8),
      skill_tags:splitTags($("resumeSkills")?.value||"",30),
      experience_years:Number($("resumeYears")?.value||0),
      city:$("resumeCity")?.value||"",
      min_salary_uzs:Number($("resumeMinSalary")?.value||0),
      max_salary_uzs:Number($("resumeMaxSalary")?.value||0),
      employment_types:Array.from($("resumeEmploymentTypes")?.querySelectorAll('input[type="checkbox"]:checked')||[]).map(option=>option.value),
      availability_status:$("resumeAvailability")?.value||"open"
    };
  }
  async function loadMatches(){
    if(!matchBox)return;
    matchBox.replaceChildren();
    if(!userId){empty(matchBox,"Mos vakansiyalarni ko‘rish uchun tizimga kiring va rezyume yarating.");return;}

    const profile=currentResumeMatchProfile();
    if(profile.availability_status==="unavailable"){
      const message=document.createElement("p");message.className="notice";
      message.textContent="Rezyumeda hozircha ish qidirmasligingiz belgilangan. Ish qidirishni boshlaganingizda holatni “Ish qidiryapman” yoki “Cheklangan vaqtim bor” qilib o‘zgartiring va qayta moslashtiring.";
      matchBox.append(message);
      return;
    }
    if(!profile.desired_roles.length){
      empty(matchBox,"Mos vakansiyalarni topish uchun rezyumeda kamida bitta kasb yoki lavozimni kiriting.");
      return;
    }
    let serverMatches=[];
    try{
      const result=await data.listMatchingJobs();
      if(result?.ok&&Array.isArray(result.data))serverMatches=result.data;
      else{
        const message=document.createElement("p");message.className="notice";
        message.textContent="Server moslik xizmati vaqtincha javob bermadi. Ochiq vakansiyalar rezyumeingiz bilan shu sahifada qayta solishtirilmoqda.";
        matchBox.append(message);
      }
    }catch(error){
      const message=document.createElement("p");message.className="notice";
      message.textContent="Server moslik xizmati vaqtincha ishlamayapti. Ochiq vakansiyalar rezyumeingiz bilan shu sahifada qayta solishtirilmoqda.";
      matchBox.append(message);
    }

    // Always compare the complete public catalogue as a second matching path.
    // This prevents a narrow/empty RPC result from hiding otherwise suitable jobs.
    const matchedById=new Map();
    serverMatches.forEach(job=>{
      const id=job.id||job.job_post_id;
      if(!id)return;
      matchedById.set(id,{
        job,
        score:Math.max(0,Math.min(100,Number(job.match_score)||0)),
        reasons:Array.isArray(job.match_reasons)?job.match_reasons.filter(Boolean):[]
      });
    });
    (Array.isArray(jobs)?jobs:[]).forEach(job=>{
      if(isTestVacancy(job))return;
      const match=scorePlatformVacancy(job,profile);
      if(match.score<25)return;
      const id=job.id||job.job_post_id;
      if(!id)return;
      const existing=matchedById.get(id);
      if(!existing||match.score>existing.score)matchedById.set(id,{job,score:match.score,reasons:match.reasons});
    });
    const platformMatches=Array.from(matchedById.values())
      .sort((a,b)=>b.score-a.score||Date.parse(b.job.published_at||b.job.created_at||0)-Date.parse(a.job.published_at||a.job.created_at||0))
      .slice(0,100);
    platformMatches.forEach(({job,score:scoreValue,reasons})=>{
      const node=card(job.title,[job.company_name,locationLabel(job),employmentType(job.employment_type),job.schedule_label||"",job.experience_years_min>0?"Eng kam tajriba: "+job.experience_years_min+" yil":"Tajriba shart emas",job.required_skills?.length?"Kerakli ko‘nikmalar: "+job.required_skills.join(", "):"",job.salary_label||"Maosh: kelishiladi"]);
      node.classList.add("career-match-card");
      const panel=document.createElement("section");panel.className="career-match-panel";panel.setAttribute("aria-label","Vakansiya mosligi");
      const top=document.createElement("div");top.className="career-match-top";
      const label=document.createElement("strong");label.textContent="Rezyumega mosligi";
      const score=document.createElement("span");score.className="career-match-score";score.textContent=scoreValue+"%";
      top.append(label,score);panel.append(top);
      const track=document.createElement("div");track.className="career-match-track";track.setAttribute("role","meter");track.setAttribute("aria-label","Moslik foizi");track.setAttribute("aria-valuemin","0");track.setAttribute("aria-valuemax","100");track.setAttribute("aria-valuenow",String(scoreValue));
      const fill=document.createElement("span");fill.className="career-match-fill";fill.style.width=scoreValue+"%";track.append(fill);panel.append(track);
      if(reasons.length){
        const why=document.createElement("div");why.className="career-match-reasons";
        const whyTitle=document.createElement("span");whyTitle.className="career-match-caption";whyTitle.textContent="Nega tavsiya qilindi?";
        const list=document.createElement("ul");reasons.forEach(reason=>{const li=document.createElement("li");li.textContent=reason;list.append(li);});
        why.append(whyTitle,list);panel.append(why);
      }
      const requiredSkills=(Array.isArray(job.required_skills)?job.required_skills:[]).map(value=>String(value||"").trim()).filter(Boolean);
      if(requiredSkills.length){
        const candidateSkills=new Set((profile.skill_tags||[]).map(normalizeMatchText).filter(Boolean));
        const listedSkills=requiredSkills.filter(skill=>candidateSkills.has(normalizeMatchText(skill)));
        const unlistedSkills=requiredSkills.filter(skill=>!candidateSkills.has(normalizeMatchText(skill)));
        const skillPanel=document.createElement("div");skillPanel.className="career-match-skill-check";
        const skillHeading=document.createElement("strong");skillHeading.textContent="Ko‘nikmalar bo‘yicha tekshiruv";
        const skillHelp=document.createElement("p");skillHelp.textContent="Vakansiya talablari rezyumengizda yozilgan ko‘nikmalar bilan solishtirildi.";
        skillPanel.append(skillHeading,skillHelp);
        const skillGroups=document.createElement("div");skillGroups.className="career-match-skill-groups";
        const addSkillGroup=(label,items,kind,emptyText)=>{
          const group=document.createElement("div");group.className="career-match-skill-group "+kind;
          const title=document.createElement("span");title.className="career-match-caption";title.textContent=label;
          const list=document.createElement("ul");
          if(items.length){items.forEach(skill=>{const item=document.createElement("li");item.textContent=skill;list.append(item);});}
          else{const item=document.createElement("li");item.textContent=emptyText;item.className="is-empty";list.append(item);}
          group.append(title,list);skillGroups.append(group);
        };
        addSkillGroup("Rezyumeda ko‘rsatilgan",listedSkills,"is-matched","Hozircha aniq mos ko‘nikma topilmadi.");
        addSkillGroup("Rezyumeda ko‘rsatilmagan",unlistedSkills,"is-unlisted","Barcha ko‘nikmalar rezyumeda ko‘rsatilgan.");
        skillPanel.append(skillGroups);
        panel.append(skillPanel);
      }
      const disclaimer=document.createElement("p");disclaimer.className="career-match-disclaimer";disclaimer.textContent="Moslik foizi yo‘naltiruvchi baho, ishga qabul qilish kafolati emas.";panel.append(disclaimer);
      node.append(panel);
      const contact=contactBlock(job);if(contact)node.append(contact);
      const actions=document.createElement("div");actions.className="card-actions";
      const apply=document.createElement("button");apply.className="btn green career-apply-action";apply.type="button";
      const alreadyApplied=appliedJobIds.has(job.id);apply.textContent=alreadyApplied?"Ariza yuborilgan":"Ariza yuborish";apply.disabled=alreadyApplied;apply.hidden=false;
      apply.addEventListener("click",()=>{
        if(!userId){location.href="auth.html?next=career.html";return;}
        selectedJob=job;$("ilApplyTitle").textContent=job.title+" — ariza";$("ilApplyMessage").value="";
        applicationPanel.hidden=false;applicationPanel.scrollIntoView({behavior:"smooth",block:"center"});
      });
      actions.append(apply);node.append(actions);matchBox.append(node);
    });
    if(!platformMatches.length){
      const message=document.createElement("p");message.className="notice";
      message.textContent="Hozircha rezyumengizga yetarlicha mos faol vakansiya topilmadi. Barcha e’lonlarni pastdagi katalogdan ko‘rishingiz mumkin.";
      matchBox.append(message);
    }
    renderExternalMatches(profile);
    if(!matchBox.querySelector(".career-match-card")){
      const message=document.createElement("p");message.className="notice";
      message.textContent="Rezyume ma’lumotlarini to‘ldiring yoki kasb va ko‘nikmalarni aniqlashtiring — moslikni qayta hisoblash mumkin.";
      matchBox.append(message);
    }
  }
  async function loadModeration(){
    const panel=$("moderationPanel"),orgBox=$("moderationOrganizations"),jobBox=$("moderationJobs");
    if(!panel||!orgBox||!jobBox||!userId)return;
    const access=await data.isJobModerator();
    if(!access.ok||access.data!==true){panel.hidden=true;return;}
    panel.hidden=false;
    const orgResult=await data.listPendingOrganizations();
    orgBox.replaceChildren();
    if(!orgResult.ok)empty(orgBox,errorText(orgResult));
    else if(!orgResult.data?.length)empty(orgBox,"Tekshiruv navbatida tashkilot yo‘q.");
    else orgResult.data.forEach(org=>{
      const node=card(org.name,[org.organization_type,org.location_label||"Hudud ko‘rsatilmagan",org.description,org.website_url||"", "Yuborilgan: "+new Date(org.created_at).toLocaleString("uz-UZ")]);
      const actions=document.createElement("div");actions.className="card-actions";
      const approveButton=document.createElement("button");approveButton.className="btn";approveButton.type="button";approveButton.textContent="Tasdiqlash";
      approveButton.addEventListener("click",async()=>{approveButton.disabled=true;const reviewed=await data.reviewOrganization(org.organization_id,true);if(!reviewed.ok||reviewed.data!==true){alert(errorText(reviewed));approveButton.disabled=false;return;}await loadModeration();await loadOrganizations();});
      actions.append(approveButton);
      node.append(actions);orgBox.append(node);
    });
    const jobResult=await data.listPendingJobPosts();
    jobBox.replaceChildren();
    if(!jobResult.ok)empty(jobBox,errorText(jobResult));
    else if(!jobResult.data?.length)empty(jobBox,"Tekshiruv navbatida vakansiya yo‘q.");
    else jobResult.data.forEach(job=>{
      const node=card(job.title,[job.company_name,job.location_label,employmentType(job.employment_type),job.schedule_label||"",job.experience_years_min>0?"Eng kam tajriba: "+job.experience_years_min+" yil":"Tajriba shart emas",job.required_skills?.length?"Ko‘nikmalar: "+job.required_skills.join(", "):"",job.salary_label||"Maosh: kelishiladi",job.description,"Yuborilgan: "+new Date(job.created_at).toLocaleString("uz-UZ")]);
      const actions=document.createElement("div");actions.className="card-actions";
      const employerConfirm=document.createElement("button");
      employerConfirm.className="btn secondary";
      employerConfirm.type="button";
      employerConfirm.textContent=job.employer_confirmed_at?"Ish beruvchi tasdig‘i qayd etilgan":"Ish beruvchi tasdig‘ini qayd etish";
      employerConfirm.disabled=Boolean(job.employer_confirmed_at);
      employerConfirm.addEventListener("click",async()=>{
        if(!window.confirm("Ish beruvchi yoki uning vakili bilan bevosita bog‘lanib, aynan shu vakansiya hali faol ekanini va shartlarini tekshirdingizmi?"))return;
        const note=window.prompt("Ichki tekshiruv qaydi (kamida 5 belgi):","Ish beruvchi vakili bilan bevosita bog‘lanib tasdiqlandi");
        if(note===null)return;
        if(note.trim().length<5){alert("Tekshiruv qaydi kamida 5 belgidan iborat bo‘lishi kerak.");return;}
        employerConfirm.disabled=true;
        const result=await data.setJobEmployerConfirmation(job.job_post_id,true,note);
        if(!result.ok||result.data!==true){alert(errorText(result));employerConfirm.disabled=false;return;}
        await loadModeration();await loadJobs();
      });
      actions.append(employerConfirm);
      [["Vakansiyani tasdiqlash",true],["Rad etish",false]].forEach(([label,approve])=>{
        const button=document.createElement("button");button.className="btn";button.type="button";button.textContent=label;
        button.addEventListener("click",async()=>{button.disabled=true;const reviewed=await data.reviewJobPost(job.job_post_id,approve);if(!reviewed.ok||reviewed.data!==true){alert(errorText(reviewed));button.disabled=false;return;}await loadModeration();await loadJobs();await loadOwnedJobs();});
        actions.append(button);
      });
      node.append(actions);jobBox.append(node);
    });
  }
  async function loadJobs(){
    setStatus("Barcha faol vakansiyalar yuklanmoqda…");
    const pageSize=50;let offset=0,all=[];
    try{
      while(true){
        const r=await data.listPublicJobPosts({limit:pageSize,offset});
        if(!r?.ok){setStatus(errorText(r),true);jobs=[];renderJobs();return;}
        const page=Array.isArray(r.data)?r.data:[];
        all=all.concat(page);
        if(page.length<pageSize)break;
        offset+=pageSize;
      }
      jobs=all;
      setStatus("Barcha faol vakansiyalar katalogi yangilandi.");
      renderJobs();
    }catch(error){
      jobs=[];
      setStatus(error?.message||"Vakansiyalarni serverdan yuklab bo‘lmadi. Tashqi e’lonlar saqlanib qoladi.",true);
      renderJobs();
    }
  }
  async function loadOrganizations(){
    const select=$("jobOrganization");if(!select)return;
    select.replaceChildren(new Option("Tashkilotni tanlang",""));
    const statusBox=$("employerOrgStatus");if(statusBox)statusBox.replaceChildren();
    const orgHelp=$("jobOrganizationHelp");if(orgHelp){orgHelp.hidden=false;orgHelp.textContent="Vakansiya joylash uchun faol tashkilot kerak. Tashkilot profili avtomatik faollashadi; vakansiya alohida tekshiriladi."; }
    if(!userId){select.disabled=true;if(statusBox)empty(statusBox,"Tashkilot holatini ko‘rish uchun akkauntga kiring.");if(orgHelp)orgHelp.textContent="Avval akkauntga kiring, keyin tashkilot profilini yarating.";return;}
    const r=await data.listMyOrganizations();
    if(!r.ok){select.disabled=true;setStatus(errorText(r),true);if(statusBox)empty(statusBox,errorText(r));return;}
    const all=Array.isArray(r.data)?r.data:[];
    const organizations=all.filter(x=>x.organization_type!=="team"&&x.visibility==="public"&&x.status==="active");
    organizations.forEach(org=>select.add(new Option(org.name,org.id)));
    restoreJobOrganizationDraft();
    select.disabled=false;
    if(statusBox){
      if(!all.length)empty(statusBox,"Hali ish beruvchi tashkilot profilingiz yo‘q.");
      all.forEach(org=>{
        const labels={draft:"Qoralama",pending_review:"Tekshiruvda",active:"Faol — avtomatik",rejected:"Rad etilgan",archived:"Arxivlangan"};
        const details=["Holat: "+(labels[org.status]||org.status),org.location_label||"Hudud ko‘rsatilmagan"];
        if(org.status==="active")details.push("Avtomatik faollashtirilgan; bu yuridik tekshiruvdan o‘tganini anglatmaydi.");
        statusBox.append(card(org.name,details));
      });
    }
    if(!organizations.length){
      select.add(new Option("Faol tashkilot yo‘q",""));
      select.disabled=true;
      const message=all.some(x=>x.status==="pending_review")
        ?"Tashkilot profilingiz tekshiruvda. Tashkilot faollashgach vakansiya joylashtirish ochiladi."
         :"Avval tashkilot profilini yarating. U avtomatik faollashadi; faol tashkilotdan joylangan vakansiya darhol e’lon qilinadi.";
      formHint.textContent=message;
      if(orgHelp)orgHelp.textContent=message+" Quyidagi “Tashkilot yaratish” tugmasi orqali davom eting.";
    }else{select.disabled=false;if(orgHelp)orgHelp.textContent="Tashkilotni tanlang, keyin vakansiya ma’lumotlarini to‘ldiring.";}
  }
  async function createEmployerOrganization(event){
    event.preventDefault();
    if(!userId){location.href="auth.html?next=career.html";return;}
    const input={
      name:clean($("employerOrgName").value),
      location:clean($("employerOrgLocation").value),
      description:clean($("employerOrgDescription").value),
      websiteUrl:clean($("employerOrgWebsite").value),
      type:"company",visibility:"public"
    };
    const button=employerOrgForm.querySelector('[type="submit"]');button.disabled=true;
    setStatus("Tashkilot ma’lumotlari saqlanmoqda…");
    const submitted=await data.createActiveOrganization(input);
    button.disabled=false;
    if(!submitted.ok){
      setStatus(errorText(submitted),true);
      await loadOrganizations();return;
    }
    const organizationId=typeof submitted.data==="string"?submitted.data:submitted.data?.id;
    if(!organizationId){
      setStatus("Tashkilot yuborildi, lekin ID qaytmadi. Kabinetdan holatini tekshiring.",true);
      await loadOrganizations();return;
    }
    employerOrgForm.reset();
    setStatus("Tashkilot avtomatik faollashtirildi. Bu yuridik tekshiruvdan o‘tganini anglatmaydi; vakansiyalar alohida tekshiruvdan o‘tadi.");
    await loadOrganizations();
  }
  async function loadMyApplications(){
    const box=$("ilMyJobApplications");box.replaceChildren();
    if(!userId){seekerApplicationCount=0;updateSeekerCabinet();if($("jobApplicationCount"))$("jobApplicationCount").textContent="0";empty(box,"Arizalaringizni ko‘rish uchun akkauntga kiring.");return;}
    const r=await data.listMyJobApplications();
    if(!r.ok){seekerApplicationCount=0;updateSeekerCabinet();if($("jobApplicationCount"))$("jobApplicationCount").textContent="0";empty(box,errorText(r));return;}
    const applications=Array.isArray(r.data)?r.data:[];
    appliedJobIds=new Set((Array.isArray(r.data)?r.data:[]).map(item=>item.job_post_id).filter(Boolean));
    renderJobs();
    seekerApplicationCount=applications.length;
    updateSeekerCabinet();
    if($("jobApplicationCount"))$("jobApplicationCount").textContent=String(seekerApplicationCount);
    if(!applications.length){empty(box,"Hozircha ish vakansiyalariga ariza yubormagansiz.");return;}
    const counts={all:applications.length,submitted:0,interview:0,accepted:0,declined:0,withdrawn:0};
    applications.forEach(item=>{if(counts[item.status]!=null)counts[item.status]++;});
    const toolbar=document.createElement("div");toolbar.className="il-app-quick-filters il-seeker-application-filters";toolbar.setAttribute("aria-label","Arizalarni holati bo‘yicha saralash");
    const cards=[];
    const resultCount=document.createElement("p");resultCount.className="il-app-results-head";resultCount.setAttribute("aria-live","polite");
    const applyStatusFilter=selected=>{
      cards.forEach(({node,item})=>{node.hidden=selected!=="all"&&item.status!==selected;});
      toolbar.querySelectorAll("button").forEach(button=>{const active=button.dataset.status===selected;button.classList.toggle("is-active",active);button.setAttribute("aria-pressed",active?"true":"false");});
      const visible=cards.filter(({node})=>!node.hidden).length;
      resultCount.textContent=visible+" ta ariza ko‘rsatilmoqda · jami "+applications.length+" ta";
    };
    [["Barchasi","all"],["Yangi","submitted"],["Suhbat","interview"],["Qabul","accepted"],["Rad","declined"],["Qaytarilgan","withdrawn"]].forEach(([label,status])=>{
      const button=document.createElement("button");button.type="button";button.className="il-app-filter-chip";button.dataset.status=status;button.textContent=label+" · "+(counts[status]||0);button.addEventListener("click",()=>applyStatusFilter(status));toolbar.append(button);
    });
    box.append(toolbar,resultCount);
    applications.forEach(item=>{
      const node=card(item.job_title,[item.company_name,"Holat: "+(statusLabels[item.status]||item.status),"Yuborilgan: "+new Date(item.submitted_at).toLocaleString("uz-UZ")]);
      node.dataset.applicationStatus=item.status||"unknown";
      if(item.status==="submitted"){
        const button=document.createElement("button");button.className="btn secondary";button.type="button";button.textContent="Arizani qaytarib olish";
        const confirmPanel=document.createElement("div");confirmPanel.className="il-withdraw-confirm";confirmPanel.hidden=true;
        const confirmText=document.createElement("p");confirmText.textContent="Arizani qaytarib olishni tasdiqlaysizmi? Bu amal ish beruvchiga yuborilgan arizangizni bekor qiladi.";
        const confirmActions=document.createElement("div");confirmActions.className="card-actions";
        const confirmButton=document.createElement("button");confirmButton.className="btn secondary";confirmButton.type="button";confirmButton.textContent="Ha, qaytarib olish";
        const cancelButton=document.createElement("button");cancelButton.className="btn green";cancelButton.type="button";cancelButton.textContent="Yo‘q, qoldirish";
        button.setAttribute("aria-expanded","false");
        button.addEventListener("click",()=>{confirmPanel.hidden=!confirmPanel.hidden;button.setAttribute("aria-expanded",confirmPanel.hidden?"false":"true");});
        cancelButton.addEventListener("click",()=>{confirmPanel.hidden=true;button.setAttribute("aria-expanded","false");button.focus();});
        confirmButton.addEventListener("click",async()=>{confirmButton.disabled=true;cancelButton.disabled=true;confirmButton.textContent="Qaytarilmoqda…";const x=await data.withdrawJobApplication(item.application_id);if(!x.ok||x.data!==true){alert(errorText(x));confirmButton.disabled=false;cancelButton.disabled=false;confirmButton.textContent="Ha, qaytarib olish";return;}await loadMyApplications();await loadMyActivity();});
        confirmActions.append(confirmButton,cancelButton);confirmPanel.append(confirmText,confirmActions);
        node.append(button,confirmPanel);
      }
      const historyButton=document.createElement("button");historyButton.className="btn secondary";historyButton.type="button";historyButton.textContent="Ariza tarixi";
      const historyPanel=document.createElement("div");historyPanel.className="form-panel";historyPanel.hidden=true;
      historyButton.addEventListener("click",async()=>{historyPanel.hidden=!historyPanel.hidden;if(historyPanel.hidden||historyPanel.dataset.loaded==="true")return;historyButton.disabled=true;const h=await data.listJobApplicationStatusHistory(item.application_id);historyButton.disabled=false;if(!h.ok){empty(historyPanel,errorText(h));return;}const entries=Array.isArray(h.data)?h.data:[];if(!entries.length){empty(historyPanel,"Ariza statusi bo‘yicha tarix hali mavjud emas.");historyPanel.dataset.loaded="true";return;}entries.forEach(entry=>historyPanel.append(card("Status o‘zgarishi",[entry.old_status?(statusLabels[entry.old_status]||entry.old_status):"Ariza yaratildi","Yangi: "+(statusLabels[entry.new_status]||entry.new_status),new Date(entry.changed_at).toLocaleString("uz-UZ")])));historyPanel.dataset.loaded="true";});
      node.append(historyButton,historyPanel);
      if(!["withdrawn","declined"].includes(item.status))attachJobChat(node,item.application_id);
      cards.push({node,item});box.append(node);
    });
    applyStatusFilter("all");
  }
  async function loadMyActivity(){
    const box=$("ilMyJobActivity");if(!box)return;
    box.replaceChildren();
    if(!userId){seekerUnreadCount=0;updateSeekerCabinet();empty(box,"Bildirishnomalarni ko‘rish uchun akkauntga kiring.");return;}
    const r=await data.listMyJobActivity();
    if(!r.ok){seekerUnreadCount=0;updateSeekerCabinet();empty(box,errorText(r));return;}
    seekerUnreadCount=(Array.isArray(r.data)?r.data:[]).filter(item=>!item.read_at).length;
    updateSeekerCabinet();
    if(!r.data?.length){empty(box,"Hozircha yangi bildirishnoma yo‘q.");return;}
    r.data.forEach(item=>{
      const labels={submitted:"Yangi ariza kelib tushdi",interview:"Suhbatga taklif qilindingiz",accepted:"Arizangiz qabul qilindi",declined:"Arizangiz rad etildi",withdrawn:"Ariza qaytarib olindi"};
      const node=card(item.job_title||"Ish arizasi",[item.company_name||"Ish beruvchi",labels[item.to_status]||"Ariza holati: "+item.to_status,new Date(item.created_at).toLocaleString("uz-UZ"),item.read_at?"O‘qilgan":"Yangi bildirishnoma"]);
      if(!item.read_at){
        const button=document.createElement("button");button.className="btn secondary";button.type="button";button.textContent="O‘qildi deb belgilash";
        button.addEventListener("click",async()=>{button.disabled=true;const x=await data.markJobActivityRead(item.activity_id);if(!x.ok){alert(errorText(x));button.disabled=false;return;}await loadMyActivity();});
        node.append(button);
      }
      box.append(node);
    });
  }
  let centralApplicationsCache=[];
  async function renderEmployerDailyDashboard(){
    const followBox=$("ilEmployerFollowups"),interviewBox=$("ilEmployerInterviewCandidates"),contactedBox=$("ilEmployerContactedCandidates");
    if(!followBox||!interviewBox||!contactedBox)return;
    followBox.replaceChildren();interviewBox.replaceChildren();contactedBox.replaceChildren();
    if(!userId){empty(followBox,"Kunlik nazorat uchun ish beruvchi akkauntiga kiring.");empty(interviewBox,"Suhbatdagi nomzodlar ko‘rinmaydi.");empty(contactedBox,"Bog‘lanilgan nomzodlar ko‘rinmaydi.");return;}
    const interviews=centralApplicationsCache.filter(item=>item.status==="interview");
    if(!interviews.length)empty(interviewBox,"Suhbat bosqichida nomzod yo‘q.");
    interviews.forEach(item=>interviewBox.append(card(item.candidate_name||"Nomzod",[item.job_title||"Vakansiya",item.company_name||"Ish beruvchi","Holat: Suhbatga taklif"])));
    const today=new Date();today.setHours(0,0,0,0);
    const followups=[],contacted=[];
    const activeApplications=centralApplicationsCache.filter(item=>["submitted","interview","accepted"].includes(item.status));
    const noteResults=await Promise.all(activeApplications.map(async item=>{
      try{return {item,result:await data.getEmployerApplicationNote(item.application_id)};}
      catch(error){return {item,result:{ok:false,error}};}
    }));
    let noteLoadErrors=0;
    noteResults.forEach(({item,result})=>{
      if(!result?.ok){noteLoadErrors++;return;}
      const note=Array.isArray(result.data)?result.data[0]:result.data;
      if(note?.contacted_at){contacted.push({item,note});return;}
      const date=note?.next_contact_date;
      if(!date)return;
      const dateKey=String(date).slice(0,10),dateValue=new Date(dateKey+"T00:00:00"),diff=Math.round((dateValue-today)/86400000);
      if(!Number.isNaN(dateValue.getTime()))followups.push({item,note,dateKey,diff});
    });
    if(noteLoadErrors){
      const warning=document.createElement("p");warning.className="notice";warning.textContent=noteLoadErrors+" ta nomzodning ichki qaydi yuklanmadi. Qayta yangilang.";
      followBox.append(warning);
    }
    followups.sort((a,b)=>a.diff-b.diff);
    const due=followups.filter(x=>x.diff<=0),upcoming=followups.filter(x=>x.diff>0);
    if(!due.length)empty(followBox,"Bugun yoki muddati o‘tgan qayta bog‘lanish vazifasi yo‘q.");
    due.forEach(({item,note,dateKey,diff})=>{
      const label=diff<0?"Muddati o‘tgan: "+Math.abs(diff)+" kun":"Bugun bog‘lanish";
      const node=card(item.candidate_name||"Nomzod",[item.job_title||"Vakansiya",item.company_name||"",label,"Sana: "+dateKey,note?.note||""]);
      const actions=document.createElement("div");actions.className="card-actions";
      const open=document.createElement("button");open.className="btn secondary";open.type="button";open.textContent="Ichki qaydga o‘tish";
      open.addEventListener("click",()=>{const search=$("ilCentralApplicationSearch");if(search){search.value=item.candidate_name||"";renderCentralApplications();$("ilCentralApplications")?.scrollIntoView({behavior:"smooth",block:"center"});}});
      const done=document.createElement("button");done.className="btn green";done.type="button";done.textContent="Bog‘lanildi";
      done.addEventListener("click",async()=>{done.disabled=true;done.textContent="Saqlanmoqda…";const result=await data.markEmployerApplicationContacted(item.application_id);if(!result.ok||result.data!==true){alert(errorText(result));done.disabled=false;done.textContent="Bog‘lanildi";return;}await renderEmployerDailyDashboard();});
      actions.append(open,done);node.append(actions);followBox.append(node);
    });
    if(upcoming.length){const heading=document.createElement("h4");heading.textContent="Kelgusi bog‘lanishlar";followBox.append(heading);upcoming.forEach(({item,note,dateKey,diff})=>followBox.append(card(item.candidate_name||"Nomzod",[item.job_title||"Vakansiya",item.company_name||"","Rejalashtirilgan: "+dateKey,diff+" kun qoldi",note?.note||""])));}
    if(!contacted.length)empty(contactedBox,"Hali bog‘lanilgan deb belgilangan nomzod yo‘q.");
    contacted.forEach(({item,note})=>contactedBox.append(card(item.candidate_name||"Nomzod",[item.job_title||"Vakansiya",item.company_name||"","Bog‘lanilgan: "+new Date(note.contacted_at).toLocaleString("uz-UZ"),note.note||""])));
  }
  function renderCentralApplications(){
    const box=$("ilCentralApplications");if(!box)return;box.replaceChildren();
    const query=clean($("ilCentralApplicationSearch")?.value).toLowerCase();
    const status=clean($("ilCentralApplicationStatus")?.value);
    const vacancy=clean($("ilCentralApplicationVacancy")?.value);
    const rows=centralApplicationsCache.filter(item=>(!status||item.status===status)&&(!vacancy||item.job_post_id===vacancy)&&(!query||[item.candidate_name,item.job_title,item.company_name,item.candidate_city].some(value=>String(value||"").toLowerCase().includes(query))));
    const sortMode=clean($("ilCentralApplicationSort")?.value)||"newest";
    const statusRank={interview:0,submitted:1,accepted:2,declined:3,withdrawn:4};
    rows.sort((a,b)=>{if(sortMode==="oldest")return new Date(a.submitted_at||0)-new Date(b.submitted_at||0);if(sortMode==="candidate")return clean(a.candidate_name).localeCompare(clean(b.candidate_name),"uz");if(sortMode==="interview_first")return (statusRank[a.status]??9)-(statusRank[b.status]??9)||new Date(b.submitted_at||0)-new Date(a.submitted_at||0);return new Date(b.submitted_at||0)-new Date(a.submitted_at||0);});
    const counts={submitted:0,interview:0,accepted:0,declined:0,withdrawn:0};
    centralApplicationsCache.forEach(item=>{if(counts[item.status]!=null)counts[item.status]++;});
    const vacancySelect=$("ilCentralApplicationVacancy");
    if(vacancySelect){
      const selected=vacancySelect.value;
      const options=[...new Map(centralApplicationsCache.map(item=>[item.job_post_id,{id:item.job_post_id,title:item.job_title,company:item.company_name}])).values()];
      const signature=options.map(x=>x.id).join("|");
      if(vacancySelect.dataset.signature!==signature){
        vacancySelect.replaceChildren(new Option("Barcha vakansiyalar",""));
        options.sort((a,b)=>clean(a.title).localeCompare(clean(b.title),"uz")).forEach(item=>vacancySelect.add(new Option(item.title+" — "+item.company,item.id)));
        vacancySelect.dataset.signature=signature;
        vacancySelect.value=selected;
      }
    }
    const quick=$("ilCentralApplicationQuickFilters");
    if(quick){
      quick.replaceChildren();
      const selectedStatus=status||"";
      [["Barchasi","",centralApplicationsCache.length],["Yangi","submitted",counts.submitted],["Suhbat","interview",counts.interview],["Qabul","accepted",counts.accepted],["Rad","declined",counts.declined]].forEach(([label,value,count])=>{
        const button=document.createElement("button");button.type="button";button.className="il-app-filter-chip"+(selectedStatus===value?" is-active":"");button.setAttribute("aria-pressed",selectedStatus===value?"true":"false");button.textContent=label+" · "+count;
        button.addEventListener("click",()=>{const select=$("ilCentralApplicationStatus");if(select)select.value=value;renderCentralApplications();});
        quick.append(button);
      });
    }
    const resultCount=$("ilCentralApplicationResultCount");
    if(resultCount)resultCount.textContent=rows.length+" ta ariza ko‘rsatilmoqda · jami "+centralApplicationsCache.length+" ta";
    const summary=document.createElement("p");summary.className="notice";summary.textContent="Jami: "+centralApplicationsCache.length+" | Yangi: "+counts.submitted+" | Suhbat: "+counts.interview+" | Qabul: "+counts.accepted+" | Rad: "+counts.declined+" | Qaytarilgan: "+counts.withdrawn;box.append(summary);
    if(!rows.length){empty(box,"Tanlangan filtr bo‘yicha arizalar topilmadi.");return;}
    rows.forEach(item=>{
      const labels={submitted:"Yangi / ko‘rib chiqilmoqda",interview:"Suhbatga taklif",accepted:"Qabul qilindi",declined:"Rad etildi",withdrawn:"Qaytarib olindi"};
      const node=card(item.candidate_name||"Nomzod",[item.job_title||"Vakansiya",item.company_name||"Ish beruvchi",item.candidate_city||"",item.candidate_roles?.length?"Kasblar: "+item.candidate_roles.join(", "):"",item.candidate_skills?.length?"Ko‘nikmalar: "+item.candidate_skills.join(", "):"",item.candidate_experience_years!=null?"Tajriba: "+item.candidate_experience_years+" yil":"",item.candidate_experience_summary||"",item.candidate_education_summary||"", "Holat: "+(labels[item.status]||item.status),item.message||"", "Yuborilgan: "+new Date(item.submitted_at).toLocaleString("uz-UZ")]);
      const noteToggle=document.createElement("button");noteToggle.className="btn secondary";noteToggle.type="button";noteToggle.textContent="Ichki qaydlar";
      const notePanel=document.createElement("div");notePanel.className="form-panel";notePanel.hidden=true;
      notePanel.innerHTML='<h4>Ish beruvchi uchun ichki qayd</h4><div class="field"><label>Qayd (faqat sizga ko‘rinadi)</label><textarea class="ilEmployerCandidateNote" maxlength="3000" rows="4" placeholder="Suhbat natijasi, keyingi qadam, eslatmalar…"></textarea></div><div class="field"><label>Keyingi bog‘lanish sanasi</label><input class="ilEmployerCandidateNextDate" type="date"></div><p class="notice">Bu qayd boshqa ish beruvchilarga yoki nomzodga ko‘rinmaydi.</p><div class="card-actions"><button class="btn green ilSaveEmployerNote" type="button">Qaydni saqlash</button></div>';
      const noteText=notePanel.querySelector(".ilEmployerCandidateNote"),noteDate=notePanel.querySelector(".ilEmployerCandidateNextDate"),noteSave=notePanel.querySelector(".ilSaveEmployerNote");
      noteToggle.addEventListener("click",async()=>{notePanel.hidden=!notePanel.hidden;if(notePanel.hidden||notePanel.dataset.loaded==="true")return;noteToggle.disabled=true;const existing=await data.getEmployerApplicationNote(item.application_id);noteToggle.disabled=false;if(!existing.ok){alert(errorText(existing));return;}const note=Array.isArray(existing.data)?existing.data[0]:existing.data;if(note){noteText.value=note.note||"";noteDate.value=note.next_contact_date||"";}notePanel.dataset.loaded="true";});
      noteSave.addEventListener("click",async()=>{noteSave.disabled=true;noteSave.textContent="Saqlanmoqda…";const saved=await data.saveEmployerApplicationNote({applicationId:item.application_id,note:noteText.value,nextContactDate:noteDate.value});if(!saved.ok||saved.data!==true){alert(errorText(saved));noteSave.disabled=false;noteSave.textContent="Qaydni saqlash";return;}noteSave.textContent="Saqlandi";noteSave.disabled=false;notePanel.dataset.loaded="true";});
      node.append(noteToggle,notePanel);
      const historyToggle=document.createElement("button");historyToggle.className="btn secondary";historyToggle.type="button";historyToggle.textContent="Ariza tarixi";
      const historyPanel=document.createElement("div");historyPanel.className="form-panel";historyPanel.hidden=true;
      historyToggle.addEventListener("click",async()=>{historyPanel.hidden=!historyPanel.hidden;if(historyPanel.hidden||historyPanel.dataset.loaded==="true")return;historyToggle.disabled=true;const h=await data.listJobApplicationStatusHistory(item.application_id);historyToggle.disabled=false;if(!h.ok){empty(historyPanel,errorText(h));return;}const entries=Array.isArray(h.data)?h.data:[];if(!entries.length){empty(historyPanel,"Status o‘zgarishlari tarixi yo‘q.");historyPanel.dataset.loaded="true";return;}entries.forEach(entry=>historyPanel.append(card("Status o‘zgarishi",[entry.old_status?(labels[entry.old_status]||entry.old_status):"Ariza yaratildi","Yangi: "+(labels[entry.new_status]||entry.new_status),new Date(entry.changed_at).toLocaleString("uz-UZ")])));historyPanel.dataset.loaded="true";});
      node.append(historyToggle,historyPanel);
      if(!["withdrawn","declined"].includes(item.status))attachJobChat(node,item.application_id);
      if(item.status==="submitted"||item.status==="interview"){
        const actions=document.createElement("div");actions.className="card-actions";
        (item.status==="submitted"?[["Suhbatga taklif","interview"],["Qabul qilish","accepted"],["Rad etish","declined"]]:[["Qabul qilish","accepted"],["Rad etish","declined"]]).forEach(([label,nextStatus])=>{
          const button=document.createElement("button");button.className="btn";button.type="button";button.textContent=label;
          button.addEventListener("click",async()=>{button.disabled=true;const result=await data.reviewJobApplication(item.application_id,nextStatus);if(!result.ok||result.data!==true){alert(errorText(result));button.disabled=false;return;}await loadOwnedJobs();});
          actions.append(button);
        });node.append(actions);
      }
      box.append(node);
    });
  }
  $("ilCentralApplicationSearch")?.addEventListener("input",renderCentralApplications);
  $("ilCentralApplicationStatus")?.addEventListener("change",renderCentralApplications);
  $("ilCentralApplicationVacancy")?.addEventListener("change",renderCentralApplications);
  $("ilCentralApplicationSort")?.addEventListener("change",renderCentralApplications);
  $("ilClearCentralApplicationFilters")?.addEventListener("click",()=>{
    ["ilCentralApplicationSearch","ilCentralApplicationVacancy","ilCentralApplicationStatus"].forEach(id=>{const field=$(id);if(field)field.value="";});
    const sort=$("ilCentralApplicationSort");if(sort)sort.value="newest";
    renderCentralApplications();
  });
  async function loadOwnedJobs(){
    const box=$("ilMyJobPosts"),requests=$("ilJobOwnerApplications");box.replaceChildren();requests.replaceChildren();
    if(!userId){empty(box,"Vakansiyalarni boshqarish uchun akkauntga kiring.");empty(requests,"Ish beruvchi kabineti uchun akkauntga kiring.");ownedJobs=[];centralApplicationsCache=[];renderCentralApplications();updateCounts();return;}
    const r=await data.listMyJobPosts();
    if(!r.ok){
      ownedJobs=[];centralApplicationsCache=[];
      empty(box,errorText(r));empty(requests,"Arizalar ro‘yxatini yuklab bo‘lmadi.");
      renderCentralApplications();await renderEmployerDailyDashboard();return;
    }
    ownedJobs=Array.isArray(r.data)?r.data:[];
    centralApplicationsCache=[];
    const visibleJobs=ownedJobs.filter(job=>job.status==="published"||job.status==="closed");
    const appResults=await Promise.all(visibleJobs.map(async job=>{
      try{
        const apps=await data.listJobPostApplications(job.job_post_id);
        return apps.ok&&Array.isArray(apps.data)?{rows:apps.data.map(item=>({...item,job_title:job.title,company_name:job.company_name})),failed:false}:{rows:[],failed:true};
      }catch(_){return {rows:[],failed:true};}
    }));
    centralApplicationsCache=appResults.flatMap(result=>result.rows);
    renderCentralApplications();await renderEmployerDailyDashboard();
    const failedApplicationLists=appResults.filter(result=>result.failed).length;
    if(failedApplicationLists){
      const warning=document.createElement("p");warning.className="notice";warning.textContent=failedApplicationLists+" ta vakansiya bo‘yicha arizalar yuklanmadi. Ma’lumotlarni qayta yangilang.";
      box.append(warning);
    }
    if(!ownedJobs.length)empty(box,"Siz hali vakansiya joylashtirmagansiz.");
    for(const job of ownedJobs){
      const labels={pending_review:"Tekshiruvda",published:"Ochiq",closed:"Yopilgan",rejected:"Rad etilgan"};
      const node=card(job.title,[job.company_name,job.location_label,employmentType(job.employment_type),job.schedule_label||"",job.experience_years_min>0?"Eng kam tajriba: "+job.experience_years_min+" yil":"Tajriba shart emas",job.required_skills?.length?"Ko‘nikmalar: "+job.required_skills.join(", "):"","Holat: "+(labels[job.status]||job.status)]);
      const currentContact=contactBlock(job);if(currentContact)node.append(currentContact);
      const contactEditor=document.createElement("div");contactEditor.className="form-panel";contactEditor.hidden=true;
      contactEditor.innerHTML='<h4>Aloqa ma’lumotlarini yangilash</h4><div class="field"><label>Mas’ul shaxs ismi</label><input class="ilEditContactName" required minlength="2" maxlength="120"></div><div class="field"><label>Ish telefoni</label><input class="ilEditContactPhone" type="tel" required maxlength="20" placeholder="+998 90 123 45 67"></div><p class="notice">Saqlangandan keyin ism va telefon ochiq vakansiya e’lonida ko‘rinadi.</p><div class="card-actions"><button class="btn green ilSaveContact" type="button">Saqlash</button><button class="btn secondary ilCancelContact" type="button">Bekor qilish</button></div>';
      contactEditor.querySelector(".ilEditContactName").value=job.contact_name||"";
      contactEditor.querySelector(".ilEditContactPhone").value=job.contact_phone||"";
      const editContact=document.createElement("button");editContact.className="btn secondary";editContact.type="button";editContact.textContent="Aloqa ma’lumotlarini tahrirlash";
      editContact.addEventListener("click",()=>{contactEditor.hidden=!contactEditor.hidden;});
      contactEditor.querySelector(".ilCancelContact").addEventListener("click",()=>{contactEditor.hidden=true;});
      contactEditor.querySelector(".ilSaveContact").addEventListener("click",async()=>{
        const save=contactEditor.querySelector(".ilSaveContact"),name=contactEditor.querySelector(".ilEditContactName").value.trim(),phone=contactEditor.querySelector(".ilEditContactPhone").value.trim();
        save.disabled=true;save.textContent="Saqlanmoqda…";
        const result=await data.updateJobPostContact({jobPostId:job.job_post_id,contactName:name,contactPhone:phone});
        if(!result.ok||result.data!==true){alert(errorText(result));save.disabled=false;save.textContent="Saqlash";return;}
        await loadJobs();await loadOwnedJobs();
      });
      node.append(editContact,contactEditor);

      const editPanel=document.createElement("div");
      editPanel.className="form-panel il-vacancy-edit-panel";
      editPanel.hidden=true;
      editPanel.innerHTML='<h4>Vakansiya ma’lumotlarini tahrirlash</h4><form class="ilVacancyEditForm"><div class="form-grid"><div class="field"><label>Lavozim nomi *</label><input name="title" required minlength="3" maxlength="100"></div><div class="field"><label>Maosh</label><input name="salary" maxlength="120" placeholder="Masalan: 4 000 000–6 000 000 so‘m"></div><div class="field"><label>Ish joyi *</label><input name="location" required minlength="2" maxlength="120"></div><div class="field"><label>Viloyat *</label><input name="region" required minlength="2" maxlength="80"></div><div class="field"><label>Tuman / shahar *</label><input name="district" required minlength="2" maxlength="100"></div><div class="field full il-location-picker" data-il-location-picker><div class="il-location-picker-head"><div><label>Ish joyini xaritada belgilang (ixtiyoriy)</label><p class="il-location-picker-help">Faqat hammaga ko‘rinishi mumkin bo‘lgan ish joyini belgilang. Uy yoki shaxsiy manzilni kiritmang.</p></div><div class="il-location-picker-actions"><button class="btn secondary" type="button" data-il-location-open>Xaritada joy tanlash</button><button class="btn secondary" type="button" data-il-location-clear>Tozalash</button></div></div><p class="il-location-picker-status" data-il-location-status aria-live="polite">Aniq xarita nuqtasi belgilanmagan.</p><div class="il-location-picker-map-wrap" data-il-location-map-wrap hidden><div class="il-location-picker-map" data-il-location-map></div></div><input type="hidden" name="latitude" data-il-location-lat><input type="hidden" name="longitude" data-il-location-lng></div><div class="field"><label>Bandlik turi *</label><select name="employmentType" required><option value="full_time">To‘liq ish kuni</option><option value="part_time">Yarim stavka</option><option value="remote">Masofaviy</option><option value="internship">Amaliyot</option><option value="freelance">Frilans</option></select></div><div class="field"><label>Kerakli ko‘nikmalar</label><input name="skills" maxlength="1600" placeholder="Excel, muloqot, savdo"></div><div class="field"><label>Minimal tajriba (yil)</label><input name="experienceYearsMin" type="number" min="0" max="50" required></div><div class="field"><label>Ish jadvali</label><input name="schedule" maxlength="160"></div><div class="field"><label>Ish o‘rinlari soni</label><input name="openingsCount" type="number" min="1" max="500" required></div><div class="field"><label>Mas’ul shaxs *</label><input name="contactName" required minlength="2" maxlength="120"></div><div class="field"><label>Ish telefoni *</label><input name="contactPhone" type="tel" required maxlength="20" placeholder="+998 90 123 45 67"></div><div class="field full"><label>Vazifalar va talablar *</label><textarea name="description" required minlength="40" maxlength="3000" rows="5"></textarea></div></div><p class="notice ilVacancyEditStatus" role="status" aria-live="polite">Saqlangandan so‘ng vakansiya moderator tekshiruviga qayta yuboriladi.</p><div class="card-actions"><button class="btn green ilSaveVacancyEdit" type="submit">O‘zgarishlarni saqlash</button><button class="btn secondary ilCancelVacancyEdit" type="button">Bekor qilish</button></div></form>';
      const editButton=document.createElement("button");
      editButton.className="btn secondary";
      editButton.type="button";
      editButton.textContent="Vakansiyani tahrirlash";
      const editForm=editPanel.querySelector(".ilVacancyEditForm");
      const editValues={
        title:job.title||"",description:job.description||"",salary:job.salary_label||"",
        location:job.location_label||"",region:job.region_label||"",district:job.district_label||"",
        employmentType:job.employment_type||"full_time",skills:(job.required_skills||[]).join(", "),
        experienceYearsMin:String(job.experience_years_min??0),schedule:job.schedule_label||"",
        openingsCount:String(job.openings_count||1),contactName:job.contact_name||"",contactPhone:job.contact_phone||"",
        latitude:job.latitude==null?"":String(job.latitude),longitude:job.longitude==null?"":String(job.longitude)
      };
      Object.entries(editValues).forEach(([key,value])=>{const field=editForm.elements.namedItem(key);if(field)field.value=value;});
      editButton.addEventListener("click",()=>{editPanel.hidden=!editPanel.hidden;if(!editPanel.hidden)editPanel.scrollIntoView({behavior:"smooth",block:"nearest"});});
      editPanel.querySelector(".ilCancelVacancyEdit").addEventListener("click",()=>{editPanel.hidden=true;});
      editForm.addEventListener("submit",async event=>{
        event.preventDefault();
        const value=key=>String(editForm.elements.namedItem(key)?.value||"").trim();
        const payload={
          jobPostId:job.job_post_id,title:value("title"),description:value("description"),salary:value("salary"),
          location:value("location"),region:value("region"),district:value("district"),employmentType:value("employmentType"),
          requiredSkills:splitTags(value("skills"),20),experienceYearsMin:Number(value("experienceYearsMin")),
          schedule:value("schedule"),openingsCount:Number(value("openingsCount")),
          contactName:value("contactName"),contactPhone:value("contactPhone"),
          latitude:value("latitude")===""?null:Number(value("latitude")),
          longitude:value("longitude")===""?null:Number(value("longitude"))
        };
        const status=editPanel.querySelector(".ilVacancyEditStatus");
        const save=editPanel.querySelector(".ilSaveVacancyEdit");
        const digits=payload.contactPhone.replace(/\D/g,"");
        const invalid=payload.title.length<3||payload.title.length>100||payload.description.length<40||payload.description.length>3000||
          payload.location.length<2||payload.region.length<2||payload.district.length<2||
          !Number.isInteger(payload.experienceYearsMin)||payload.experienceYearsMin<0||payload.experienceYearsMin>50||
          !Number.isInteger(payload.openingsCount)||payload.openingsCount<1||payload.openingsCount>500||
          payload.contactName.length<2||!/^998[0-9]{9}$/.test(digits)||
          ((payload.latitude===null)!==(payload.longitude===null))||
          (payload.latitude!==null&&(!Number.isFinite(payload.latitude)||!Number.isFinite(payload.longitude)||Math.abs(payload.latitude)>90||Math.abs(payload.longitude)>180));
        if(invalid){status.textContent="Majburiy maydonlarni tekshiring. Telefon +998 90 123 45 67 formatida bo‘lishi kerak.";return;}
        save.disabled=true;save.textContent="Saqlanmoqda…";status.textContent="O‘zgarishlar serverga yuborilmoqda…";
        try{
          const result=await data.updateJobPost(payload);
          if(!result.ok||result.data!==true){status.textContent=errorText(result);return;}
          status.textContent="Vakansiya qayta tekshiruvga yuborildi.";
          await loadJobs();await loadOwnedJobs();
        }catch(error){status.textContent=error?.message||"Saqlashda xatolik. Qayta urinib ko‘ring.";}
        finally{save.disabled=false;save.textContent="O‘zgarishlarni saqlash";}
      });
      node.append(editButton,editPanel);

      const actions=document.createElement("div");actions.className="card-actions";
      if(job.status==="published"||job.status==="closed"){
        const toggle=document.createElement("button");toggle.className="btn";toggle.type="button";
        toggle.textContent=job.status==="published"?"Vakansiyani yopish":"Qayta ko‘rib chiqishga yuborish";
        toggle.addEventListener("click",async()=>{
          toggle.disabled=true;
          const nextStatus=job.status==="published"?"closed":"pending_review";
          const x=await data.updateJobPostStatus(job.job_post_id,nextStatus);
          if(!x.ok||x.data!==true){alert(errorText(x));toggle.disabled=false;return;}
          await loadJobs();await loadOwnedJobs();
        });
        actions.append(toggle);
      }else if(job.status==="pending_review"){
        const waiting=document.createElement("p");waiting.className="notice";waiting.textContent="Vakansiya moderator tekshiruvida. Tasdiqlangach ochiq katalogda ko‘rinadi.";node.append(waiting);
      }else if(job.status==="rejected"){
        const waiting=document.createElement("p");waiting.className="notice";waiting.textContent="Vakansiya rad etilgan. Ma’lumotlarni tahrirlab, qayta tekshiruvga yuborishingiz mumkin.";node.append(waiting);
      }
      if(job.status==="published"||job.status==="closed"){
        const view=document.createElement("button");view.className="btn secondary";view.type="button";view.textContent="Arizalarni ko‘rish";
        view.addEventListener("click",async()=>{view.disabled=true;await loadApplicationsFor(job,requests);view.disabled=false;});
        actions.append(view);
      }
      if(actions.childNodes.length)node.append(actions);box.append(node);
    }
    updateCounts();
    if(!ownedJobs.length)empty(requests,"Hozircha ko‘rib chiqiladigan arizalar yo‘q.");
  }
  async function loadApplicationsFor(job,box){
    box.replaceChildren();
    const r=await data.listJobPostApplications(job.job_post_id);
    if(!r.ok){empty(box,errorText(r));return;}
    const applications=Array.isArray(r.data)?r.data:[];
    if(!applications.length){empty(box,"Bu vakansiya uchun hali ariza kelib tushmagan.");return;}
    applications.forEach(item=>{
      const statusLabels={submitted:"Ko‘rib chiqilmoqda",interview:"Suhbatga taklif",accepted:"Qabul qilindi",declined:"Rad etildi",withdrawn:"Qaytarib olindi"};
      const candidateLines=[
        item.candidate_city||"",
        item.candidate_roles?.length?"Kasblar: "+item.candidate_roles.join(", "):"",
        item.candidate_skills?.length?"Ko‘nikmalar: "+item.candidate_skills.join(", "):"",
        item.candidate_experience_years!=null?"Tajriba: "+item.candidate_experience_years+" yil":"",
        item.candidate_experience_summary||"",
        item.candidate_education_summary||"",
        "Ariza holati: "+(statusLabels[item.status]||item.status),
        "Ariza xabari: "+item.message,
        "Yuborilgan: "+new Date(item.submitted_at).toLocaleString("uz-UZ")
      ];
      const node=card(item.candidate_name||"Nomzod",candidateLines);
      if(item.status==="submitted"||item.status==="interview"){
        const actions=document.createElement("div");actions.className="card-actions";
        (item.status==="submitted"?[["Suhbatga taklif","interview"],["Qabul qilish","accepted"],["Rad etish","declined"]]:[["Qabul qilish","accepted"],["Rad etish","declined"]]).forEach(([label,status])=>{
          const button=document.createElement("button");button.className="btn";button.type="button";button.textContent=label;
          button.addEventListener("click",async()=>{button.disabled=true;const x=await data.reviewJobApplication(item.application_id,status);if(!x.ok||x.data!==true){alert(errorText(x));button.disabled=false;return;}await loadApplicationsFor(job,box);});
          actions.append(button);
        });
        node.append(actions);
      }
      box.append(node);
    });
  }
  function showJobPreview(){
    const preview=$("jobPreview");if(!preview)return;
    preview.replaceChildren();
    const title=clean($("jobTitle")?.value),organization=clean($("jobOrganization")?.selectedOptions?.[0]?.textContent),salary=clean($("jobSalary")?.value)||"Maosh kelishiladi",location=clean($("jobLocation")?.value),region=clean($("jobRegion")?.value),district=clean($("jobDistrict")?.value),type=clean($("jobType")?.value),schedule=clean($("jobSchedule")?.value),experience=clean($("jobExperienceYears")?.value)||"0",skills=clean($("jobSkills")?.value),description=clean($("jobDescription")?.value);
    const heading=document.createElement("h3");heading.textContent=title||"Vakansiya nomi";preview.append(heading);
    const meta=document.createElement("p");meta.textContent=[organization,[region,district,location].filter(Boolean).join(", "),type,schedule,salary,"Tajriba: "+experience+" yil"].filter(Boolean).join(" • ");preview.append(meta);
    if(skills){const p=document.createElement("p");p.textContent="Ko‘nikmalar: "+skills;preview.append(p);}
    const body=document.createElement("p");body.textContent=description||"Vazifalar va talablar shu yerda ko‘rinadi.";body.style.whiteSpace="pre-line";preview.append(body);
    const contact=document.createElement("p");contact.textContent=[clean($("jobContactName")?.value),clean($("jobContactPhone")?.value)].filter(Boolean).join(" • ");if(contact.textContent)preview.append(contact);
    preview.hidden=false;preview.scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  $("jobPreviewButton")?.addEventListener("click",showJobPreview);
  let jobSubmitInFlight=false;
  const jobDraftKey="idea_lab_job_draft_v1";
  let pendingJobDraft=null;
  const jobDraftFields=["jobTitle","jobSalary","jobLocation","jobMahalla","jobStreet","jobBuilding","jobRegion","jobDistrict","jobLatitude","jobLongitude","jobType","jobExperienceYears","jobSchedule","jobSkills","jobDescription","jobContactName","jobContactPhone","jobOpenings"];
  function syncWorkplaceAddress(){
    const parts=[
      clean($("jobMahalla")?.value),
      clean($("jobStreet")?.value),
      clean($("jobBuilding")?.value)
    ].filter(Boolean);
    const location=$("jobLocation");
    if(location)location.value=parts.join(", ").slice(0,120);
    return location?.value||"";
  }
  function readJobDraft(){
    try{
      const raw=localStorage.getItem(jobDraftKey);
      if(!raw)return;
      pendingJobDraft=JSON.parse(raw);
      jobDraftFields.forEach(id=>{const el=$(id);if(el&&pendingJobDraft[id]!==undefined)el.value=pendingJobDraft[id];});
    }catch(_){pendingJobDraft=null;}
  }
  function restoreJobOrganizationDraft(){
    const select=$("jobOrganization");
    if(!select||!pendingJobDraft||!pendingJobDraft.jobOrganization)return;
    if(Array.from(select.options).some(option=>option.value===pendingJobDraft.jobOrganization)){
      select.value=pendingJobDraft.jobOrganization;
      pendingJobDraft=null;
    }
  }
  function saveJobDraft(){
    try{
      const draft={};
      ["jobOrganization",...jobDraftFields].forEach(id=>{const el=$(id);if(el)draft[id]=el.value;});
      localStorage.setItem(jobDraftKey,JSON.stringify(draft));
    }catch(_){}
  }
  function clearJobDraft(){try{localStorage.removeItem(jobDraftKey);pendingJobDraft=null;}catch(_){}}
  readJobDraft();
  ["jobMahalla","jobStreet","jobBuilding"].forEach(id=>$(id)?.addEventListener("input",()=>{syncWorkplaceAddress();saveJobDraft();}));
  syncWorkplaceAddress();
  form.addEventListener("input",saveJobDraft);
  form.addEventListener("change",saveJobDraft);
  let pendingVacancyPostIdempotencyKey=null;
  function getVacancyPostIdempotencyKey(){
    if(pendingVacancyPostIdempotencyKey)return pendingVacancyPostIdempotencyKey;
    const storageKey="ideaLab.vacancyPost.idempotencyKey:"+userId;
    try{pendingVacancyPostIdempotencyKey=sessionStorage.getItem(storageKey)||"";}catch(_){}
    if(!pendingVacancyPostIdempotencyKey){
      if(!window.crypto?.randomUUID)throw new Error("Xavfsiz so‘rov kalitini yaratib bo‘lmadi. HTTPS orqali qayta oching.");
      pendingVacancyPostIdempotencyKey=window.crypto.randomUUID();
      try{sessionStorage.setItem(storageKey,pendingVacancyPostIdempotencyKey);}catch(_){}
    }
    return pendingVacancyPostIdempotencyKey;
  }
  function clearVacancyPostIdempotencyKey(){
    pendingVacancyPostIdempotencyKey=null;
    try{sessionStorage.removeItem("ideaLab.vacancyPost.idempotencyKey:"+userId);}catch(_){}
  }
  async function createJob(event){
    event.preventDefault();
    syncWorkplaceAddress();
    if(!userId){alert("Vakansiya joylashtirish uchun avval akkauntga kiring.");location.href="auth.html?next=career.html";return;}
    const input={
      organizationId:clean($("jobOrganization")?.value),
      title:clean($("jobTitle")?.value),
      openingsCount:Number($("jobOpenings")?.value||1),
      salary:clean($("jobSalary")?.value),
      location:clean($("jobLocation")?.value),
      region:clean($("jobRegion")?.value),
      district:clean($("jobDistrict")?.value),
      latitude:clean($("jobLatitude")?.value)===""?null:Number(clean($("jobLatitude")?.value)),
      longitude:clean($("jobLongitude")?.value)===""?null:Number(clean($("jobLongitude")?.value)),
      employmentType:({ "To‘liq ish kuni":"full_time","Yarim stavka":"part_time","Masofaviy":"remote","Amaliyot":"internship","Frilans":"freelance" })[clean($("jobType")?.value)]||"full_time",
      requiredSkills:splitTags($("jobSkills")?.value,20),
      experienceYearsMin:Number($("jobExperienceYears")?.value||0),
      schedule:clean($("jobSchedule")?.value),
      description:clean($("jobDescription")?.value),
      contactName:clean($("jobContactName")?.value),
      contactPhone:clean($("jobContactPhone")?.value)
    };
    const fields=[
      ["jobTitle",input.title.length>=3&&input.title.length<=100,"Vakansiya nomi 3–100 belgi bo‘lishi kerak."],
      ["jobLocation",input.location.length>=2&&input.location.length<=120,"Ish joyi 2–120 belgi bo‘lishi kerak."],
      ["jobDescription",input.description.length>=40&&input.description.length<=3000,"Tavsif 40–3000 belgi bo‘lishi kerak."],
      ["jobSalary",!input.salary||input.salary.length<=120,"Maosh ma’lumotini 120 belgidan oshirmang."],
      ["jobSchedule",!input.schedule||input.schedule.length<=160,"Ish jadvalini 160 belgidan oshirmang."]
    ];
    const invalid=fields.find(([id,valid])=>!valid);
    if(invalid){const field=$(invalid[0]);field?.focus();setStatus(invalid[2],true);return;}
    if(!Number.isInteger(input.openingsCount)||input.openingsCount<1||input.openingsCount>500){$("jobOpenings")?.focus();setStatus("Ish o‘rinlari soni 1–500 oralig‘ida bo‘lishi kerak.",true);return;}
    if(!Number.isInteger(input.experienceYearsMin)||input.experienceYearsMin<0||input.experienceYearsMin>50){$("jobExperienceYears")?.focus();setStatus("Minimal tajriba 0–50 yil oralig‘ida bo‘lishi kerak.",true);return;}
    if(!input.organizationId){setStatus("Avval o‘zingizga tegishli tashkilotni tanlang.",true);$("jobOrganization")?.focus();return;}

    const contactDigits=input.contactPhone.replace(/\D/g,"");
    if(input.contactName.length<2){alert("Aloqa uchun mas’ul shaxs ismini kiriting.");return;}
    if(!/^998[0-9]{9}$/.test(contactDigits)){alert("Telefon raqamini +998 90 123 45 67 formatida kiriting.");return;}
    if(jobSubmitInFlight)return;
    if(!window.confirm("Vakansiya joylashtirish narxi: 10 IC (10 000 so‘m). To‘lov faqat IDEA LAB test hamyonidagi ichki kreditdan yechiladi. Moderator vakansiyani rad etsa, 10 IC qaytariladi. Davom etasizmi?"))return;
    const submit=form.querySelector('[type="submit"]');
    let idempotencyKey;
    try{idempotencyKey=getVacancyPostIdempotencyKey();}
    catch(error){setStatus(error?.message||"Xavfsiz so‘rov kaliti yaratilmadi.",true);return;}
    jobSubmitInFlight=true;if(submit)submit.disabled=true;
    setStatus("IDEA COIN balansi tekshirilmoqda va vakansiya yuborilmoqda…");
    try{
      const r=await data.createJobPost(input,idempotencyKey);
      if(!r.ok){
        if(r.error?.code==="INSUFFICIENT_BALANCE"){
          setStatus("IDEA COIN balansi yetarli emas: "+(r.error.balanceIc??0)+" IC. Vakansiya joylash uchun 10 IC kerak. Hamyoningizni ochib balansni tekshiring.",true);
        }else{
          setStatus(errorText(r),true);
        }
        return;
      }
      clearVacancyPostIdempotencyKey();
      form.reset();clearJobDraft();if($("jobFormPanel")){$("jobFormPanel").hidden=false;$("jobFormPanel").style.display="";}
      const balanceText=Number.isFinite(Number(r.meta?.balanceIc))?" Qolgan balans: "+r.meta.balanceIc+" IC.":"";
      setStatus((r.meta?.replay?"Vakansiya avval yuborilgan — ikkinchi marta to‘lov olinmadi.":"10 IC yechildi. Vakansiya moderator tekshiruviga yuborildi.")+balanceText);
      await loadJobs();await loadOwnedJobs();
    }finally{jobSubmitInFlight=false;if(submit)submit.disabled=false;}
  }
  async function draftVacancyWithAI(){
    const button=$("jobAiDraftButton"),status=$("jobAiDraftStatus");
    if(!userId){status.textContent="AI yordamidan foydalanish uchun avval akkauntga kiring.";return;}
    if(!$("jobAiConsent")?.checked){status.textContent="Davom etishdan oldin AI xizmatiga yuborishga rozilikni belgilang.";return;}
    const title=clean($("jobTitle")?.value),description=clean($("jobDescription")?.value);
    if(title.length<3||description.length<40){status.textContent="Avval kamida 3 belgili lavozim va 40 belgili vazifa matnini kiriting.";return;}
    const details=[
      ["Maosh",clean($("jobSalary")?.value)],
      ["Hudud",clean($("jobRegion")?.value)],
      ["Tuman / shahar",clean($("jobDistrict")?.value)],
      ["Ish joyi (to‘liq manzil)",clean($("jobLocation")?.value)],
      ["Mahalla / MFY",clean($("jobMahalla")?.value)],
      ["Ko‘cha / yo‘l",clean($("jobStreet")?.value)],
      ["Bino / mo‘ljal",clean($("jobBuilding")?.value)],
      ["Ish o‘rinlari soni",clean($("jobOpenings")?.value)],
      ["Bandlik turi",clean($("jobType")?.value)],
      ["Kerakli ko‘nikmalar",clean($("jobSkills")?.value)],
      ["Minimal tajriba",clean($("jobExperienceYears")?.value)+" yil"],
      ["Ish jadvali",clean($("jobSchedule")?.value)]
    ].filter(([,value])=>value).map(([label,value])=>label+": "+value).join("\n");
    const buttonText=button.textContent;button.disabled=true;button.textContent="AI tayyorlamoqda…";
    status.textContent="Faqat vakansiya mazmuni va ish shartlari AI xizmatiga yuborilmoqda. Aloqa ma’lumotlari yuborilmaydi…";
    try{
      const generated=(await callCareerAI({mode:"vacancy_improve",title,vacancy:[description,details].filter(Boolean).join("\n")})).trim();
      if(!generated)throw new Error("AI bo‘sh matn qaytardi. Qayta urinib ko‘ring.");
      if(generated.length<40)throw new Error("AI matni juda qisqa. Vazifalar va talablarni batafsilroq kiriting.");
      if(generated.length>3000)throw new Error("AI tayyorlagan matn 3000 belgidan uzun. Matnni qisqartirib qayta urinib ko‘ring; mavjud matn o‘zgartirilmadi.");
      $("jobDescription").value=generated;
      $("jobDescription").dispatchEvent(new Event("input",{bubbles:true}));
      status.textContent="Matn tayyor. Lavozim va ish shartlarini tekshiring, so‘ng oldindan ko‘ring.";
    }catch(error){status.textContent=error.message||"AI matnni tayyorlay olmadi.";}
    finally{button.disabled=false;button.textContent=buttonText;}
  }
  $("jobAiDraftButton")?.addEventListener("click",draftVacancyWithAI);
  document.addEventListener("submit",async event=>{
    if(event.target?.id==="employerOrgForm"){
      event.preventDefault();event.stopImmediatePropagation();
      try{await createEmployerOrganization(event);}
      catch(error){const button=employerOrgForm.querySelector('[type="submit"]');if(button)button.disabled=false;setStatus("Tashkilot yuborilmadi. Internetni tekshirib, qayta urinib ko‘ring.",true);}
      return;
    }
    if(event.target?.id==="jobSeekerResumeForm"){
      event.preventDefault();event.stopImmediatePropagation();
      try{await saveResume(event);}
      catch(error){const button=resumeForm.querySelector('[type="submit"]');if(button)button.disabled=false;$("resumeSaveStatus").textContent="Rezyumeni saqlashda xatolik yuz berdi. Qayta urinib ko‘ring.";}
      return;
    }
    if(event.target?.id==="jobForm"){
      event.preventDefault();event.stopImmediatePropagation();
      try{await createJob(event);}
      catch(error){const button=form.querySelector('[type="submit"]');if(button)button.disabled=false;setStatus("Vakansiya joylanmadi. Internetni tekshirib, qayta urinib ko‘ring.",true);}
      return;
    }
    if(event.target?.id==="ilApplyForm"){
      event.preventDefault();event.stopImmediatePropagation();
      if(!selectedJob)return;
      const message=clean($("ilApplyMessage").value);
      const feedback=$("ilApplyFeedback");
      if(message.length<10||message.length>2000){
        feedback.hidden=false;feedback.textContent="Xabar 10–2000 belgidan iborat bo‘lishi kerak.";feedback.style.borderColor="rgba(255,100,124,.65)";updateApplyMessageState();return;
      }feedback.hidden=false;feedback.textContent="";feedback.style.borderColor="";
      const button=event.target.querySelector('[type="submit"]');button.disabled=true;
      const originalText=button.textContent;button.textContent="Yuborilmoqda…";
      try{
        const r=await data.applyJobPost(selectedJob.id,message);
        if(!r.ok){feedback.textContent=errorText(r);feedback.style.borderColor="rgba(255,100,124,.65)";return;}
        feedback.textContent="Arizangiz muvaffaqiyatli yuborildi. Holatini “Mening ish arizalarim” bo‘limidan kuzatishingiz mumkin.";
        feedback.style.borderColor="rgba(22,199,181,.35)";
        selectedJob=null;event.target.reset();updateApplyMessageState();
        // The database has accepted the application. Refresh failures must not
        // turn a successful submission into a misleading "failed" message.
        const refreshResults=await Promise.allSettled([loadMyApplications(),loadMyActivity(),loadMatches()]);
        if(refreshResults.some(result=>result.status==="rejected")){
          feedback.textContent+=" Ma’lumotlar ro‘yxatini yangilashda muammo bo‘ldi; “Ma’lumotlarni yangilash” tugmasini bosing.";
        }
      }catch(error){
        feedback.textContent="Ariza yuborishda vaqtinchalik xatolik yuz berdi. Internetni tekshirib, qayta urinib ko‘ring.";
        feedback.style.borderColor="rgba(255,100,124,.65)";
      }finally{
        button.textContent=originalText;updateApplyMessageState();
      }
    }
  },true);
  $("ilRefreshCareerData")?.addEventListener("click",async event=>{
    const button=event.currentTarget;button.disabled=true;button.textContent="Yangilanmoqda…";
    const results=await Promise.allSettled([loadJobs(),loadOwnedJobs(),loadMyApplications(),loadMyActivity(),loadMatches()]);
    const failed=results.filter(result=>result.status==="rejected").length;
    button.disabled=false;button.textContent="Ma’lumotlarni yangilash";
    if(failed)setCareerMode(activeMode);
    const status=$("careerNotice");
    if(status){
      status.textContent=failed
        ?failed+" ta ma’lumot bo‘limi yangilanmadi. Internetni tekshirib, qayta urinib ko‘ring."
        :"Career ma’lumotlari yangilandi.";
      status.style.borderColor=failed?"rgba(255,100,124,.65)":"rgba(22,199,181,.35)";
    }
  });
  $("ilApplyCancel").addEventListener("click",()=>{applicationPanel.hidden=true;selectedJob=null;$("ilApplyFeedback").hidden=true;$("ilApplyFeedback").textContent="";});
  const cabinetMode=new URLSearchParams(location.search).get("mode");
  setCareerMode(cabinetMode==="employer"||cabinetMode==="cabinet"?cabinetMode:"seeker");
  $("openEmployerOrg")?.addEventListener("click",()=>{setCareerMode("employer");const panel=$("employerOrgPanel");if(!panel)return;panel.hidden=false;panel.removeAttribute("aria-hidden");panel.style.display="";if(userId)loadOrganizations();panel.scrollIntoView({behavior:"smooth",block:"start"});});

  $("refreshMatches")?.addEventListener("click",loadMatches);
  const vacancyFilterIds=["jobSearch","jobLocationFilter","jobCategoryFilter","jobSalaryFilter","jobSort","jobFilter"];
  document.addEventListener("input",event=>{
    if(vacancyFilterIds.includes(event.target?.id)){event.stopImmediatePropagation();renderJobs();}
  },true);
  document.addEventListener("change",event=>{
    if(vacancyFilterIds.includes(event.target?.id)){event.stopImmediatePropagation();renderJobs();}
  },true);
  $("jobClearFilters")?.addEventListener("click",()=>{
    ["jobSearch","jobLocationFilter","jobCategoryFilter","jobFilter"].forEach(id=>{const field=$(id);if(field)field.value="";});
    if($("jobSalaryFilter"))$("jobSalaryFilter").value="0";
    if($("jobSort"))$("jobSort").value="newest";
    const advanced=document.querySelector(".career-advanced-filters");if(advanced)advanced.open=false;
    renderJobs();
  });

  async function renderSignedOutCareerPanels(){
    // Keep every cabinet panel populated with a clear sign-in state,
    // even when a visitor is not authenticated or Supabase is unavailable.
    await Promise.all([loadOrganizations(),loadOwnedJobs(),loadMyApplications(),loadMyActivity()]);
  }
  function lockResumeForGuest(){
    if(resumeForm)resumeForm.querySelectorAll("input,textarea,select,button").forEach(x=>x.disabled=true);
    if(matchBox)empty(matchBox,"Moslikni hisoblash uchun akkauntga kiring va rezyume yarating.");
  }
  async function start(){
    jobs=Array.isArray(jobs)?jobs:[];
    renderJobs();

    if(!auth||!data){
      userId=null;
      setStatus("Backend modullari yuklanmagan. Ochiq vakansiyalar va kabinet bo‘limlari ko‘rsatilmoqda.",true);
      await renderSignedOutCareerPanels();
      lockResumeForGuest();
      return;
    }
    let configured;
    try{
      configured=auth.getStatus()?.configured?{ok:true}:auth.configure(window.IDEALAB_CONFIG,window.supabase);
    }catch(error){configured={ok:false};}
    if(!configured?.ok){
      userId=null;
      setStatus("Supabase ulanmagan. Ochiq vakansiyalar ko‘rsatilmoqda; kabinet amallari uchun server ulanishi kerak.",true);
      await renderSignedOutCareerPanels();
      lockResumeForGuest();
      return;
    }
    try{
      const session=await auth.getSession();
      userId=session?.ok?session.data?.session?.user?.id||null:null;
    }catch(error){
      userId=null;
      setStatus("Akkaunt holatini tekshirib bo‘lmadi. Ochiq vakansiyalar ko‘rsatilmoqda.",true);
    }

    // Public vacancy loading and each cabinet panel are independent.
    await loadJobs();
    await renderSignedOutCareerPanels();
    if(userId){
      await loadResume();
      await loadMatches();
      await loadModeration();
    }else{
      lockResumeForGuest();
    }
  }
  start().catch(()=>setStatus("Karyera markazini yuklashda xatolik yuz berdi.",true));
})();
