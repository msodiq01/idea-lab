import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const allowedOrigin = "https://ideallab.uz";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};
function json(data: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" } });
}
function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function sessionIdFromToken(jwt: string): string {
  try {
    const part = jwt.split(".")[1];
    if (!part) return "";
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload.session_id === "string" ? payload.session_id : "";
  } catch { return ""; }
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    const origin = req.headers.get("Origin") || "";
    if (origin && origin !== allowedOrigin) return new Response("forbidden", { status: 403 });
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);
  const origin = req.headers.get("Origin") || "";
  if (origin && origin !== allowedOrigin) return json({ ok: false, code: "ORIGIN_NOT_ALLOWED" }, 403);
  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);
  try {
    const raw = await req.text();
    if (raw.length > 6000) return json({ ok: false, code: "PAYLOAD_TOO_LARGE" }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad body");
      body = parsed as Record<string, unknown>;
    } catch { return json({ ok: false, code: "INVALID_JSON" }, 400); }
    const url = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceRoleKey) return json({ ok: false, code: "SERVER_CONFIG" }, 503);
    const adminClient = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !authData.user) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);
    const actorUserId = authData.user.id;
    const sessionId = sessionIdFromToken(token);
    if (!sessionId) return json({ ok: false, code: "SESSION_BINDING_REQUIRED" }, 403);
    if (body.action === "dashboard") {
      const search = typeof body.search === "string" ? body.search.trim() : "";
      if (search.length > 80) return json({ ok: false, code: "INVALID_SEARCH" }, 400);
      const limit = Number.isInteger(body.limit) ? Number(body.limit) : 50;
      const { data, error } = await adminClient.rpc("idea_coin_super_admin_dashboard", {
        p_actor_user_id: actorUserId, p_session_id: sessionId, p_search: search || null,
        p_limit: Math.max(1, Math.min(limit, 100)),
        p_operation_offset: Number.isInteger(body.operationOffset) ? Math.max(0, Math.min(Number(body.operationOffset), 1000000)) : 0,
      });
      if (error) return json({ ok: false, code: "DASHBOARD_UNAVAILABLE" }, 503);
      const result = data as Record<string, unknown> | null;
      if (!result?.ok) return json({ ok: false, code: result?.code || "SUPER_ADMIN_MFA_REQUIRED" }, 403);
      return json(result);
    }
    if (body.action === "distribute") {
      const targetWalletId = typeof body.targetWalletId === "string" ? body.targetWalletId.trim() : "";
      const amountIc = body.amountIc;
      const reason = typeof body.reason === "string" ? body.reason.trim() : "";
      const distributionType = body.distributionType;
      const idempotencyKey = body.idempotencyKey;
      const allowedTypes = ["bonus", "reward", "promotion", "education_reward", "support_adjustment"];
      if (!/^ICW-[0-9]{8}$/.test(targetWalletId) ||
          !Number.isSafeInteger(amountIc) || Number(amountIc) < 1 || Number(amountIc) > 100000 ||
          typeof distributionType !== "string" || !allowedTypes.includes(distributionType) ||
          reason.length < 5 || reason.length > 180 || !isUuid(idempotencyKey)) {
        return json({ ok: false, code: "INVALID_DISTRIBUTION" }, 400);
      }
      const { data, error } = await adminClient.rpc("idea_coin_super_admin_distribute_test_ic", {
        p_actor_user_id: actorUserId, p_session_id: sessionId, p_target_wallet_id: targetWalletId,
        p_amount_ic: amountIc, p_distribution_type: distributionType, p_reason: reason,
        p_idempotency_key: idempotencyKey,
      });
      if (error) return json({ ok: false, code: "DISTRIBUTION_UNAVAILABLE" }, 503);
      const result = data as Record<string, unknown> | null;
      if (!result?.ok) {
        const code = typeof result?.code === "string" ? result.code : "DISTRIBUTION_REJECTED";
        const status = ["SUPER_ADMIN_REQUIRED", "SUPER_ADMIN_MFA_REQUIRED"].includes(code) ? 403 : 400;
        return json({ ok: false, code }, status);
      }
      return json({
        ok: true, mode: "test", realMoney: false, replay: result.replay === true,
        transactionId: result.transactionId, walletId: result.walletId,
        creditedIc: result.creditedIc, balanceIc: result.balanceIc,
        reserveBalanceIc: result.reserveBalanceIc,
        message: result.replay === true ? "Bu test tarqatmasi avval bajarilgan." : "Test rejimida IC ajratildi. Haqiqiy pul ishlatilmadi.",
      });
    }
    return json({ ok: false, code: "UNKNOWN_ACTION" }, 400);
  } catch { return json({ ok: false, code: "UNEXPECTED_ERROR" }, 500); }
});
