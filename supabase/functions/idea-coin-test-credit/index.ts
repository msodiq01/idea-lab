import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function json(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getPublishableKey(): string | null {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (direct) return direct;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    return typeof keys.default === "string" ? Deno.env.get(keys.default) || null : null;
  } catch { return null; }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED", message: "Administrator akkauntiga kiring." }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 4000) return json({ ok: false, code: "PAYLOAD_TOO_LARGE" }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ ok: false, code: "INVALID_JSON" }, 400);
    }

    const targetUserId = body.targetUserId;
    const amountIc = body.amountIc;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const idempotencyKey = body.idempotencyKey;

    if (!isUuid(targetUserId) || !isUuid(idempotencyKey) ||
        !Number.isInteger(amountIc) || Number(amountIc) < 1 || Number(amountIc) > 100 ||
        reason.length < 5 || reason.length > 180) {
      return json({ ok: false, code: "INVALID_TEST_CREDIT", message: "Sinov krediti ma’lumotlarini tekshiring. 1–100 IC oralig‘i ruxsat etiladi." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = getPublishableKey();
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishableKey || !serviceRoleKey) {
      return json({ ok: false, code: "SERVER_CONFIG" }, 503);
    }

    const authClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) {
      return json({ ok: false, code: "AUTH_REQUIRED", message: "Sessiya yaroqsiz." }, 401);
    }

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await adminClient.rpc("idea_coin_grant_test_credit", {
      p_admin_user_id: authData.user.id,
      p_target_user_id: targetUserId,
      p_amount_ic: amountIc,
      p_reason: reason,
      p_idempotency_key: idempotencyKey,
    });
    if (error) return json({ ok: false, code: "TEST_CREDIT_ERROR", message: "Sinov krediti berilmadi." }, 503);

    const result = data as Record<string, unknown> | null;
    if (!result?.ok) {
      const messages: Record<string, string> = {
        ADMIN_REQUIRED: "Faqat administrator yoki moderator sinov krediti bera oladi.",
        WALLET_NOT_ACTIVE: "Foydalanuvchining test hamyoni faol emas.",
        IDEMPOTENCY_CONFLICT: "Bu so‘rov kaliti boshqa kredit amali uchun ishlatilgan.",
      };
      const code = typeof result?.code === "string" ? result.code : "TEST_CREDIT_REJECTED";
      return json({ ...result, ok: false, code, message: messages[code] || "Sinov krediti berilmadi." }, code === "ADMIN_REQUIRED" ? 403 : 400);
    }

    return json({
      ok: true, replay: result.replay === true,
      creditedIc: result.creditedIc, balanceIc: result.balanceIc,
      message: result.replay === true ? "Bu sinov krediti avval berilgan." : "Test rejimida IC krediti berildi. Haqiqiy pul ishlatilmadi.",
    });
  } catch {
    return json({ ok: false, code: "UNEXPECTED_ERROR" }, 500);
  }
});
