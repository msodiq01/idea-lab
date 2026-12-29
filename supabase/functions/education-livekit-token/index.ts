import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { AccessToken } from "npm:livekit-server-sdk@2.20.1";

const allowedOrigins = new Set([
  "https://ideallab.uz",
  "https://www.ideallab.uz",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function json(req: Request, data: Record<string, unknown>, status = 200) {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Pragma": "no-cache",
    "Vary": "Origin",
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, apikey, content-type, x-client-info");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isInsideSessionWindow(startsAtValue: string, endsAtValue: string, now = Date.now()) {
  const startsAt = Date.parse(startsAtValue);
  const endsAt = Date.parse(endsAtValue);
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt || !Number.isFinite(now)) {
    return false;
  }
  return now >= startsAt - 15 * 60_000 && now <= endsAt + 15 * 60_000;
}

async function createParticipantIdentity(sessionId: string, userId: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(sessionId + ":" + userId),
  );
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return "edu-" + fingerprint.slice(0, 32);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) {
    return new Response("Origin ruxsat etilmagan", { status: 403 });
  }
  if (req.method === "OPTIONS") return json(req, { ok: true });
  if (req.method !== "POST") return json(req, { error: "POST talab qilinadi." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return json(req, { error: "Ta’lim akkauntiga kirish talab qilinadi." }, 401);
  }

  try {
    const raw = await req.text();
    if (raw.length > 2000) return json(req, { error: "So‘rov hajmi juda katta." }, 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json(req, { error: "So‘rov formati noto‘g‘ri." }, 400); }
    const sessionId = body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).sessionId
      : null;
    if (!isUuid(sessionId)) return json(req, { error: "Dars identifikatori noto‘g‘ri." }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const livekitUrl = Deno.env.get("LIVEKIT_URL");
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    if (!supabaseUrl || !supabaseAnonKey) {
      return json(req, { error: "Ta’lim akkaunt xizmati serverda sozlanmagan." }, 503);
    }
    let socketUrl: URL | null = null;
    try { socketUrl = livekitUrl ? new URL(livekitUrl) : null; } catch { socketUrl = null; }
    if (!socketUrl || socketUrl.protocol !== "wss:" || !socketUrl.hostname || !livekitApiKey || !livekitApiSecret) {
      return json(req, { error: "Jonli sinfxona xizmati serverda hali sozlanmagan." }, 503);
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const accessToken = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) return json(req, { error: "Akkaunt sessiyasi yaroqsiz. Qayta kiring." }, 401);
    const userId = authData.user.id;

    // Private session tables intentionally deny direct Data API reads.
    // Reuse the existing owner-scoped SECURITY DEFINER RPCs; each returns only
    // the authenticated user's own lesson requests and scheduled-session data.
    const studentResult = await supabase.rpc("idea_lab_list_my_education_lesson_requests");
    const studentRows = Array.isArray(studentResult.data) ? studentResult.data : [];
    const studentRequest = studentRows.find((row: any) =>
      row?.scheduled_session?.session_id === sessionId
    );
    let scheduledSession = studentRequest?.scheduled_session || null;
    let role: "teacher" | "student" | null = scheduledSession ? "student" : null;

    if (!scheduledSession) {
      const teacherResult = await supabase.rpc("idea_lab_list_teacher_education_lesson_requests");
      const teacherRows = Array.isArray(teacherResult.data) ? teacherResult.data : [];
      const teacherRequest = teacherRows.find((row: any) =>
        row?.scheduled_session?.session_id === sessionId
      );
      scheduledSession = teacherRequest?.scheduled_session || null;
      if (scheduledSession) role = "teacher";
      if (!scheduledSession && studentResult.error && teacherResult.error) {
        return json(req, { error: "Darsga kirish huquqini tekshirib bo‘lmadi. Qayta urinib ko‘ring." }, 503);
      }
    }

    if (!scheduledSession || !role) {
      return json(req, { error: "Dars topilmadi yoki siz ushbu dars ishtirokchisi emassiz." }, 404);
    }
    if (scheduledSession.status !== "scheduled") {
      return json(req, { error: "Bu dars bekor qilingan yoki jonli sinfxona uchun yopiq." }, 403);
    }

    if (role === "teacher") {
      const { data: verificationStatus, error: verificationError } = await supabase.rpc(
        "idea_lab_get_my_education_teacher_verification_status"
      );
      if (verificationError || verificationStatus !== "verified") {
        return json(req, { error: "Ustoz shaxs tasdig‘i faol emas. Administrator bilan bog‘laning." }, 403);
      }
    }

    if (!isInsideSessionWindow(scheduledSession.starts_at, scheduledSession.ends_at)) {
      return json(req, {
        error: "Jonli xona dars boshlanishidan 15 daqiqa oldin ochiladi va dars tugaganidan 15 daqiqa keyin yopiladi.",
      }, 403);
    }

    const roomName = "idea-lesson-" + sessionId;
    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: await createParticipantIdentity(sessionId, userId, livekitApiSecret),
      name: role === "teacher" ? "Ustoz" : "O‘quvchi",
      ttl: "10m",
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canSubscribe: true,
      canPublish: role === "teacher",
      canPublishData: role === "teacher",
      canPublishSources: role === "teacher"
        ? ["camera", "microphone", "screen_share", "screen_share_audio"] as unknown as Parameters<AccessToken["addGrant"]>[0]["canPublishSources"]
        : undefined,
    });
    const participantToken = await token.toJwt();

    return json(req, {
      url: livekitUrl,
      token: participantToken,
      role,
      startsAt: scheduledSession.starts_at,
      endsAt: scheduledSession.ends_at,
      timezone: scheduledSession.timezone || "Asia/Tashkent",
      expiresInSeconds: 600,
    });
  } catch (_error) {
    return json(req, { error: "Jonli sinfxonaga kirish ruxsatini tayyorlashda xatolik yuz berdi." }, 500);
  }
});
