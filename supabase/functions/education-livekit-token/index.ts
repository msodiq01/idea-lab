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
    // Prefer the current publishable-key secret; retain legacy anon-key fallback.
    let supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    const publishableKeysRaw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
    if (!supabaseAnonKey && publishableKeysRaw) {
      try {
        const publishableKeys = JSON.parse(publishableKeysRaw);
        if (publishableKeys && typeof publishableKeys === "object" && !Array.isArray(publishableKeys)) {
          const values = Object.values(publishableKeys);
          const preferred = (publishableKeys as Record<string, unknown>).default;
          supabaseAnonKey = typeof preferred === "string"
            ? preferred
            : (values.find((value) => typeof value === "string") as string | undefined) || "";
        }
      } catch {
        // Accept a single publishable key as well as a JSON map.
        const candidate = publishableKeysRaw.trim();
        if (candidate.startsWith("sb_publishable_")) {
          supabaseAnonKey = candidate;
        } else {
          console.error("[education-livekit-token] SUPABASE_PUBLISHABLE_KEYS format is unsupported");
        }
      }
    }
    const livekitUrl = Deno.env.get("LIVEKIT_URL");
    const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY");
    const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET");
    console.log("[education-livekit-token] configuration", {
      supabaseUrlPresent: Boolean(supabaseUrl),
      supabaseKeyPresent: Boolean(supabaseAnonKey),
      livekitUrlPresent: Boolean(livekitUrl),
      livekitApiKeyPresent: Boolean(livekitApiKey),
      livekitApiSecretPresent: Boolean(livekitApiSecret),
    });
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
    let conversationRequest = studentRequest || null;
    let lessonTitle = studentRequest?.lesson_title || "";
    let scheduledSession = studentRequest?.scheduled_session || null;
    let role: "teacher" | "student" | null = scheduledSession ? "student" : null;
    let trialBookingId: string | null = null;

    if (!scheduledSession) {
      const teacherResult = await supabase.rpc("idea_lab_list_teacher_education_lesson_requests");
      const teacherRows = Array.isArray(teacherResult.data) ? teacherResult.data : [];
      const teacherRequest = teacherRows.find((row: any) =>
        row?.scheduled_session?.session_id === sessionId
      );
      scheduledSession = teacherRequest?.scheduled_session || null;
      if (scheduledSession) {
        role = "teacher";
        conversationRequest = teacherRequest;
        lessonTitle = teacherRequest?.lesson_title || "";
      }
    }

    // Group lessons use the capacity-aware session tables. Each learner has
    // an accepted request/time proposal, but multiple learners resolve to the
    // same scheduled session ID and therefore the same LiveKit room.
    if (!scheduledSession) {
      const learnerGroupResult = await supabase.rpc("idea_lab_list_my_education_lesson_time_proposals");
      const learnerGroupRows = Array.isArray(learnerGroupResult.data) ? learnerGroupResult.data : [];
      const learnerGroup = learnerGroupRows.find((row: any) =>
        row?.session_id === sessionId && row?.status === "selected"
      );
      if (learnerGroup) {
        scheduledSession = {
          session_id: learnerGroup.session_id,
          starts_at: learnerGroup.starts_at,
          ends_at: learnerGroup.ends_at,
          timezone: learnerGroup.timezone || "Asia/Tashkent",
          status: "scheduled",
        };
        role = "student";
        lessonTitle = learnerGroup.lesson_title || "";
        conversationRequest = { request_id: learnerGroup.request_id, status: "accepted" };
      }
    }

    if (!scheduledSession) {
      const teacherGroupResult = await supabase.rpc("idea_lab_list_teacher_education_lesson_time_proposals");
      const teacherGroupRows = Array.isArray(teacherGroupResult.data) ? teacherGroupResult.data : [];
      const teacherGroup = teacherGroupRows.find((row: any) =>
        row?.session_id === sessionId && row?.status === "selected"
      );
      if (teacherGroup) {
        scheduledSession = {
          session_id: teacherGroup.session_id,
          starts_at: teacherGroup.starts_at,
          ends_at: teacherGroup.ends_at,
          timezone: teacherGroup.timezone || "Asia/Tashkent",
          status: "scheduled",
        };
        role = "teacher";
        lessonTitle = teacherGroup.lesson_title || "";
        conversationRequest = { request_id: teacherGroup.request_id, status: "accepted" };
      }
    }

    // New course cohorts use the same scheduled lesson ID as the existing
    // LiveKit, attendance and assessment engine. Membership is checked by a
    // scoped RPC before a token is issued.
    let courseGroupId: string | null = null;
    if (!scheduledSession) {
      const cohortResult = await supabase.rpc("idea_lab_get_my_education_course_group_session", {
        p_session_id: sessionId,
      });
      const cohort = cohortResult.data;
      if (cohort && cohort.session_id === sessionId &&
          ["teacher", "student"].includes(String(cohort.role)) &&
          cohort.status === "scheduled") {
        courseGroupId = String(cohort.group_id || "");
        scheduledSession = {
          session_id: cohort.session_id,
          starts_at: cohort.starts_at,
          ends_at: cohort.ends_at,
          timezone: cohort.timezone || "Asia/Tashkent",
          status: cohort.status,
        };
        role = cohort.role as "teacher" | "student";
        lessonTitle = [cohort.course_title, cohort.topic_title].filter(Boolean).join(" · ");

        const startsAt = new Date(String(cohort.starts_at || "")).getTime();
        const endsAt = new Date(String(cohort.ends_at || "")).getTime();
        const now = Date.now();
        if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) ||
            now < startsAt - 15 * 60 * 1000 || now > endsAt + 30 * 60 * 1000) {
          return json(req, { error: "Guruh darsi uchun belgilangan ulanish vaqti hali kelmagan yoki tugagan." }, 409);
        }
        const questionCount = Number(cohort.question_count || 0);
        if (!cohort.has_plan || questionCount < 3 || questionCount > 10) {
          return json(req, {
            error: "Ustoz dars rejasini va kamida 3 ta imtihon savolini saqlamaguncha jonli dars ochilmaydi.",
          }, 409);
        }
      }
    }

    // Free-trial classroom links carry booking_id, not a scheduled-session ID.
    // Resolve the same booking from each participant's own scoped RPC so both
    // roles receive the exact same LiveKit room while retaining owner checks.
    if (!scheduledSession) {
      const learnerTrials = await supabase.rpc("idea_lab_get_my_education_free_trial_bookings");
      const learnerTrialRows = Array.isArray(learnerTrials.data) ? learnerTrials.data : [];
      const learnerTrial = learnerTrialRows.find((row: any) =>
        row?.booking_id === sessionId && row?.status === "booked"
      );
      if (learnerTrial) {
        trialBookingId = learnerTrial.booking_id;
        scheduledSession = {
          session_id: learnerTrial.booking_id,
          starts_at: learnerTrial.starts_at,
          ends_at: learnerTrial.ends_at,
          timezone: learnerTrial.timezone || "Asia/Tashkent",
          status: "scheduled",
        };
        role = "student";
      }
    }

    if (!scheduledSession) {
      const teacherTrials = await supabase.rpc("idea_lab_get_my_education_free_trial_slots");
      const teacherTrialRows = Array.isArray(teacherTrials.data) ? teacherTrials.data : [];
      const teacherTrial = teacherTrialRows.find((row: any) =>
        row?.booking_id === sessionId && row?.booking_status === "booked"
      );
      if (teacherTrial) {
        trialBookingId = teacherTrial.booking_id;
        scheduledSession = {
          session_id: teacherTrial.booking_id,
          starts_at: teacherTrial.starts_at,
          ends_at: teacherTrial.ends_at,
          timezone: teacherTrial.timezone || "Asia/Tashkent",
          status: "scheduled",
        };
        role = "teacher";
      }
    }

    if (!scheduledSession) {
      console.warn("[education-livekit-token] No participant-owned scheduled session or free-trial booking matched", {
        studentRpcError: studentResult.error?.code || null,
        sessionIdProvided: Boolean(sessionId),
      });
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

    // Attendance is recorded server-side only after the signed-in learner has
    // passed the same session ownership checks used to mint the LiveKit token.
    if (role === "student" && !trialBookingId) {
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      if (serviceKey) {
        const attendanceAdmin = createClient(supabaseUrl, serviceKey, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const attendance = await attendanceAdmin.rpc("idea_lab_mark_education_session_attendance_for_service", {
          p_session_id: sessionId,
          p_learner_user_id: userId,
        });
        if (attendance.error) {
          console.error("[education-livekit-token] attendance was not recorded", attendance.error.message);
        }
      } else {
        console.error("[education-livekit-token] service key unavailable; attendance was not recorded");
      }
    }

    const roomName = "idea-lesson-" + sessionId;
    const token = new AccessToken(livekitApiKey, livekitApiSecret, {
      identity: await createParticipantIdentity(sessionId, userId, livekitApiSecret),
      name: String(authData.user.user_metadata?.full_name || authData.user.user_metadata?.name || (role === "teacher" ? "Ustoz" : "O‘quvchi")).slice(0, 80),
      ttl: "10m",
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canSubscribe: true,
      canPublish: role === "teacher",
      canPublishData: role === "teacher",
    });
    const participantToken = await token.toJwt();

    return json(req, {
      url: livekitUrl,
      token: participantToken,
      role,
      startsAt: scheduledSession.starts_at,
      endsAt: scheduledSession.ends_at,
      lessonTitle,
      timezone: scheduledSession.timezone || "Asia/Tashkent",
      requestId: conversationRequest?.request_id || null,
      requestStatus: conversationRequest?.status || null,
      bookingId: trialBookingId,
      bookingStatus: trialBookingId ? "booked" : null,
      groupId: courseGroupId,
      groupTitle: courseGroupId ? lessonTitle : null,
      expiresInSeconds: 600,
    });
  } catch (error) {
    console.error("[education-livekit-token] Request failed", error instanceof Error
      ? { name: error.name, message: error.message }
      : "Unknown error");
    return json(req, { error: "Jonli sinfxonaga kirish ruxsatini tayyorlashda xatolik yuz berdi." }, 500);
  }
});
