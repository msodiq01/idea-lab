import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { AccessToken } from "npm:livekit-server-sdk@2.20.1";

const allowedOrigins = new Set([
  "https://ideallab.uz",
  "https://www.ideallab.uz",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function response(req: Request, data: Record<string, unknown>, status = 200) {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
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

// Stable, session-scoped pseudonym: repeated token requests for the same user
// do not create additional simultaneous LiveKit participant identities.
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
  if (req.method === "OPTIONS") return response(req, { ok: true });
  if (req.method !== "POST") return response(req, { error: "POST talab qilinadi." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return response(req, { error: "Ta’lim akkauntiga kirish talab qilinadi." }, 401);
  }

  try {
    const raw = await req.text();
    if (raw.length > 2000) return response(req, { error: "So‘rov hajmi juda katta." }, 413);
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return response(req, { error: "So‘rov formati noto‘g‘ri." }, 400);
    }
    const sessionId = body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>).sessionId
      : null;
    if (!isUuid(sessionId)) return response(req, { error: "Dars identifikatori noto‘g‘ri." }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const livekitUrl = Deno.env.get("LIVEKIT_URL");
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    if (!supabaseUrl || !supabaseAnonKey) {
      return response(req, { error: "Ta’lim akkaunt xizmati serverda sozlanmagan." }, 503);
    }
    let livekitSocketUrl: URL | null = null;
    try {
      livekitSocketUrl = livekitUrl ? new URL(livekitUrl) : null;
    } catch {
      livekitSocketUrl = null;
    }
    if (!livekitSocketUrl || livekitSocketUrl.protocol !== "wss:" ||
        !livekitSocketUrl.hostname || !livekitApiKey || !livekitApiSecret) {
      return response(req, { error: "Jonli sinfxona xizmati xavfsiz WSS manzili bilan sozlanmagan." }, 503);
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const accessToken = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return response(req, { error: "Akkaunt sessiyasi yaroqsiz. Qayta kiring." }, 401);
    }
    const user = authData.user;

    const { data: session, error: sessionError } = await supabase
      .schema("idea_app")
      .from("education_sessions")
      .select("id,teacher_id,status,starts_at,duration_minutes,session_type")
      .eq("id", sessionId)
      .maybeSingle();
    if (sessionError || !session) {
      return response(req, { error: "Dars topilmadi yoki unga kirish huquqingiz yo‘q." }, 404);
    }
    if (session.status !== "published") {
      return response(req, { error: "Bu dars hozir jonli sinfxona uchun ochiq emas." }, 403);
    }

    const isTeacher = session.teacher_id === user.id;
    if (isTeacher) {
      const { data: profile, error: profileError } = await supabase
        .schema("idea_app")
        .from("education_profiles")
        .select("teacher_verification_status")
        .eq("user_id", user.id)
        .eq("role", "teacher")
        .maybeSingle();
      if (profileError || profile?.teacher_verification_status !== "verified") {
        return response(req, { error: "O‘qituvchi profilingiz tasdiqlangan bo‘lishi kerak." }, 403);
      }
    } else {
      const { data: enrollment, error: enrollmentError } = await supabase
        .schema("idea_app")
        .from("education_session_enrollments")
        .select("id")
        .eq("session_id", session.id)
        .eq("student_id", user.id)
        .eq("status", "confirmed")
        .maybeSingle();
      if (enrollmentError || !enrollment) {
        return response(req, { error: "Faqat tasdiqlangan o‘quvchilar darsxonaga kira oladi." }, 403);
      }
    }

    const startsAt = new Date(session.starts_at).getTime();
    const durationMinutes = Number(session.duration_minutes);
    const endsAt = startsAt + durationMinutes * 60_000;
    const now = Date.now();
    const opensAt = startsAt - 15 * 60_000;
    const closesAt = endsAt + 15 * 60_000;
    // Reject malformed schedules instead of accidentally treating NaN as an open window.
    if (!Number.isFinite(startsAt) || !Number.isFinite(durationMinutes) ||
        durationMinutes <= 0 || !Number.isFinite(endsAt) ||
        now < opensAt || now > closesAt) {
      return response(req, { error: "Darsxona dars boshlanishidan 15 daqiqa oldin ochiladi va yakunidan 15 daqiqa keyin yopiladi." }, 403);
    }

    const role = isTeacher ? "teacher" : "student";
    const roomName = "idea-education-" + session.id;
    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: await createParticipantIdentity(session.id, user.id, livekitApiSecret),
      name: isTeacher ? "O‘qituvchi" : "O‘quvchi",
      ttl: "10m",
    });
    const grant: Parameters<AccessToken["addGrant"]>[0] = {
      roomJoin: true,
      room: roomName,
      canSubscribe: true,
      canPublish: isTeacher,
      canPublishData: isTeacher,
      canPublishSources: isTeacher
        ? ["camera", "microphone", "screen_share", "screen_share_audio"] as unknown as Parameters<AccessToken["addGrant"]>[0]["canPublishSources"]
        : undefined,
    };
    token.addGrant(grant);
    const jwt = await token.toJwt();

    return response(req, {
      url: livekitUrl,
      token: jwt,
      role,
      expiresInSeconds: 600,
      permissions: isTeacher
        ? ["view", "camera", "microphone", "screen-share"]
        : ["view"],
    });
  } catch (_error) {
    return response(req, { error: "Jonli sinfxonaga kirish ruxsatini tayyorlashda xatolik yuz berdi." }, 500);
  }
});
