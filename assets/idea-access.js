/* IDEA LAB — authenticated section gate
 * Public landing pages stay open; internal modules require a verified Supabase session.
 * Profile metadata is non-authoritative and must not be used as an account-status gate.
 */
(()=>{
 "use strict";
 const page=(location.pathname.split("/").pop()||"index.html").toLowerCase();
 if(page==="index.html"||page==="auth.html"||page==="education.html")return;
 if(window.__IDEALAB_ACCESS_GATE__)return;
 window.__IDEALAB_ACCESS_GATE__=true;
 document.documentElement.style.visibility="hidden";
 const load=(src)=>new Promise((resolve,reject)=>{
  const script=document.createElement("script");
  script.src=src;script.async=false;
  script.onload=resolve;script.onerror=reject;
  document.head.appendChild(script);
 });
 const goToAuth=()=>{
  const next=location.pathname+location.search+location.hash;
  location.replace("auth.html?next="+encodeURIComponent(next));
 };
 (async()=>{
  try{
   if(!window.supabase||typeof window.supabase.createClient!=="function"){
    await load("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.min.js");
   }
   if(!window.IDEALAB_CONFIG)await load("assets/idea-config.js");
   if(!window.IDEALAB_AUTH)await load("assets/idea-auth.js");
   const auth=window.IDEALAB_AUTH;
   const alreadyConfigured=Boolean(auth&&auth.getStatus&&auth.getStatus().configured);
   const configured=alreadyConfigured||Boolean(auth&&auth.configure(window.IDEALAB_CONFIG,window.supabase).ok);
   if(!configured){goToAuth();return}
   const result=await auth.getSession();
   const session=result&&result.ok&&result.data&&result.data.session;
   if(!session||!session.user||!session.user.id){goToAuth();return}
   document.documentElement.style.visibility="";
   window.dispatchEvent(new CustomEvent("ideaLab:authenticated",{detail:{userId:session.user.id}}));
  }catch(_){
   document.documentElement.style.visibility="";
   const notice=document.createElement("div");
   notice.setAttribute("role","alert");
   notice.textContent="Akkauntni tekshirishda xatolik yuz berdi. Sahifani yangilang yoki qayta kiring.";
   notice.style.cssText="margin:16px;padding:12px;border:1px solid #b45309;border-radius:10px;color:inherit";
   document.body.prepend(notice);
  }
 })();
})();
