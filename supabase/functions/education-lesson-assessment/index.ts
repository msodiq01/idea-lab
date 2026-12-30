import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";

const allowedOrigins = new Set(["https://ideallab.uz", "https://www.ideallab.uz", "http://localhost:5500", "http://127.0.0.1:5500"]);
function respond(req: Request, data: Record<string, unknown>, status = 200) {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
  });
  if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(data), { status, headers });
}
function getPublishableKey(): string {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (direct) return direct;
  const raw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed?.default === "string") return parsed.default;
    const first = Object.values(parsed || {}).find((value) => typeof value === "string");
    return typeof first === "string" ? first : "";
  } catch {
    return raw.trim().startsWith("sb_publishable_") ? raw.trim() : "";
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function parseJson(text: string): any { return JSON.parse(text.trim()); }
function publicQuestions(rows: any[], type: string) {
  return rows.map((row, index) => ({
    id: String(row.id || ("q" + (index + 1))),
    question: String(row.question || ""),
    ...(type === "test" ? { options: row.options } : {}),
  }));
}
async function gemini(apiKey: string, model: string, prompt: string, maxOutputTokens = 2200) {
  const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(45000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.25, maxOutputTokens, responseMimeType: "application/json" },
    }),
  });
  if (!response.ok) throw new Error("AI_PROVIDER_ERROR");
  const payload = await response.json();
  const output = (payload?.candidates?.[0]?.content?.parts || [])
    .filter((part: { text?: unknown }) => typeof part.text === "string")
    .map((part: { text: string }) => part.text).join("\n");
  if (!output) throw new Error("AI_EMPTY_RESPONSE");
  return parseJson(output);
}
function validateQuestionSet(rows: any[], type: string) {
  if (!Array.isArray(rows) || rows.length < 3 || rows.length > 10) return false;
  return rows.every((row) => {
    if (!row || typeof row.question !== "string" || row.question.trim().length < 8 || row.question.length > 700) return false;
    if (type === "test") {
      return Array.isArray(row.options) && row.options.length === 4 &&
        row.options.every((value: unknown) => typeof value === "string" && value.length <= 300) &&
        Number.isInteger(row.correct_index) && row.correct_index >= 0 && row.correct_index <= 3 &&
        typeof row.explanation === "string";
    }
    return typeof row.expected_answer === "string" && row.expected_answer.length <= 1200 &&
      typeof row.criteria === "string" && row.criteria.length <= 1000;
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) return respond(req, { error: "Origin ruxsat etilmagan." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", {
    headers: {
      "Access-Control-Allow-Origin": origin || "https://ideallab.uz",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
    },
  });
  if (req.method !== "POST") return respond(req, { error: "POST talab qilinadi." }, 405);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return respond(req, { error: "Akkauntga kirish talab qilinadi." }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 24000) return respond(req, { error: "So‘rov hajmi juda katta." }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
      body = parsed as Record<string, unknown>;
    } catch { return respond(req, { error: "So‘rov formati noto‘g‘ri." }, 400); }

    const action = body.action;
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const publishableKey = getPublishableKey();
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    const apiKey = Deno.env.get("GEMINI_API_KEY") || "";
    const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.1-flash-lite";
    if (!supabaseUrl || !publishableKey || !serviceKey) return respond(req, { error: "Ta’lim ma’lumotlar bazasi serverda to‘liq sozlanmagan." }, 503);
    if (!apiKey) return respond(req, { error: "AI xizmati serverda sozlanmagan." }, 503);
    if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) return respond(req, { error: "AI model sozlamasi noto‘g‘ri." }, 500);

    const userClient = createClient(supabaseUrl, publishableKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const accessToken = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user) return respond(req, { error: "Akkaunt sessiyasi yaroqsiz. Qayta kiring." }, 401);
    const learnerId = authData.user.id;
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

    if (action === "start") {
      const sessionId = body.sessionId;
      if (!isUuid(sessionId)) return respond(req, { error: "Dars identifikatori noto‘g‘ri." }, 400);
      const planResult = await userClient.rpc("idea_lab_get_my_education_session_plan", { p_session_id: sessionId });
      if (planResult.error || !planResult.data) return respond(req, { error: "Bu dars uchun ustoz reja va imtihon sozlamalarini hali kiritmagan." }, 403);
      const plan = planResult.data;
      const prompt = [
        "Sen IDEA LAB ta'lim platformasi uchun imtihon savollarini tuzuvchi mutaxassissan.",
        "Faqat berilgan dars materiali asosida savollar tuz. Tashqi fakt yoki mavzuga aloqasiz ma'lumot qo'shma.",
        "Javobni faqat JSON obyekt ko'rinishida qaytar: {\"questions\":[...]}",
        "3 dan 5 tagacha savol tuz. Savollar bir-birini takrorlamasin, murakkabligi bosqichma-bosqich oshsin.",
        "Baholash turi: " + plan.assessment_type,
        "Dars mavzusi: " + plan.topic,
        "Ma'ruza materiali: " + (plan.lecture_material || "Ustoz alohida ma'ruza matni bermagan."),
        "Amaliy topshiriqlar: " + (plan.practical_tasks || "Ustoz alohida amaliy topshiriq bermagan."),
        "Ustoz ko'rsatmasi: " + (plan.assessment_instructions || "Mavzuni tekshiradigan aniq savollar tuz."),
        plan.assessment_type === "test"
          ? "Har savol: {id:'q1',question:'...',options:['A','B','C','D'],correct_index:0,explanation:'...'}. To'g'ri javob indeksini 0-3 oralig'ida ko'rsat."
          : "Har savol: {id:'q1',question:'...',expected_answer:'...',criteria:'...'} formatida bo'lsin. Javob kalitini o'quvchiga ko'rsatma.",
      ].join("\n\n");
      const generated = await gemini(apiKey, model, prompt);
      const questions = generated?.questions;
      if (!validateQuestionSet(questions, plan.assessment_type)) return respond(req, { error: "AI imtihon savollarini ishonchli shaklda tayyorlay olmadi. Qayta urinib ko‘ring." }, 502);
      const created = await admin.rpc("idea_lab_create_education_assessment_attempt", {
        p_session_id: sessionId, p_learner_user_id: learnerId, p_questions: questions,
      });
      if (created.error || !created.data?.attempt_id) {
        console.error("[education-lesson-assessment] attempt create failed", created.error?.message || "unknown");
        return respond(req, { error: "Imtihon urinishini saqlab bo‘lmadi. Qayta urinib ko‘ring." }, 500);
      }
      return respond(req, {
        attemptId: created.data.attempt_id, attemptNo: created.data.attempt_no,
        assessmentType: plan.assessment_type, topic: plan.topic,
        questions: publicQuestions(questions, plan.assessment_type),
      });
    }

    if (action === "submit") {
      const attemptId = body.attemptId;
      const answers = body.answers;
      if (!isUuid(attemptId) || !Array.isArray(answers) || answers.length < 1 || answers.length > 15) return respond(req, { error: "Imtihon javoblari noto‘g‘ri formatda." }, 400);
      const attemptResult = await admin.rpc("idea_lab_get_education_assessment_attempt_for_service", {
        p_attempt_id: attemptId, p_learner_user_id: learnerId,
      });
      const attempt = attemptResult.data;
      if (attemptResult.error || !attempt || attempt.status !== "in_progress") return respond(req, { error: "Faol imtihon topilmadi yoki u allaqachon topshirilgan." }, 404);
      const questions = attempt.question_set;
      if (answers.length !== questions.length) return respond(req, { error: "Barcha savollarga javob bering." }, 400);
      const answerMap = new Map<string, any>();
      for (const item of answers) {
        if (!item || typeof item.question_id !== "string" || answerMap.has(item.question_id)) return respond(req, { error: "Javoblar ro‘yxatida takroriy yoki noto‘g‘ri savol bor." }, 400);
        if (attempt.assessment_type === "test") {
          if (!Number.isInteger(item.answer_index) || item.answer_index < 0 || item.answer_index > 3) return respond(req, { error: "Test javobini tanlang." }, 400);
        } else if (typeof item.answer !== "string" || item.answer.trim().length < 2 || item.answer.length > 3000) {
          return respond(req, { error: "Har bir savolga mazmunli javob kiriting." }, 400);
        }
        answerMap.set(item.question_id, item);
      }
      if (!questions.every((question: any) => answerMap.has(String(question.id)))) return respond(req, { error: "Savollarning ayrim javoblari topilmadi." }, 400);

      let score = 0;
      let feedback = "";
      let needsReview = false;
      if (attempt.assessment_type === "test") {
        let correct = 0;
        questions.forEach((question: any) => {
          if (answerMap.get(String(question.id)).answer_index === question.correct_index) correct += 1;
        });
        score = Math.round((correct / questions.length) * 100);
        feedback = questions.map((question: any, index: number) => {
          const isCorrect = answerMap.get(String(question.id)).answer_index === question.correct_index;
          return (index + 1) + ". " + (isCorrect ? "To‘g‘ri" : "Qayta ko‘rib chiqing") + " — " + (question.explanation || "");
        }).join("\n");
      } else {
        const gradingPrompt = [
          "Sen IDEA LAB uchun xolis, muloyim ta'lim baholovchisisan.",
          "O'quvchining yozma/og'zaki javoblarini faqat dars mavzusi va ustoz mezonlariga ko'ra bahola.",
          "Faqat JSON qaytar: {\"score\":0,\"feedback\":\"...\",\"needs_review\":false}.",
          "score 0-100 oralig'ida. Qisman to'g'ri javobga qisman ball ber.",
          "Imlo, aksent yoki transkripsiya xatolari mazmunga xalaqit bermasa, ballni pasaytirma.",
          "Javob noaniq, juda qisqa, transkripsiya xatosi bo'lishi mumkin yoki baholashga yetarli dalil bo'lmasa needs_review=true qil.",
          "Ustozning baholash ko'rsatmasi: " + (attempt.assessment_instructions || "Mavzuni tushunish, aniqlik va misol bilan izohlashni bahola."),
          "Dars mavzusi: " + attempt.topic,
          "Ma'ruza: " + attempt.lecture_material,
          "Amaliy ish: " + attempt.practical_tasks,
          "Savollar va mezonlar: " + JSON.stringify(questions),
          "O'quvchi javoblari: " + JSON.stringify(answers),
        ].join("\n\n");
        try {
          const result = await gemini(apiKey, model, gradingPrompt, 1600);
          score = Number(result?.score);
          feedback = typeof result?.feedback === "string" ? result.feedback.slice(0, 4000) : "";
          needsReview = result?.needs_review === true || !Number.isFinite(score) || score < 0 || score > 100 || !feedback;
          if (!Number.isFinite(score) || score < 0 || score > 100) { score = 0; needsReview = true; }
        } catch (_) {
          score = 0; feedback = "AI baholashi yakunlanmadi. Ustoz javoblarni ko‘rib chiqishi kerak."; needsReview = true;
        }
      }

      const finalized = await admin.rpc("idea_lab_finalize_education_assessment_attempt", {
        p_attempt_id: attemptId, p_learner_user_id: learnerId,
        p_answers: answers, p_score: score, p_feedback: feedback, p_needs_review: needsReview,
      });
      if (finalized.error || !finalized.data) {
        console.error("[education-lesson-assessment] finalize failed", finalized.error?.message || "unknown");
        return respond(req, { error: "Natijani saqlab bo‘lmadi. Javoblaringiz serverda qayta tekshirilishi kerak." }, 500);
      }
      return respond(req, { result: finalized.data, assessmentType: attempt.assessment_type });
    }
    return respond(req, { error: "Noma’lum amal." }, 400);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "UNKNOWN";
    if (reason.includes("timed out") || reason.includes("Timeout")) return respond(req, { error: "AI javobi vaqtida kelmadi. Qayta urinib ko‘ring." }, 504);
    if (reason === "AI_PROVIDER_ERROR") return respond(req, { error: "AI provayderidan javob olinmadi. Keyinroq qayta urinib ko‘ring." }, 502);
    if (reason === "AI_EMPTY_RESPONSE") return respond(req, { error: "AI savollar yoki bahoni qaytarmadi. Qayta urinib ko‘ring." }, 502);
    console.error("[education-lesson-assessment] failed", reason);
    return respond(req, { error: "Imtihon jarayonida xatolik yuz berdi." }, 500);
  }
});
