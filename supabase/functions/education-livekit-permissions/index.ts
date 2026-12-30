import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { RoomServiceClient, TrackSource } from "npm:livekit-server-sdk@2.20.1";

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

async function identityFor(sessionId: string, userId: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const digest = await crypto.subtle.sign(
    "HMAC", key, new TextEncoder().encode(sessionId + ":" + userId),
  );
  const fingerprint = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
  return "edu-" + fingerprint.slice(0, 32);
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (origin && !allowedOrigins.has(origin)) return new Response("Origin ruxsat etilmagan", { status: 403 });
  if (req.method === "OPTIONS") return json(req, { ok: true });
  if (req.method !== "POST") return json(req, { error: "POST talab qilinadi." }, 405);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json(req, { error: "Akkauntga kirish talab qilinadi." }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 3000) return json(req, { error: "So‘rov hajmi juda katta." }, 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json(req, { error: "So‘rov formati noto‘g‘ri." }, 400); }
    const input = body && typeof body === "object" && !Array.isArray(body)
      ? body as Record<string, unknown> : {};
    const sessionId = input.sessionId;
    const targetIdentity = input.targetIdentity;
    const microphone = input.microphone;
    const camera = input.camera;
    if (!isUuid(sessionId) || typeof targetIdentity !== "string" ||
        !/^edu-[a-f0-9]{32}$/.test(targetIdentity) ||
        typeof microphone !== "boolean" || typeof camera !== "boolean") {
      return json(req, { error: "Ishtirokchi ruxsati parametrlari noto‘g‘ri." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    let anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    if (!anonKey) {
      const rawKeys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "";
      try {
        const parsed = JSON.parse(rawKeys);
        anonKey = typeof parsed?.default === "string" ? parsed.default :
          Object.values(parsed || {}).find((v) => typeof v === "string") as string || "";
      } catch {
        if (rawKeys.trim().startsWith("sb_publishable_")) anonKey = rawKeys.trim();
      }
    }
    const livekitUrl = Deno.env.get("LIVEKIT_URL");
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    if (!supabaseUrl || !anonKey || !livekitUrl || !livekitApiKey || !livekitApiSecret) {
      return json(req, { error: "Jonli sinfxona server sozlamalari to‘liq emas." }, 503);
    }

    const supabase = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const accessToken = authorization.slice("Bearer ".length);
    const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
    if (authError || !authData.user) return json(req, { error: "Akkaunt sessiyasi yaroqsiz." }, 401);

    const { data: verification, error: verificationError } = await supabase.rpc(
      "idea_lab_get_my_education_teacher_verification_status"
    );
    if (verificationError || verification !== "verified") {
      return json(req, { error: "Faqat tasdiqlangan ustoz ruxsatlarni boshqara oladi." }, 403);
    }
    const { data: roster, error: rosterError } = await supabase.rpc(
      "idea_lab_list_my_education_session_participants",
      { p_session_id: sessionId },
    );
    if (rosterError || !Array.isArray(roster)) {
      return json(req, { error: "Bu sinfxona sizga tegishli emas yoki ishtirokchilar topilmadi." }, 403);
    }
    let authorized = false;
    for (const participant of roster) {
      if (typeof participant?.user_id !== "string") continue;
      const expected = await identityFor(sessionId, participant.user_id, livekitApiSecret);
      if (expected === targetIdentity) { authorized = true; break; }
    }
    if (!authorized) return json(req, { error: "Tanlangan o‘quvchi ushbu dars ishtirokchisi emas." }, 403);

    const roomName = "idea-lesson-" + sessionId;
    const serviceUrl = new URL(livekitUrl);
    serviceUrl.protocol = "https:";
    const service = new RoomServiceClient(serviceUrl.toString().replace(/\\/$/, ""), livekitApiKey, livekitApiSecret);
    const rooms = await service.listRooms([roomName]);
    if (!rooms.some((room) => room.name === roomName)) {
      return json(req, { error: "Sinfxona hozir faol emas." }, 409);
    }
    const liveParticipants = await service.listParticipants(roomName);
    if (!liveParticipants.some((participant) => participant.identity === targetIdentity)) {
      return json(req, { error: "O‘quvchi hozir sinfxonaga ulanmagan." }, 404);
    }

    await service.updateParticipant(roomName, targetIdentity, {
      permission: {
        canSubscribe: true,
        canPublish: microphone || camera,
        canPublishData: false,
        canPublishSources: [
          ...(microphone ? [TrackSource.MICROPHONE] : []),
          ...(camera ? [TrackSource.CAMERA] : []),
        ],
      },
    });
    return json(req, { ok: true, microphone, camera });
  } catch (error) {
    console.error("[education-livekit-permissions] Request failed", error instanceof Error
      ? { name: error.name, message: error.message } : "Unknown error");
    return json(req, { error: "O‘quvchi ruxsatini yangilashda server xatoligi yuz berdi." }, 500);
  }
});
