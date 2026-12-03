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
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 2000) return json({ ok: false, code: "PAYLOAD_TOO_LARGE" }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
      body = parsed as Record<string, unknown>;
    } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }

    const amountUzs = body.amountUzs;
    const idempotencyKey = body.idempotencyKey;
    if (!Number.isSafeInteger(amountUzs) || Number(amountUzs) < 1000 ||
        Number(amountUzs) > 1000000000 || Number(amountUzs) % 1000 !== 0 ||
        typeof idempotencyKey !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(idempotencyKey)) {
      return json({ ok: false, code: "INVALID_TOPUP", message: "Summa 1 000–1 000 000 000 so‘m oralig‘ida va 1 000 ga karrali bo‘lishi kerak." }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = getPublishableKey();
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishableKey || !serviceRoleKey) return json({ ok: false, code: "SERVER_CONFIG" }, 503);

    const authClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const amountIc = Number(amountUzs) / 1000;
    const { data: inserted, error: insertError } = await adminClient
      .schema("wallet_private")
      .from("topups")
      .insert({
        user_id: authData.user.id,
        amount_uzs: amountUzs,
        amount_ic: amountIc,
        status: "created",
        idempotency_key: idempotencyKey,
        environment: "test",
        metadata: { mode: "test_intent", real_money: false, payment_provider: null },
      })
      .select("id,user_id,amount_uzs,amount_ic,status,environment,created_at")
      .single();

    if (insertError?.code === "23505") {
      const { data: existing, error: lookupError } = await adminClient
        .schema("wallet_private")
        .from("topups")
        .select("id,user_id,amount_uzs,amount_ic,status,environment,created_at")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (lookupError || !existing || existing.user_id !== authData.user.id ||
          Number(existing.amount_uzs) !== Number(amountUzs)) {
        return json({ ok: false, code: "IDEMPOTENCY_CONFLICT" }, 409);
      }
      return json({ ok: true, replay: true, topup: existing,
        message: "Bu test to‘lov buyurtmasi avval yaratilgan. Haqiqiy to‘lov bajarilmagan." });
    }
    if (insertError || !inserted) return json({ ok: false, code: "TOPUP_CREATE_FAILED" }, 503);

    return json({
      ok: true, replay: false, topup: inserted,
      message: "Test to‘lov buyurtmasi yaratildi. Bu amalda pul yechilmaydi va IC balansiga qo‘shilmaydi.",
    }, 201);
  } catch {
    return json({ ok: false, code: "UNEXPECTED_ERROR" }, 500);
  }
});
