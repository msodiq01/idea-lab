/* IDEA LAB — compact, grouped platform navigation */
(()=>{
 "use strict";
 if(document.getElementById("il-global")) return;
 const primary=[["Core","core.html"],["Bosh sahifa","index.html"],["Loyihalar","projects.html"],["Global bozor","marketplace.html"],["Jamoalar","teams.html"],["Ish va karyera","career.html"],["Ta’lim va ilm-fan","education.html"],["Qidiruv","search.html"]];
 const groups=[
  ["Kabinet va boshqaruv",[["Shaxsiy kabinet","profile.html"],["Boshqaruv paneli","dashboard.html"],["Arizalar markazi","applications.html"],["Bildirishnomalar","notifications.html"],["Faoliyatlar tarixi","activity.html"],["Tashkilotlar","organizations.html"],["Boshqaruv markazi","management.html"],["Moliya markazi","finance.html"],["IDEA COIN hamyoni","wallet.html"],["Analitika va hisobotlar","analytics.html"],["Rollar va ruxsatlar","access.html"],["Ma’lumotlar zaxirasi","backup.html"],["Mening to‘plamim","collection.html"]]],
  ["G‘oya va loyihalar",[["Kelajak loyihalari","portfolio.html"],["Loyiha xarajatlari","project-expenses.html"],["Tadbirlar","events.html"],["Yo‘l xaritasi","roadmap.html"]]],
  ["Bozor va hamkorlik",[["Talab va taklif","exchange.html"],["Takliflar markazi","offers.html"],["Investorlar","investors.html"],["Mening investitsiyalarim","investor-portfolio.html"]]],
  ["Jamoa va karyera",[["Jamoa vakansiyalari","teams.html#career-section"],["Mutaxassislar","specialists.html"]]],
  ["Resurslar va ta’minot",[["Resurslar reyestri","resources.html"],["Resurs buyurtmalari","resource-orders.html"],["Resurschilar katalogi","suppliers.html"],["Hujjatlar markazi","supplier-verification.html"],]],
  ["Platforma",[["Platforma haqida","about.html"]]]
 ];
 const current=location.pathname.split("/").pop()||"index.html";
 // Education is a standalone product area: keep its own navigation and workspace.
 // Preserve the education access gate, but never inject the global IDEA LAB menu.
 if(document.body.dataset.module==="education"){
  const educationGate=document.createElement("script");
  educationGate.src="assets/idea-access.js?v=20261209-auth-gate-2";
  educationGate.defer=true;
  document.head.appendChild(educationGate);
  return;
 }
 // Authentication has its own focused header; do not inject the full application shell there.
 if(["auth.html","admin.html","admin-login.html","supplier-reviewer.html","supplier-verification-admin.html"].includes(current)) return;
 const isCurrent=url=>url.split("#")[0]===current;
 const link=(name,url)=>'<a href="'+url+'" '+(isCurrent(url)?'aria-current="page"':'')+'>'+name+'</a>';
 const skip=document.createElement("a");skip.className="il-skip-link";skip.href="#il-main-content";skip.textContent="Asosiy kontentga o‘tish";document.body.insertBefore(skip,document.body.firstChild);
 const root=document.createElement("header");root.id="il-global";root.setAttribute("aria-label","IDEA LAB asosiy navigatsiyasi");
 root.innerHTML='<div class="il-top"><a class="il-brand" href="index.html" aria-label="IDEA LAB bosh sahifasi"><img src="assets/idea-lab-logo.svg" alt="IDEA LAB"></a><nav class="il-links" aria-label="Asosiy yo‘nalishlar">'+primary.map(([n,u])=>link(n,u)).join("")+'</nav><div class="il-actions"><a class="il-quick-action" href="index.html#create-project">+ Yangi loyiha</a><details class="il-all-menu"><summary aria-label="Barcha bo‘limlarni ochish">Barcha bo‘limlar</summary><div class="il-menu-panel" aria-label="Bo‘limlar katalogi">'+groups.map(([h,items])=>'<section class="il-menu-group"><strong>'+h+'</strong>'+items.map(([n,u])=>link(n,u)).join("")+'</section>').join("")+'</div></details><span class="il-status" id="il-system-status" data-state="demo" role="status" aria-live="polite"><i class="il-dot" aria-hidden="true"></i><span class="il-status-label">Demo rejim</span></span><a class="il-profile-link" id="il-profile-link" href="profile.html" aria-label="Shaxsiy kabinet"><span class="il-profile-avatar" id="il-profile-avatar" aria-hidden="true">IL</span><span class="il-profile-name" id="il-profile-name">Kabinet</span></a></div></div>';
 const main=document.querySelector("main")||document.querySelector(".container, .wrap, .d-wrap, .oc-wrap");if(main&&!main.id)main.id="il-main-content";document.body.insertBefore(root,skip.nextSibling);
 if(current!=="index.html"){const bar=document.createElement("div");bar.className="il-page-tools";bar.innerHTML='<a class="il-back-link" href="index.html"><span aria-hidden="true">←</span> Bosh sahifa</a><span class="il-page-context">IDEA LAB bo‘limi</span>';const content=document.querySelector("main")||document.querySelector(".container, .wrap, .d-wrap, .oc-wrap");if(content&&content.parentNode)content.parentNode.insertBefore(bar,content);else root.insertAdjacentElement("afterend",bar);const back=bar.querySelector(".il-back-link");back.addEventListener("click",event=>{let sameSiteReferrer=false;try{sameSiteReferrer=!!document.referrer&&new URL(document.referrer).origin===location.origin}catch(_){}if(history.length>1&&sameSiteReferrer){event.preventDefault();history.back()}})}
 const profileLink=root.querySelector("#il-profile-link"),avatar=root.querySelector("#il-profile-avatar"),nameNode=root.querySelector("#il-profile-name");
 const renderProfile=()=>{let profile=null;try{profile=JSON.parse(localStorage.getItem("userProfile")||"null")}catch(_){}const name=profile&&typeof profile.fullName==="string"?profile.fullName.trim():"";const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(v=>v[0].toLocaleUpperCase("uz-UZ")).join("")||"IL";const photo=profile&&typeof profile.avatarData==="string"&&/^data:image\/(jpeg|png|webp);base64,/i.test(profile.avatarData)?profile.avatarData:"";avatar.replaceChildren();if(photo){const img=document.createElement("img");img.src=photo;img.alt="";img.width=36;img.height=36;avatar.appendChild(img)}else avatar.textContent=initials;nameNode.textContent=name||"Kabinet";profileLink.setAttribute("aria-label",name?"Shaxsiy kabinet: "+name:"Shaxsiy kabinet");profileLink.title=name||"Shaxsiy kabinet"};
 renderProfile();window.addEventListener("storage",event=>{if(event.key==="userProfile")renderProfile()});window.addEventListener("ideaLab:profile-updated",renderProfile);
 // Require a valid Supabase session before showing any internal module.
 const accessGate=document.createElement("script");accessGate.src="assets/idea-access.js?v=20261209-auth-gate-2";accessGate.defer=true;document.head.appendChild(accessGate);
 const systemStatus=root.querySelector("#il-system-status");
 const renderSystemStatus=()=>{const auth=window.IDEALAB_AUTH;let configured=false;try{configured=Boolean(auth&&typeof auth.getStatus==="function"&&auth.getStatus().configured)}catch(_){}const page=String(window.location.pathname||"").split("/").pop();const educationCabinet=page==="teacher-cabinet.html"||page==="student-cabinet.html";systemStatus.dataset.state=configured?"partial":"demo";systemStatus.querySelector(".il-status-label").textContent=configured?(educationCabinet?"Ta’lim serveri ulangan":"Server ulangan · ayrim bo‘limlar demo"):"Demo rejim";systemStatus.title=configured?(educationCabinet?"Ta’lim kabinetidagi profil va dars ma’lumotlari server orqali ishlaydi. Boshqa platforma modullarining ayrimlari hali demo.":"Supabase ulanishi sozlangan. Barcha modullar hali serverga ko‘chirilmagan."):"Bu sahifada server ulanishi tasdiqlanmadi; demo ma’lumotlar brauzerda saqlanishi mumkin."};
 renderSystemStatus();
 window.addEventListener("ideaLab:auth-configured",renderSystemStatus);
 document.querySelectorAll("body > header.navbar, body > header.header").forEach(n=>n.classList.add("il-legacy-nav-shell"));document.querySelectorAll("body > nav, body nav.nav-links, body nav.nav").forEach(n=>{if(!root.contains(n))n.remove()});
 const menu=root.querySelector(".il-all-menu");if(menu){const summary=menu.querySelector("summary");document.addEventListener("click",event=>{if(menu.open&&!menu.contains(event.target))menu.open=false});menu.addEventListener("click",event=>{if(event.target.closest("a"))menu.open=false});document.addEventListener("keydown",event=>{if(event.key==="Escape"&&menu.open){menu.open=false;summary.focus()}})}
 // Global Support launcher is shared by every page using the platform shell.
 const supportWidget=document.createElement("script");
 supportWidget.src="assets/idea-support.js?v=20261203-support-2";
 supportWidget.defer=true;
 document.head.appendChild(supportWidget);

})();