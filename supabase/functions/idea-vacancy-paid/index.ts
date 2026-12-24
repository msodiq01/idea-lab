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

function getPublishableKey(): string | null {
  const direct = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (direct) return direct;
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const envName = keys.default;
    return typeof envName === "string" ? (Deno.env.get(envName) || null) : null;
  } catch {
    return null;
  }
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function parseVacancy(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const text = (key: string) => typeof body[key] === "string" ? (body[key] as string).trim() : "";
  const title = text("title");
  const description = text("description");
  const salary = text("salary");
  const location = text("location");
  const region = text("region");
  const district = text("district");
  const employmentType = text("employmentType");
  const schedule = text("schedule");
  const contactName = text("contactName");
  const contactPhone = text("contactPhone");
  const latitudeRaw = body.latitude;
  const longitudeRaw = body.longitude;
  const hasLatitude = latitudeRaw !== undefined && latitudeRaw !== null && latitudeRaw !== "";
  const hasLongitude = longitudeRaw !== undefined && longitudeRaw !== null && longitudeRaw !== "";
  const latitude = hasLatitude ? Number(latitudeRaw) : null;
  const longitude = hasLongitude ? Number(longitudeRaw) : null;
  const organizationId = text("organizationId");
  const skills = Array.isArray(body.requiredSkills) ? body.requiredSkills : [];
  const years = Number(body.experienceYearsMin ?? 0);
  const openings = Number(body.openingsCount ?? 1);
  const types = ["full_time", "part_time", "remote", "internship", "freelance"];

  if (hasLatitude !== hasLongitude || (latitude !== null && (longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180)) ||
      !isUuid(organizationId) || !isUuid(body.idempotencyKey) ||
      title.length < 3 || title.length > 100 ||
      description.length < 40 || description.length > 3000 ||
      location.length < 2 || location.length > 120 ||
      region.length < 2 || region.length > 80 ||
      district.length < 2 || district.length > 100 ||
      salary.length > 120 || !types.includes(employmentType) ||
      skills.length > 20 || skills.some((item) => typeof item !== "string" || !item.trim() || item.trim().length > 80) ||
      !Number.isInteger(years) || years < 0 || years > 50 ||
      schedule.length > 160 || !Number.isInteger(openings) || openings < 1 || openings > 500 ||
      contactName.length < 2 || contactName.length > 120 ||
      !/^998[0-9]{9}$/.test(contactPhone.replace(/\D/g, ""))) return null;

  return {
    organizationId,
    idempotencyKey: body.idempotencyKey as string,
    title, description, salary, location, region, district, employmentType,
    requiredSkills: skills.map((item) => (item as string).trim()),
    experienceYearsMin: years, schedule, openingsCount: openings,
    contactName, contactPhone, latitude, longitude,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, code: "METHOD_NOT_ALLOWED", message: "POST talab qilinadi." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!token) return json({ ok: false, code: "AUTH_REQUIRED", message: "Avval IDEA LAB akkauntiga kiring." }, 401);

  try {
    const raw = await req.text();
    if (raw.length > 16000) return json({ ok: false, code: "PAYLOAD_TOO_LARGE", message: "So‘rov hajmi cheklovdan oshdi." }, 413);
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return json({ ok: false, code: "INVALID_JSON", message: "So‘rov formati noto‘g‘ri." }, 400); }
    const vacancy = parseVacancy(parsed);
    if (!vacancy) return json({ ok: false, code: "INVALID_JOB_POST", message: "Vakansiya maydonlarini tekshiring." }, 400);

    const url = Deno.env.get("SUPABASE_URL");
    const publishableKey = getPublishableKey();
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !publishableKey || !serviceRoleKey) {
      return json({ ok: false, code: "SERVER_CONFIG", message: "Vakansiya to‘lovi serverda sozlanmagan." }, 503);
    }

    const authClient = createClient(url, publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: authorization } },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) {
      return json({ ok: false, code: "AUTH_REQUIRED", message: "Sessiya yaroqsiz. Qayta kiring." }, 401);
    }

    const adminClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await adminClient.rpc("idea_coin_create_paid_vacancy_with_location", {
      p_user_id: authData.user.id,
      p_idempotency_key: vacancy.idempotencyKey,
      p_organization_id: vacancy.organizationId,
      p_title: vacancy.title,
      p_description: vacancy.description,
      p_salary_label: vacancy.salary,
      p_location_label: vacancy.location,
      p_employment_type: vacancy.employmentType,
      p_required_skills: vacancy.requiredSkills,
      p_experience_years_min: vacancy.experienceYearsMin,
      p_schedule_label: vacancy.schedule,
      p_openings_count: vacancy.openingsCount,
      p_region_label: vacancy.region,
      p_district_label: vacancy.district,
      p_contact_name: vacancy.contactName,
      p_contact_phone: vacancy.contactPhone,
      p_latitude: vacancy.latitude,
      p_longitude: vacancy.longitude,
    });

    if (error) {
      return json({ ok: false, code: "PAYMENT_SERVICE_ERROR", message: "Vakansiya va IDEA COIN amali bajarilmadi. Balansdan mablag‘ yechilmagan bo‘lishi kerak; hamyon tarixini tekshirib, keyin qayta urinib ko‘ring." }, 503);
    }
    const result = data as Record<string, unknown> | null;
    if (!result || result.ok !== true) {
      const code = typeof result?.code === "string" ? result.code : "VACANCY_NOT_CREATED";
      const messages: Record<string, string> = {
        INSUFFICIENT_BALANCE: "IDEA COIN balansi yetarli emas. Vakansiya joylash uchun 10 IC kerak.",
        WALLET_NOT_ACTIVE: "IDEA COIN hamyoni faol emas.",
        ORGANIZATION_NOT_AVAILABLE: "Faqat sizga tegishli faol tashkilot orqali vakansiya joylashtirish mumkin.",
        IDEMPOTENCY_CONFLICT: "So‘rov kaliti boshqa vakansiya bilan ishlatilgan. Sahifani yangilang.",
        IDEMPOTENCY_ALREADY_USED: "Bu so‘rov avval ishlatilgan. Mening e’lonlarim bo‘limini tekshiring.",
        INVALID_JOB_POST: "Vakansiya maydonlarini tekshiring.",
        INVALID_JOB_LOCATION: "Xaritadagi koordinatalarni tekshiring. Kenglik va uzunlik birga kiritilishi kerak.",
      };
      return json({ ...result, ok: false, code, message: messages[code] || "Vakansiya joylashtirilmadi." });
    }
    return json({
      ok: true,
      vacancyId: result.vacancyId,
      serviceOrderId: result.serviceOrderId,
      balanceIc: result.balanceIc,
      chargedIc: result.chargedIc,
      replay: result.replay === true,
      message: result.replay === true ? "Vakansiya avval yuborilgan; ikkinchi marta to‘lov olinmadi." : "10 IC yechildi. Vakansiya avtomatik tekshiruvdan o‘tdi va e’lon qilindi.",
    });
  } catch {
    return json({ ok: false, code: "UNEXPECTED_ERROR", message: "Vakansiya yuborishda texnik xatolik yuz berdi." }, 500);
  }
});
