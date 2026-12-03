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
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function getPublishableKey(): string | null {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (direct) return direct;

  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    return typeof keys.default === "string" ? Deno.env.get(keys.default) || null : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return json({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405);
  }

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED" }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 2000) return json({ ok: false, code: "PAYLOAD_TOO_LARGE" }, 413);

    let body: Record<string, unknown>;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Invalid JSON object");
      }
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ ok: false, code: "INVALID_JSON" }, 400);
    }

    const topupId = body.topupId;
    const scenario = body.scenario;
    const allowedScenarios = ["success", "failed", "timeout", "duplicate", "wrong_amount"];

    if (!isUuid(topupId) || typeof scenario !== "string" ||
        !allowedScenarios.includes(scenario)) {
      return json({ ok: false, code: "INVALID_SIMULATION_REQUEST" }, 400);
    }

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = getPublishableKey();
    if (!url || !publishableKey) {
      return json({ ok: false, code: "SERVER_CONFIG" }, 503);
    }

    // User-scoped client: the public view applies auth.uid() and security_invoker.
    // No service-role key and no privileged database client are used.
    const supabase = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });

    const { data: authData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !authData.user) {
      return json({ ok: false, code: "AUTH_REQUIRED" }, 401);
    }

    const { data: topup, error: topupError } = await supabase
      .from("wallet_my_topups")
      .select("id,amount_uzs,amount_ic,status,created_at")
      .eq("id", topupId)
      .maybeSingle();

    // Do not disclose whether an inaccessible ID exists for another user.
    if (topupError || !topup) {
      return json({ ok: false, code: "TOPUP_NOT_FOUND" }, 404);
    }

    if (topup.status !== "created") {
      return json({ ok: false, code: "TOPUP_NOT_SIMULATABLE" }, 409);
    }

    if (scenario === "wrong_amount") {
      const reportedAmountUzs = body.reportedAmountUzs;
      if (!Number.isSafeInteger(reportedAmountUzs) || Number(reportedAmountUzs) < 0) {
        return json({ ok: false, code: "INVALID_REPORTED_AMOUNT" }, 400);
      }

      return json({
        ok: true,
        simulated: true,
        realMoney: false,
        scenario,
        result: Number(reportedAmountUzs) === Number(topup.amount_uzs)
          ? "amount_matches"
          : "amount_mismatch",
        expectedAmountUzs: Number(topup.amount_uzs),
        reportedAmountUzs: Number(reportedAmountUzs),
        balanceChanged: false,
        ledgerChanged: false,
        message: "TEST SIMULYATSIYASI — haqiqiy to‘lov emas; balansga IC qo‘shilmadi.",
      });
    }

    const resultByScenario: Record<string, string> = {
      success: "simulated_success_only",
      failed: "simulated_failure",
      timeout: "simulated_timeout",
      duplicate: "simulated_duplicate",
    };

    return json({
      ok: true,
      simulated: true,
      realMoney: false,
      scenario,
      result: resultByScenario[scenario],
      topup: {
        id: topup.id,
        amountUzs: Number(topup.amount_uzs),
        amountIc: Number(topup.amount_ic),
        currentStatus: topup.status,
      },
      balanceChanged: false,
      ledgerChanged: false,
      message: "TEST SIMULYATSIYASI — haqiqiy to‘lov emas; balansga IC qo‘shilmadi.",
    });
  } catch {
    return json({ ok: false, code: "UNEXPECTED_ERROR" }, 500);
  }
});
