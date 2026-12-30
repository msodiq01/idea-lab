import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const allowedOrigins = new Set(["https://ideallab.uz", "https://www.ideallab.uz", "http://localhost:5500", "http://127.0.0.1:5500"]);

function json(req: Request, data: Record<string, unknown>, status = 200) {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(data), { status, headers });
}

function validUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function readHistory(value: unknown): Array<{ role: "user" | "assistant"; content: string }> | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 10) return null;
  const result: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    if (!["user", "assistant"].includes(String(row.role)) ||
        typeof row.content !== "string" || !row.content.trim() || row.content.length > 1200) return null;
    result.push({ role: row.role as "user" | "assistant", content: row.content.trim() });
  }
  return result;
}

async function getPublishableKey(): Promise<string> {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (direct) return direct;
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  try {
    const parsed = JSON.parse(raw);
    const preferred = parsed?.default;
    if (typeof preferred === "string") return preferred;
    const first = Object.values(parsed || {}).find((value) => typeof value === "string");
    return typeof first === "string" ? first : "";
  } catch {
    return raw.trim().startsWith("sb_publishable_") ? raw.trim() : "";
  }
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) return json(req, { error: "Origin ruxsat etilmagan." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": origin || "https://ideallab.uz", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin" } });
  if (req.method !== "POST") return json(req, { error: "POST talab qilinadi." }, 405);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json(req, { error: "Akkauntga kirish talab qilinadi." }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 18000) return json(req, { error: "So‘rov hajmi juda katta." }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
      body = parsed as Record<string, unknown>;
    } catch { return json(req, { error: "So‘rov formati noto‘g‘ri." }, 400); }

    const sessionId = body.sessionId;
    const question = typeof body.question === "string" ? body.question.trim() : "";
    const history = readHistory(body.history);
    if (!validUuid(sessionId) || !question || question.length > 1200 || !history || (history.length && history[history.length - 1].role !== "user")) {
      return json(req, { error: "Dars yoki savol ma’lumoti noto‘g‘ri. Qayta urinib ko‘ring." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const publishableKey = await getPublishableKey();
    const apiKey = Deno.env.get("GEMINI_API_KEY") || "";
    if (!supabaseUrl || !publishableKey) return json(req, { error: "Ta’lim akkaunt xizmati serverda sozlanmagan." }, 503);
    if (!apiKey) return json(req, { error: "AI xizmati serverda sozlanmagan." }, 503);

    const supabase = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const accessToken = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) return json(req, { error: "Akkaunt sessiyasi yaroqsiz. Qayta kiring." }, 401);

    const planResult = await supabase.rpc("idea_lab_get_my_education_session_plan", { p_session_id: sessionId });
    if (planResult.error || !planResult.data) {
      return json(req, { error: "Bu dars uchun ustoz mavzu rejasini hali saqlamagan yoki sizda kirish huquqi yo‘q." }, 403);
    }
    const lessonTitle = String(planResult.data.topic || "Dars mavzusi");
    const lessonMaterial = String(planResult.data.lecture_material || "");
    const practicalTasks = String(planResult.data.practical_tasks || "");

    const transcript = history.slice(0, -1).map((item) => (item.role === "assistant" ? "AI ustoz" : "O‘quvchi") + ": " + item.content).join("\n");
    const prompt = [
      "Sen IDEA LAB ta’lim platformasining sabrli, muloyim va aniq AI ustozisan.",
      "Faqat o‘zbek tilida javob ber. O‘quvchi darsdagi mavzuni tushunmay qolgan; uni imtihondan oldin o‘rgatish va tushunganini mustahkamlash vazifang.",
      "Avval savolini tushun, mavzuni sodda va boshqa usulda izohla, kerak bo‘lsa kichik misol keltir. So‘ng o‘quvchiga bitta aniq savol ber va javobini kut.",
      "Bir xabarda juda ko‘p savol bermagin. O‘quvchining javobiga qarab keyingi tushuntirishni moslashtir. Javobni shunchaki aytib qo‘yish o‘rniga fikrlashiga yordam ber.",
      "Asosiy manbalar — ustoz kiritgan dars mavzusi va dars rejasi/amaliy topshiriqlari. Ularni darsning asosiy yo‘nalishi va ketma-ketligi deb ol; har bir bandni sodda tushuntir, misol va kichik mashq bilan mustahkamla.",
      "Ma’ruza matni yoki fayl kiritilishi shart emas. Ma’ruza materiali bo‘sh bo‘lsa, mavzu va rejaga mos ishonchli umumiy bilimlaringdan foydalanib tushuntir, lekin rejadan chetga chiqma. Ustoz bergan material bo‘lsa, uni qo‘shimcha manba sifatida hisobga ol.",
      "Mavzu yoki reja yetarlicha aniq bo‘lmasa, taxminiy fakt to‘qima; aynan qaysi bandni aniqlashtirish kerakligini o‘quvchidan so‘ra.",
      "Bu bosqich yakuniy imtihon emas. Hech qanday ball yoki rasmiy baho chiqarmagin. O‘quvchi tayyorligini bildirganda, ustoz belgilagan majburiy imtihon bosqichiga qaytishini ayt.",
      "Dars mavzusi: " + lessonTitle,
      "Ustoz belgilagan dars rejasi va amaliy topshiriqlar: " + practicalTasks,
      "Ixtiyoriy qo‘shimcha ma’ruza materiali: " + (lessonMaterial || "Ustoz ma’ruza matni kiritmagan. Mavzu va rejaga tayangan holda tushuntir."),
      "Oldingi suhbat:\n" + (transcript || "Hali suhbat boshlanmadi."),
      "O‘quvchining yangi savoli: " + question,
      "Endi qisqa, foydali javob ber va suhbatni davom ettir."
    ].join("\n\n");

    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.1-flash-lite";
    if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) return json(req, { error: "AI model sozlamasi noto‘g‘ri." }, 500);
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: "You are an empathetic, accurate Uzbek tutor for IDEA LAB. Teach step by step and ask one question at a time. Never grade this remedial conversation." }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 1200 },
      }),
    });
    if (!response.ok) throw new Error("UPSTREAM_PROVIDER_ERROR");
    const payload = await response.json();
    const answer = (payload?.candidates?.[0]?.content?.parts || [])
      .filter((part: { text?: unknown }) => typeof part.text === "string")
      .map((part: { text: string }) => part.text).join("\n").trim();
    if (!answer) throw new Error("EMPTY_PROVIDER_RESPONSE");
    return json(req, { answer, lessonTitle });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    if (reason.includes("timed out") || reason.includes("Timeout")) return json(req, { error: "AI javobi vaqtida kelmadi. Xabaringiz saqlandi, qayta yuborishingiz mumkin." }, 504);
    if (reason === "UPSTREAM_PROVIDER_ERROR") return json(req, { error: "AI provayder javobi xato. Keyinroq qayta urinib ko‘ring." }, 502);
    if (reason === "EMPTY_PROVIDER_RESPONSE") return json(req, { error: "AI javobi olinmadi. Qayta urinib ko‘ring." }, 502);
    console.error("[education-ai-tutor] Request failed", error instanceof Error ? error.message : "unknown");
    return json(req, { error: "AI yordamida tushuntirishda xatolik yuz berdi." }, 500);
  }
});
