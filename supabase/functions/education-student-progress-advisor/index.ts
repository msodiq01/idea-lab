import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const allowedOrigins = new Set(["https://ideallab.uz","https://www.ideallab.uz","http://localhost:5500","http://127.0.0.1:5500"]);
function respond(req:Request,data:Record<string,unknown>,status=200) {
  const origin=req.headers.get("origin");
  const headers=new Headers({"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  if(origin&&allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin",origin);
  return new Response(JSON.stringify(data),{status,headers});
}
function getPublishableKey():string {
  const direct=Deno.env.get("SUPABASE_ANON_KEY")||"";
  if(direct) return direct;
  const raw=Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"";
  try {
    const parsed=JSON.parse(raw);
    if(typeof parsed?.default==="string") return parsed.default;
    const first=Object.values(parsed||{}).find(v=>typeof v==="string");
    return typeof first==="string"?first:"";
  } catch { return raw.startsWith("sb_publishable_")?raw:""; }
}
Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(origin&&!allowedOrigins.has(origin)) return respond(req,{error:"Origin ruxsat etilmagan."},403);
  if(req.method==="OPTIONS") return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin||"https://ideallab.uz","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
  if(req.method!=="POST") return respond(req,{error:"POST talab qilinadi."},405);
  const authorization=req.headers.get("Authorization")||"";
  if(!authorization.startsWith("Bearer ")) return respond(req,{error:"Akkauntga kirish talab qilinadi."},401);
  try {
    const url=Deno.env.get("SUPABASE_URL")||"",key=getPublishableKey(),geminiKey=Deno.env.get("GEMINI_API_KEY")||"",model=Deno.env.get("GEMINI_MODEL")||"gemini-3.1-flash-lite";
    if(!url||!key) return respond(req,{error:"Ta’lim serveri sozlanmagan."},503);
    if(!geminiKey) return respond(req,{error:"AI xizmati serverda sozlanmagan."},503);
    if(!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) return respond(req,{error:"AI model sozlamasi noto‘g‘ri."},500);
    const client=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
    const {data:userData,error:userError}=await client.auth.getUser(authorization.slice(7));
    if(userError||!userData.user) return respond(req,{error:"Akkaunt sessiyasi yaroqsiz. Qayta kiring."},401);
    const {data:progress,error:progressError}=await client.rpc("idea_lab_list_my_education_learning_progress");
    if(progressError||!Array.isArray(progress)) return respond(req,{error:"O‘quvchi natijalarini olish imkoni bo‘lmadi."},403);
    if(!progress.length) return respond(req,{recommendations:[],summary:"Tavsiyalar uchun hali dars natijalari yo‘q."});
    const compact=progress.slice(0,30).map((row:any)=>({topic:String(row.topic||row.lesson_title||"Dars").slice(0,160),attendance:row.attendance_status,reinforcement:row.reinforcement_status,exam:row.exam_status,best_score:row.best_score,latest_score:row.latest_score,attempts:row.attempt_count,teacher_feedback:Array.isArray(row.score_history)?row.score_history.slice(-3).map((a:any)=>String(a.teacher_feedback||"").slice(0,500)).filter(Boolean):[]}));
    const prompt=["Sen IDEA LAB platformasida o‘quvchining o‘z natijalariga asoslangan o‘quv maslahatchisisan.","Faqat o‘zbek tilida javob ber. Faqat berilgan haqiqiy ma’lumotlarga tayan. Ma’lumot yetishmasa, buni ochiq ayt.","Ustozning fikr-mulohazasini hurmat qil; uni o‘zgartirib yoki unga zid tavsiya bermagin.","Imtihon savollari, javob variantlari yoki ballarni o‘zing yaratma va baholama. Rasmiy imtihon faqat ustoz bergan savollar asosida bo‘ladi.","O‘quvchiga 2-4 ta aniq, bajarish mumkin bo‘lgan tavsiya ber. Har biri: mavzu, nima qilish kerak, nima uchun. Ballni oshirishni kafolatlama.","Faqat JSON qaytar: {summary:string,recommendations:[{topic:string,action:string,reason:string,priority:'high'|'medium'|'low'}]}.","Natijalar:",JSON.stringify(compact)].join("\n\n");
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":geminiKey},signal:AbortSignal.timeout(35000),body:JSON.stringify({systemInstruction:{parts:[{text:"You are a careful Uzbek learning coach. Output valid JSON only. Do not invent student data or exams."}]},contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.25,maxOutputTokens:900,responseMimeType:"application/json"}})});
    if(!response.ok) throw new Error("AI_PROVIDER_ERROR");
    const payload=await response.json(),output=(payload?.candidates?.[0]?.content?.parts||[]).filter((p:any)=>typeof p.text==="string").map((p:any)=>p.text).join("\n");
    let parsed:any; try { parsed=JSON.parse(output); } catch { throw new Error("AI_BAD_JSON"); }
    const recommendations=Array.isArray(parsed?.recommendations)?parsed.recommendations.slice(0,4).filter((x:any)=>x&&typeof x.topic==="string"&&typeof x.action==="string"&&typeof x.reason==="string").map((x:any)=>({topic:x.topic.slice(0,160),action:x.action.slice(0,500),reason:x.reason.slice(0,350),priority:["high","medium","low"].includes(x.priority)?x.priority:"medium"})):[];
    return respond(req,{summary:typeof parsed.summary==="string"?parsed.summary.slice(0,500):"Natijalaringiz asosida tavsiyalar tayyorlandi.",recommendations});
  } catch(error) {
    const reason=error instanceof Error?error.message:"UNKNOWN";
    if(reason.includes("timed out")||reason.includes("Timeout")) return respond(req,{error:"AI javobi vaqtida kelmadi. Keyinroq qayta urinib ko‘ring."},504);
    console.error("[education-student-progress-advisor]",reason);
    return respond(req,{error:"AI tavsiyalarini hozir tayyorlab bo‘lmadi."},502);
  }
});
