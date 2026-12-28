import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";

const cors = {
  "Access-Control-Allow-Origin": "https://ideallab.uz",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const out = (body: unknown, status=200) => new Response(JSON.stringify(body), {status,headers:cors});

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok",{headers:cors});
  if (req.method !== "POST") return out({error:"Method not allowed"},405);
  const url=Deno.env.get("SUPABASE_URL"), key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key) return out({error:"Server configuration error"},500);
  const bearer=req.headers.get("Authorization")||"";
  const token=bearer.startsWith("Bearer ")?bearer.slice(7):"";
  if(!token) return out({error:"Kirish talab qilinadi"},401);
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authErr}=await db.auth.getUser(token);
  if(authErr||!auth?.user) return out({error:"Sessiya yaroqsiz"},401);
  let body:Record<string,unknown>;
  try{body=await req.json()}catch{return out({error:"JSON noto‘g‘ri"},400)}
  if(body.action==="claim_super_admin"){
    const verified=Boolean(auth.user.email_confirmed_at);
    const normalizedEmail=String(auth.user.email||"").trim().toLowerCase();
    const allowlisted=normalizedEmail==="muhammadsodiqabdymajitov81@gmail.com";
    if(!verified||!allowlisted) return out({ok:true,is_super_admin:false});
    const {error:grantErr}=await db.from("user_roles").upsert([
      {user_id:auth.user.id,role:"admin"},
      {user_id:auth.user.id,role:"super_admin"}
    ],{onConflict:"user_id,role",ignoreDuplicates:true});
    if(grantErr) return out({error:"Super Admin vakolatini xavfsiz faollashtirib bo‘lmadi."},500);
    return out({ok:true,is_super_admin:true,requires_second_factor:true});
  }
  const email=String(auth.user.email||"").trim().toLowerCase();
  const isDesignated=email==="muhammadsodiqabdymajitov81@gmail.com";
  const anonKey=Deno.env.get("SUPABASE_ANON_KEY");
  const securityError=(message:string,status=400)=>out({error:message},status);
  const deriveHash=async(password:string,salt:string)=>{
    const enc=new TextEncoder();
    const key=await crypto.subtle.importKey("raw",enc.encode(password),"PBKDF2",false,["deriveBits"]);
    const bits=await crypto.subtle.deriveBits({name:"PBKDF2",salt:enc.encode(salt),iterations:210000,hash:"SHA-256"},key,256);
    return [...new Uint8Array(bits)].map(x=>x.toString(16).padStart(2,"0")).join("");
  };
  const sessionIdFromToken=(jwt:string)=>{try{const part=jwt.split(".")[1];const normalized=part.replace(/-/g,"+").replace(/_/g,"/");return String(JSON.parse(atob(normalized)).session_id||"");}catch{return "";}};
  const currentSessionId=sessionIdFromToken(token);
  const constantEqual=(a:string,b:string)=>{
    if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;
  };
  const getAdminRoles=async()=>{
    const {data:roles,error}=await db.from("user_roles").select("role").eq("user_id",auth.user.id).in("role",["admin","super_admin"]);
    return {roles:roles||[],error};
  };
  if(body.action==="admin_gate_role"){
    const {roles,error}=await getAdminRoles();
    if(error)return out({error:"Admin vakolati tekshirilmadi."},500);
    return out({ok:true,is_admin:roles.length>0,is_super_admin:roles.some((r:any)=>r.role==="super_admin")});
  }
  if(body.action==="admin_2fa_start"){
    const {roles,error:rolesError}=await getAdminRoles();
    if(rolesError||!roles.length||!auth.user.email_confirmed_at)return securityError("Tasdiqlangan administrator akkaunti talab qilinadi.",403);
    if(!anonKey)return out({error:"Email OTP xizmati sozlanmagan."},500);
    const {data:previous}=await db.from("super_admin_otp_challenges").select("created_at,consumed_at").eq("user_id",auth.user.id).maybeSingle();
    if(previous?.created_at&&Date.now()-new Date(previous.created_at).getTime()<60000)
      return out({error:"Yangi kod yuborishdan oldin 60 soniya kuting.",retry_after:Math.ceil(60-(Date.now()-new Date(previous.created_at).getTime())/1000)},429);
    const mailer=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {error:sendErr}=await mailer.auth.signInWithOtp({email:auth.user.email!,options:{shouldCreateUser:false}});
    if(sendErr)return out({error:"Gmail kodi yuborilmadi. Email OTP shabloni va SMTP sozlamasini tekshiring."},502);
    const {error:saveErr}=await db.from("super_admin_otp_challenges").upsert({user_id:auth.user.id,created_at:new Date().toISOString(),consumed_at:null,otp_verified_at:null,attempts:0},{onConflict:"user_id"});
    if(saveErr)return out({error:"Tasdiqlash so‘rovi saqlanmadi."},500);
    const {data:securitySettings,error:settingsError}=await db.from("super_admin_security").select("password_hash").eq("id",true).maybeSingle();
    if(settingsError)return out({error:"Admin paroli holatini tekshirib bo‘lmadi."},500);
    return out({ok:true,expires_in:60,resend_after:60,email:auth.user.email,password_configured:Boolean(securitySettings?.password_hash)});
  }
  if(body.action==="admin_2fa_verify"){
    const {roles,error:rolesError}=await getAdminRoles();
    if(rolesError||!roles.length||!auth.user.email_confirmed_at||!anonKey)return securityError("Administrator tasdiqlanmadi.",403);
    const code=String(body.code||"").trim();
    const password=String(body.shared_password||"");
    if(code.length!==6||[...code].some(ch=>ch<"0"||ch>"9"))return securityError("Gmail orqali kelgan 6 xonali kodni kiriting.");
    const {data:challenge}=await db.from("super_admin_otp_challenges").select("created_at,consumed_at,attempts").eq("user_id",auth.user.id).maybeSingle();
    if(!challenge||challenge.consumed_at||Date.now()-new Date(challenge.created_at).getTime()>60000)
      return securityError("Kodning 60 soniyalik muddati tugagan. Yangi kod so‘rang.",410);
    if(Number(challenge.attempts||0)>=5)return securityError("Kod 5 marta noto‘g‘ri kiritildi. Yangi kod so‘rang.",429);
    const mailer=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:verified,error:verifyErr}=await mailer.auth.verifyOtp({email:auth.user.email!,token:code,type:"email"});
    if(verifyErr||!verified.user||verified.user.id!==auth.user.id){
      await db.from("super_admin_otp_challenges").update({attempts:Number(challenge.attempts||0)+1}).eq("user_id",auth.user.id);
      return securityError("Kod noto‘g‘ri yoki yaroqsiz.",401);
    }
    await db.from("super_admin_otp_challenges").update({consumed_at:new Date().toISOString(),otp_verified_at:new Date().toISOString()}).eq("user_id",auth.user.id);
    const {data:settings,error:settingsErr}=await db.from("super_admin_security").select("password_salt,password_hash").eq("id",true).maybeSingle();
    if(settingsErr)return out({error:"Xavfsizlik sozlamalarini o‘qib bo‘lmadi."},500);
    if(!verified.session?.access_token||!verified.session?.refresh_token)return securityError("Gmail tasdiqlash sessiyasi qaytmadi. Yangi kod so‘rang.",502);
    const session={access_token:verified.session.access_token,refresh_token:verified.session.refresh_token};
    const verifiedSessionId=sessionIdFromToken(verified.session.access_token);
    if(!settings?.password_hash)return out({ok:true,needs_password_setup:true,session});
    if(!password)return securityError("Umumiy admin parolini kiriting.");
    const calculated=await deriveHash(password,settings.password_salt);
    if(!constantEqual(calculated,settings.password_hash))return securityError("Umumiy admin paroli noto‘g‘ri.",401);
    const expires=new Date(Date.now()+8*60*60*1000).toISOString();
    const {error:grantErr}=await db.from("super_admin_access").upsert({user_id:auth.user.id,session_id:verifiedSessionId,verified_at:new Date().toISOString(),expires_at:expires},{onConflict:"user_id"});
    if(grantErr)return out({error:"Xavfsiz kirish sessiyasi yaratilmadi."},500);
    return out({ok:true,session,expires_at:expires,is_super_admin:roles.some((r:any)=>r.role==="super_admin")});
  }
  if(body.action==="admin_2fa_set_password"){
    const {roles,error:rolesError}=await getAdminRoles();
    if(rolesError||!roles.length||!isDesignated)return securityError("Umumiy admin parolini faqat belgilangan Super Admin o‘rnatishi mumkin.",403);
    const password=String(body.shared_password||"");
    if(password.length<12||password.length>128)return securityError("Umumiy admin paroli 12–128 belgidan iborat bo‘lsin.");
    const {data:challenge}=await db.from("super_admin_otp_challenges").select("otp_verified_at").eq("user_id",auth.user.id).maybeSingle();
    if(!challenge?.otp_verified_at||Date.now()-new Date(challenge.otp_verified_at).getTime()>300000)
      return securityError("Avval Gmail kodini tasdiqlang. Tasdiq 5 daqiqa amal qiladi.",403);
    const salt=crypto.randomUUID()+crypto.randomUUID();
    const hash=await deriveHash(password,salt);
    const {error:saveErr}=await db.from("super_admin_security").upsert({id:true,password_salt:salt,password_hash:hash,updated_at:new Date().toISOString()},{onConflict:"id"});
    if(saveErr)return out({error:"Admin parolini xavfsiz saqlab bo‘lmadi."},500);
    const expires=new Date(Date.now()+8*60*60*1000).toISOString();
    const {error:grantErr}=await db.from("super_admin_access").upsert({user_id:auth.user.id,session_id:currentSessionId,verified_at:new Date().toISOString(),expires_at:expires},{onConflict:"user_id"});
    if(grantErr)return out({error:"Super Admin sessiyasi yaratilmadi."},500);
    return out({ok:true,expires_at:expires,is_super_admin:roles.some((r:any)=>r.role==="super_admin")});
  }
  const {data:role,error:roleErr}=await db.from("user_roles").select("role")
    .eq("user_id",auth.user.id).in("role",["admin","super_admin"]).order("role",{ascending:false}).limit(1).maybeSingle();
  if(roleErr||!role) return out({error:"Admin ruxsati talab qilinadi"},403);
  if(role.role==="super_admin"||role.role==="admin"){
    const {data:access}=await db.from("super_admin_access").select("expires_at,session_id").eq("user_id",auth.user.id).maybeSingle();
    if(!currentSessionId||!access?.expires_at||access.session_id!==currentSessionId||new Date(access.expires_at).getTime()<=Date.now())
      return out({error:"Super Admin uchun ikki bosqichli tasdiqlash talab qilinadi."},403);
  }

  if(!anonKey) return out({error:"Server configuration error"},500);
  const userDb=createClient(url,anonKey,{global:{headers:{Authorization:bearer}},auth:{persistSession:false,autoRefreshToken:false}});
  const count = async (query: any) => {
    const {count,error}=await query;
    if(error) throw error;
    return count ?? 0;
  };
  try{
    if(body.action==="overview"){
      const [users,tickets,openTickets,messages,posts,applications,projects,organizations] = await Promise.all([
        count(db.from("profiles").select("id",{count:"exact",head:true})),
        count(db.from("idea_support_tickets").select("id",{count:"exact",head:true})),
        count(db.from("idea_support_tickets").select("id",{count:"exact",head:true}).neq("status","closed")),
        count(db.from("idea_support_messages").select("id",{count:"exact",head:true})),
        count(db.schema("idea_app").from("job_posts").select("id",{count:"exact",head:true})),
        count(db.schema("idea_app").from("job_applications").select("id",{count:"exact",head:true})),
        count(db.from("ilab_projects").select("id",{count:"exact",head:true})),
        count(db.schema("idea_app").from("organizations").select("id",{count:"exact",head:true}))
      ]);
      return out({ok:true,admin:{id:auth.user.id,email:auth.user.email},stats:{users,tickets,openTickets,messages,vacancies:posts,jobApplications:applications,projects,organizations}});
    }
    if(body.action==="moderate_job"){
      const jobId=String(body.job_id||"");
      const decision=String(body.decision||"");
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(jobId))
        return out({error:"Vakansiya ID noto‘g‘ri"},400);
      const transitions:Record<string,{from:string,to:string}> = {
        approve:{from:"pending_review",to:"published"},
        reject:{from:"pending_review",to:"rejected"},
        close:{from:"published",to:"closed"}
      };
      const transition=transitions[decision];
      if(!transition) return out({error:"Noma’lum moderatsiya amali"},400);
      const {data:job,error:jobErr}=await db.schema("idea_app").from("job_posts")
        .select("id,title,status,organization_id,created_by").eq("id",jobId).maybeSingle();
      if(jobErr) throw jobErr;
      if(!job) return out({error:"Vakansiya topilmadi"},404);
      if(job.status!==transition.from)
        return out({error:"Vakansiya holati o‘zgargan. Ro‘yxatni yangilang."},409);
      const changes:Record<string,unknown>={status:transition.to,updated_at:new Date().toISOString()};
      if(decision==="approve") changes.published_at=new Date().toISOString();
      const {data:updated,error:updateErr}=await userDb.schema("idea_app").from("job_posts")
        .update(changes).eq("id",jobId).eq("status",transition.from)
        .select("id,title,status,published_at,updated_at").maybeSingle();
      if(updateErr) return out({error:"Amal bajarilmadi: admin RLS yoki moderatsiya qoidasi ruxsat bermadi."},403);
      if(!updated) return out({error:"Vakansiya boshqa jarayonda yangilangan. Ro‘yxatni qayta yuklang."},409);
      const auditAction=decision==="approve"?"vacancy_approved":decision==="reject"?"vacancy_rejected":"vacancy_closed";
      const {error:auditErr}=await db.from("audit_logs").insert({
        actor_user_id:auth.user.id,action:auditAction,entity_type:"job_post",entity_id:jobId,
        details:{title:job.title,previous_status:transition.from,new_status:transition.to}
      });
      if(auditErr) return out({ok:true,job:updated,warning:"Vakansiya yangilandi, ammo audit yozuvi saqlanmadi."});
      return out({ok:true,job:updated});
    }
    if(body.action==="moderate_organization"){
      const organizationId=String(body.organization_id||"");
      const decision=String(body.decision||"");
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId))
        return out({error:"Tashkilot ID noto‘g‘ri"},400);
      const transitions:Record<string,{from:string,to:string}> = {
        approve:{from:"pending_review",to:"active"},
        reject:{from:"pending_review",to:"rejected"},
        archive:{from:"active",to:"archived"}
      };
      const transition=transitions[decision];
      if(!transition) return out({error:"Noma’lum tashkilot amali"},400);
      const {data:organization,error:orgErr}=await db.schema("idea_app").from("organizations")
        .select("id,name,status,visibility,owner_id").eq("id",organizationId).maybeSingle();
      if(orgErr) throw orgErr;
      if(!organization) return out({error:"Tashkilot topilmadi"},404);
      if(organization.status!==transition.from)
        return out({error:"Tashkilot holati o‘zgargan. Ro‘yxatni yangilang."},409);
      const changes:Record<string,unknown>={status:transition.to,updated_at:new Date().toISOString()};
      if(decision==="approve"){changes.visibility="public";}
      if(decision==="reject"||decision==="archive"){changes.visibility="private";}
      const {data:updated,error:updateErr}=await userDb.schema("idea_app").from("organizations")
        .update(changes).eq("id",organizationId).eq("status",transition.from)
        .select("id,name,status,visibility,updated_at").maybeSingle();
      if(updateErr) return out({error:"Amal bajarilmadi: admin RLS yoki tashkilotni faollashtirish qoidasi ruxsat bermadi."},403);
      if(!updated) return out({error:"Tashkilot boshqa jarayonda yangilangan. Ro‘yxatni qayta yuklang."},409);
      const auditAction=decision==="approve"?"organization_approved":decision==="reject"?"organization_rejected":"organization_archived";
      const {error:auditErr}=await db.from("audit_logs").insert({
        actor_user_id:auth.user.id,action:auditAction,entity_type:"organization",entity_id:organizationId,
        details:{name:organization.name,previous_status:transition.from,new_status:transition.to,
          previous_visibility:organization.visibility,new_visibility:changes.visibility}
      });
      if(auditErr) return out({ok:true,organization:updated,warning:"Tashkilot yangilandi, ammo audit yozuvi saqlanmadi."});
      return out({ok:true,organization:updated});
    }
    if(body.action==="moderate_user"){
      const targetId=String(body.user_id||"");
      const decision=String(body.decision||"");
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId))
        return out({error:"Foydalanuvchi ID noto‘g‘ri"},400);
      if(targetId===auth.user.id) return out({error:"O‘z akkauntingizni to‘xtatish mumkin emas."},403);
      if(decision!=="suspend"&&decision!=="reactivate") return out({error:"Noma’lum akkaunt amali"},400);
      const {data:target,error:targetErr}=await db.from("profiles")
        .select("id,full_name,status").eq("id",targetId).maybeSingle();
      if(targetErr) throw targetErr;
      if(!target) return out({error:"Foydalanuvchi profili topilmadi."},404);
      const {data:targetRoles,error:targetRolesErr}=await db.from("user_roles")
        .select("role").eq("user_id",targetId);
      if(targetRolesErr) throw targetRolesErr;
      if((targetRoles||[]).some((r:any)=>r.role==="admin"))
        return out({error:"Admin akkauntini bu oynadan to‘xtatish mumkin emas."},403);
      const expected=decision==="suspend"?"active":"suspended";
      const next=decision==="suspend"?"suspended":"active";
      if(target.status!==expected)
        return out({error:"Akkaunt holati o‘zgargan. Ro‘yxatni yangilang."},409);
      const banDuration=decision==="suspend"?"876000h":"none";
      const {error:authUpdateErr}=await db.auth.admin.updateUserById(targetId,{ban_duration:banDuration});
      if(authUpdateErr) return out({error:"Auth xizmati akkaunt holatini yangilay olmadi."},502);
      const {data:updated,error:updateErr}=await db.from("profiles").update({status:next})
        .eq("id",targetId).eq("status",expected).select("id,full_name,status,updated_at").maybeSingle();
      if(updateErr||!updated){
        await db.auth.admin.updateUserById(targetId,{ban_duration:decision==="suspend"?"none":"876000h"});
        if(updateErr) throw updateErr;
        return out({error:"Profil boshqa jarayonda yangilangan. Auth holati qaytarildi."},409);
      }
      const {error:auditErr}=await db.from("audit_logs").insert({
        actor_user_id:auth.user.id,action:decision==="suspend"?"user_suspended":"user_reactivated",
        entity_type:"profile",entity_id:targetId,
        details:{full_name:target.full_name,previous_status:expected,new_status:next}
      });
      if(auditErr) return out({ok:true,user:updated,warning:"Akkaunt holati yangilandi, ammo audit qaydi saqlanmadi."});
      return out({ok:true,user:updated});
    }
    if(body.action==="admin_list_audit"){
      const {data:logs,error:logsErr}=await db.from("audit_logs")
        .select("id,actor_user_id,action,entity_type,entity_id,details,created_at")
        .order("created_at",{ascending:false}).limit(100);
      if(logsErr) throw logsErr;
      const actorIds=[...new Set((logs||[]).map((x:any)=>x.actor_user_id).filter(Boolean))];
      const {data:actors,error:actorsErr}=actorIds.length
        ? await db.from("profiles").select("id,full_name").in("id",actorIds)
        : {data:[],error:null};
      if(actorsErr) throw actorsErr;
      const actorMap=new Map((actors||[]).map((x:any)=>[x.id,x.full_name||"Admin"]));
      return out({ok:true,logs:(logs||[]).map((x:any)=>({
        id:x.id,actor_user_id:x.actor_user_id,actor_name:actorMap.get(x.actor_user_id)||"Tizim yoki noma’lum",
        action:x.action,entity_type:x.entity_type,entity_id:x.entity_id,
        details:x.details&&typeof x.details==="object"?x.details:{},created_at:x.created_at
      }))});
    }
    if(body.action==="admin_list_notifications"){
      const [profiles,jobs,orgs,tickets,audit] = await Promise.all([
        db.from("profiles").select("id,full_name,created_at").order("created_at",{ascending:false}).limit(8),
        db.schema("idea_app").from("job_posts").select("id,title,created_at").eq("status","pending_review").order("created_at",{ascending:false}).limit(12),
        db.schema("idea_app").from("organizations").select("id,name,created_at").eq("status","pending_review").order("created_at",{ascending:false}).limit(12),
        db.from("idea_support_tickets").select("id,subject,status,last_message_at,created_at").neq("status","closed").order("last_message_at",{ascending:false}).limit(12),
        db.from("audit_logs").select("id,action,entity_type,entity_id,details,created_at").order("created_at",{ascending:false}).limit(15)
      ]);
      for(const r of [profiles,jobs,orgs,tickets,audit]) if(r.error) throw r.error;
      const notifications:any[]=[];
      for(const p of profiles.data||[]) notifications.push({id:"user:"+p.id,kind:"user",category:"Yangi profil",title:"Yangi foydalanuvchi ro‘yxatdan o‘tdi",description:p.full_name||"Ism kiritilmagan",created_at:p.created_at,target:"users"});
      for(const j of jobs.data||[]) notifications.push({id:"job:"+j.id,kind:"job",category:"Vakansiya moderatsiyasi",title:"Tasdiqlash kutilayotgan vakansiya",description:j.title||"Vakansiya",created_at:j.created_at,target:"career"});
      for(const o of orgs.data||[]) notifications.push({id:"org:"+o.id,kind:"organization",category:"Tashkilot moderatsiyasi",title:"Ko‘rib chiqilishi kerak bo‘lgan tashkilot",description:o.name||"Tashkilot",created_at:o.created_at,target:"career"});
      for(const t of tickets.data||[]) notifications.push({id:"ticket:"+t.id,kind:"support",category:"Support",title:t.subject||"Support murojaati",description:"Holat: "+t.status,created_at:t.last_message_at||t.created_at,target:"support"});
      const auditLabels:Record<string,string>={user_suspended:"Foydalanuvchi vaqtincha to‘xtatildi",user_reactivated:"Foydalanuvchi qayta faollashtirildi",vacancy_approved:"Vakansiya tasdiqlandi",vacancy_rejected:"Vakansiya rad etildi",vacancy_closed:"Vakansiya yopildi",organization_approved:"Tashkilot faollashtirildi",organization_rejected:"Tashkilot rad etildi",organization_archived:"Tashkilot arxivlandi"};
      for(const a of audit.data||[]) notifications.push({id:"audit:"+a.id,kind:"audit",category:"Tizim hodisasi",title:auditLabels[a.action]||a.action,description:a.details?.title||a.details?.name||a.details?.full_name||a.entity_type||"",created_at:a.created_at,target:"security"});
      notifications.sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
      return out({ok:true,counts:{users:(profiles.data||[]).length,jobs:(jobs.data||[]).length,organizations:(orgs.data||[]).length,tickets:(tickets.data||[]).length},notifications:notifications.slice(0,50)});
    }
    if(body.action==="admin_list_users"){
      const {data:profiles,error}=await db.from("profiles")
        .select("id,full_name,phone,status,created_at").order("created_at",{ascending:false}).limit(100);
      if(error) throw error;
      const ids=(profiles||[]).map((p:any)=>p.id);
      const {data:roles,error:rolesErr}=ids.length
        ? await db.from("user_roles").select("user_id,role").in("user_id",ids)
        : {data:[],error:null};
      if(rolesErr) throw rolesErr;
      const byUser=new Map<string,string[]>();
      for(const r of roles||[]) byUser.set(r.user_id,[...(byUser.get(r.user_id)||[]),r.role]);
      return out({ok:true,users:(profiles||[]).map((p:any)=>({...p,roles:byUser.get(p.id)||[]}))});
    }
    if(body.action==="admin_list_career"){
      const [jobs,jobsErr] = await db.schema("idea_app").from("job_posts")
        .select("id,title,status,location_label,contact_name,contact_phone,created_at,published_at,organization_id")
        .order("created_at",{ascending:false}).limit(100).then((r:any)=>[r.data,r.error]);
      if(jobsErr) throw jobsErr;
      const [apps,appsErr] = await db.schema("idea_app").from("job_applications")
        .select("id,job_post_id,status,submitted_at,applicant_id")
        .order("submitted_at",{ascending:false}).limit(100).then((r:any)=>[r.data,r.error]);
      if(appsErr) throw appsErr;
      const [orgs,orgsErr] = await db.schema("idea_app").from("organizations")
        .select("id,name,status,visibility,organization_type,location_label,owner_id,created_at").order("created_at",{ascending:false}).limit(200).then((r:any)=>[r.data,r.error]);
      if(orgsErr) throw orgsErr;
      return out({ok:true,jobs:jobs||[],applications:apps||[],organizations:orgs||[]});
    }
    return out({error:"Noma’lum amal"},400);
  }catch(_e){
    return out({error:"Boshqaruv ma’lumotlari yuklanmadi. Backend ruxsatlari yoki jadval tuzilishini tekshirish kerak."},500);
  }
});