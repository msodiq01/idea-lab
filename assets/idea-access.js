/* IDEA LAB — authenticated section gate
 * Public landing page stays open; all internal modules require a verified Supabase session.
 */
(()=>{
 "use strict";
 const page=(location.pathname.split("/").pop()||"index.html").toLowerCase();
 if(page==="index.html"||page==="auth.html"||page==="education.html")return;
 if(window.__IDEALAB_ACCESS_GATE__)return;
 window.__IDEALAB_ACCESS_GATE__=true;
 document.documentElement.style.visibility="hidden";
 const load=(src)=>new Promise((resolve,reject)=>{
  const existing=[...document.scripts].find(s=>s.src&&new URL(s.src,location.href).pathname===new URL(src,location.href).pathname);
  if(existing){if(existing.dataset.loaded==="1")return resolve();existing.addEventListener("load",resolve,{once:true});existing.addEventListener("error",reject,{once:true});return}
  const script=document.createElement("script");script.src=src;script.async=false;
  script.onload=()=>{script.dataset.loaded="1";resolve()};script.onerror=reject;document.head.appendChild(script);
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
   const configured=Boolean(auth&&auth.configure(window.IDEALAB_CONFIG,window.supabase).ok);
   if(!configured){goToAuth();return}
   const result=await auth.getSession();
   const session=result&&result.ok&&result.data&&result.data.session;
   if(!session||!session.user||!session.user.id){goToAuth();return}
   const client=auth.getClient();
   const profileCheck=await client.from("profiles").select("status").eq("id",session.user.id).maybeSingle();
   if(profileCheck.error||!profileCheck.data){await auth.signOut();location.replace("auth.html?reason=account-check-failed");return}
   if(profileCheck.data.status!=="active"){
    const reason=profileCheck.data.status==="suspended"?"account-suspended":"account-pending";
    await auth.signOut();location.replace("auth.html?reason="+reason);return;
   }
   document.documentElement.style.visibility="";
   window.dispatchEvent(new CustomEvent("ideaLab:authenticated",{detail:{userId:session.user.id}}));
  }catch(_){goToAuth()}
 })();
})();
