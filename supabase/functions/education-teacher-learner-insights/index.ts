import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
const allowedOrigins=new Set(["https://ideallab.uz","https://www.ideallab.uz","http://localhost:5500","http://127.0.0.1:5500"]);
function reply(req:Request,data:Record<string,unknown>,status=200){
 const origin=req.headers.get("origin"),headers=new Headers({"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin","Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
 if(origin&&allowedOrigins.has(origin))headers.set("Access-Control-Allow-Origin",origin);
 return new Response(JSON.stringify(data),{status,headers});
}
function publishableKey(){
 const direct=Deno.env.get("SUPABASE_ANON_KEY")||"";if(direct)return direct;
 const raw=Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"";
 try{const parsed=JSON.parse(raw);if(typeof parsed?.default==="string")return parsed.default;const v=Object.values(parsed||{}).find(x=>typeof x==="string");return typeof v==="string"?v:"";}
 catch{return raw.startsWith("sb_publishable_")?raw:"";}
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get("origin");
 if(origin&&!allowedOrigins.has(origin))return reply(req,{error:"Origin ruxsat etilmagan."},403);
 if(req.method==="OPTIONS")return new Response("ok",{headers:{"Access-Control-Allow-Origin":origin||"https://ideallab.uz","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}});
 if(req.method!=="POST")return reply(req,{error:"POST talab qilinadi."},405);
 const authorization=req.headers.get("Authorization")||"";
 if(!authorization.startsWith("Bearer "))return reply(req,{error:"Ustoz akkauntiga kirish talab qilinadi."},401);
 try{
  const body=await req.json().catch(()=>({}));
  const learnerId=typeof body?.p_learner_user_id==="string"?body.p_learner_user_id:"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(learnerId))return reply(req,{error:"O‘quvchi identifikatori noto‘g‘ri."},400);
  const url=Deno.env.get("SUPABASE_URL")||"",key=publishableKey(),gemini=Deno.env.get("GEMINI_API_KEY")||"",model=Deno.env.get("GEMINI_MODEL")||"gemini-3.1-flash-lite";
  if(!url||!key)return reply(req,{error:"Ta’lim serveri sozlanmagan."},503);
  if(!gemini)return reply(req,{error:"AI xizmati serverda sozlanmagan."},503);
  if(!/^[a-zA-Z0-9._-]{1,80}$/.test(model))return reply(req,{error:"AI model sozlamasi noto‘g‘ri."},500);
  const client=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:user,error:userError}=await client.auth.getUser(authorization.slice(7));
  if(userError||!user)return reply(req,{error:"Sessiya yaroqsiz. Qayta kiring."},401);
  const {data:history,error:historyError}=await client.rpc("idea_lab_get_teacher_education_learner_history",{p_learner_user_id:learnerId});
  if(historyError||!Array.isArray(history))return reply(req,{error:"Bu o‘quvchi bo‘yicha sizga ruxsat etilgan dars tarixi topilmadi."},403);
  const evidence=history.slice(0,40).map((x:any)=>({topic:String(x.topic||x.lesson_title||"Dars").slice(0,160),date:x.starts_at,attendance:x.attendance_status,reinforcement:x.reinforcement_status,exam:x.exam_status,best_score:x.best_score,latest_score:x.latest_score,attempts:x.attempt_count,teacher_feedback:typeof x.teacher_feedback==="string"?x.teacher_feedback.slice(0,500):null}));
  const prompt=["Sen IDEA LAB ustoz kabinetidagi pedagogik tahlil yordamchisisan.","Faqat o‘zbek tilida javob ber va faqat berilgan o‘quvchi darslari dalillaridan foydalan.","Tahlil faqat shu ustozning o‘quvchisi bilan bo‘lgan darslaridan tuzilgan. Boshqa o‘quvchi yoki guruh bilan taqqoslama.","Ball pasaygan bo‘lsa, ehtimoliy sababni fakt sifatida emas, ehtiyotkor taxmin sifatida yoz. Davomat yo‘qligini bilim yetishmasligi deb talqin qilma.","Ustoz izohlarini e’tiborga ol; yangi imtihon savollari yoki baholarni o‘zing yaratma.","Aniq va ixcham qaytar: kuchli tomonlar, e’tibor talab qiladigan mavzular, keyingi darsda nimaga e’tibor berish va 2-3 amaliy tavsiya. Dalil bo‘lmasa, yetarli ma’lumot yo‘qligini ayt.","Faqat JSON: {summary:string,strengths:string[],focus_areas:string[],next_lesson_focus:string,recommendations:[{action:string,reason:string}]}","O‘quvchi tarixi:",JSON.stringify(evidence)].join("\\n\\n");
  const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":gemini},signal:AbortSignal.timeout(35000),body:JSON.stringify({systemInstruction:{parts:[{text:"You are a careful teacher-facing learning analyst. Output valid JSON only. Do not invent evidence, grades, or exam questions."}]},contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.2,maxOutputTokens:1100,responseMimeType:"application/json"}})});
  if(!response.ok)throw new Error("AI_PROVIDER_ERROR");
  const payload=await response.json(),output=(payload?.candidates?.[0]?.content?.parts||[]).filter((p:any)=>typeof p.text==="string").map((p:any)=>p.text).join("\\n");
  let parsed:any;try{parsed=JSON.parse(output);}catch{throw new Error("AI_BAD_JSON");}
  const cleanList=(v:any)=>Array.isArray(v)?v.filter((x:any)=>typeof x==="string").slice(0,4).map((x:string)=>x.slice(0,400)):[];
  const recommendations=Array.isArray(parsed.recommendations)?parsed.recommendations.slice(0,3).filter((x:any)=>x&&typeof x.action==="string").map((x:any)=>({action:x.action.slice(0,500),reason:typeof x.reason==="string"?x.reason.slice(0,350):""})):[];
  return reply(req,{summary:typeof parsed.summary==="string"?parsed.summary.slice(0,600):"Tahlil tayyor.",strengths:cleanList(parsed.strengths),focus_areas:cleanList(parsed.focus_areas),next_lesson_focus:typeof parsed.next_lesson_focus==="string"?parsed.next_lesson_focus.slice(0,500):"Keyingi dars mavzusini ustoz belgilaydi.",recommendations});
 }catch(error){
  const why=error instanceof Error?error.message:"UNKNOWN";
  if(why.includes("timed out")||why.includes("Timeout"))return reply(req,{error:"AI tahlili vaqtida kelmadi. Keyinroq urinib ko‘ring."},504);
  console.error("[education-teacher-learner-insights]",why);
  return reply(req,{error:"O‘quvchi tahlilini hozir tayyorlab bo‘lmadi."},502);
 }
});
