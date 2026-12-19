import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { AccessToken } from "npm:livekit-server-sdk@2.20.1";

const allowedOrigins = new Set([
  "https://ideallab.uz",
  "https://www.ideallab.uz",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true;
  if (allowedOrigins.has(origin)) return true;
  try {
    const url = new URL(origin);
    const securePreview = url.protocol === "https:" && !url.port;
    const vercelPreview = url.hostname.startsWith("idea-lab-preview-") &&
      url.hostname.endsWith("-msodiq01.vercel.app");
    const netlifyDeployPreview = /^deploy-preview-\\d+--idea-lab-9kpi\\.netlify\\.app$/.test(url.hostname);
    return securePreview && (vercelPreview || netlifyDeployPreview);
  } catch {
    return false;
  }
}

function response(req: Request, data: Record<string, unknown>, status = 200) {
  const origin = req.headers.get("origin");
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin && isAllowedOrigin(origin)) {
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

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (!isAllowedOrigin(origin)) {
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
    if (!livekitUrl || !/^wss?:\/\//i.test(livekitUrl) || !livekitApiKey || !livekitApiSecret) {
      return response(req, { error: "Jonli sinfxona xizmati hali sozlanmagan." }, 503);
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

    const { data: session, error: sessionError } = await supabase.rpc(
      "idea_lab_get_my_education_live_session",
      { p_session_id: sessionId },
    );
    if (sessionError || !session) {
      return response(req, { error: "Dars topilmadi yoki unga kirish huquqingiz yo‘q." }, 404);
    }
    if (session.status !== "scheduled" || session.live_ended_at) {
      return response(req, { error: "Bu darsning jonli sinfxonasi yopilgan yoki bekor qilingan." }, 403);
    }
    if (session.teacher_verified !== true) {
      return response(req, { error: "O‘qituvchi tasdig‘i faol emas. Darsxonaga kirish vaqtincha yopildi." }, 403);
    }

    const role = session.actor_role;
    if (role !== "teacher" && role !== "student") {
      return response(req, { error: "Darsdagi rolingiz tasdiqlanmadi." }, 403);
    }

    const startsAt = new Date(session.starts_at).getTime();
    const endsAt = new Date(session.ends_at).getTime();
    const now = Date.now();
    if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) ||
        now < startsAt - 15 * 60_000 || now > endsAt + 15 * 60_000) {
      return response(req, { error: "Sinfxona dars boshlanishidan 15 daqiqa oldin ochiladi va dars tugaganidan 15 daqiqa keyin yopiladi." }, 403);
    }

    let liveStartedAt = session.live_started_at;
    if (role === "teacher") {
      const started = await supabase.rpc(
        "idea_lab_start_my_education_live_session",
        { p_session_id: sessionId },
      );
      if (started.error || !started.data?.live_started_at) {
        return response(req, { error: "Jonli darsni boshlashga ruxsat berilmadi. Dars vaqtini tekshiring." }, 403);
      }
      liveStartedAt = started.data.live_started_at;
    } else if (!liveStartedAt) {
      return response(req, { error: "O‘qituvchi hali jonli darsni boshlamagan." }, 409);
    }

    const roomName = "idea-lesson-" + sessionId;
    const identityKey = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(livekitApiSecret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const identityPayload = new TextEncoder().encode(`${sessionId}:${authData.user.id}:${role}`);
    const identitySignature = new Uint8Array(
      await crypto.subtle.sign("HMAC", identityKey, identityPayload),
    );
    const participantIdentity = "p-" + Array.from(identitySignature, (byte) =>
      byte.toString(16).padStart(2, "0")
    ).join("");

    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: participantIdentity,
      name: role === "teacher" ? "O‘qituvchi" : "O‘quvchi",
      ttl: "10m",
    });
    const grant: Parameters<AccessToken["addGrant"]>[0] = {
      roomJoin: true,
      room: roomName,
      canSubscribe: true,
      canPublish: role === "teacher",
      canPublishData: role === "teacher",
      canPublishSources: role === "teacher"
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
      permissions: role === "teacher"
        ? ["view", "camera", "microphone", "screen-share"]
        : ["view"],
      liveStartedAt,
    });
  } catch (_error) {
    return response(req, { error: "Jonli sinfxonaga kirish ruxsatini tayyorlashda xatolik yuz berdi." }, 500);
  }
});
