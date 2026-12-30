const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("learner cabinet exposes lesson requests and loads its controller", () => {
  const html = read("student-cabinet.html");
  assert.match(html, /id="student-lesson-requests-panel"/);
  assert.match(html, /id="student-lesson-requests-list"/);
  assert.match(html, /education-student-lesson-requests\.js/);
});

test("public lesson cards expose request action and learner controller uses authenticated RPCs", () => {
  const html = read("student-cabinet.html");
  const catalogue = read("assets/education-student-lessons.js");
  const requests = read("assets/education-student-lesson-requests.js");
  assert.match(catalogue, /dataset\.lessonRequest/);
  assert.match(requests, /idea_lab_submit_education_lesson_request/);
  assert.match(requests, /idea_lab_list_my_education_lesson_requests/);
  assert.match(requests, /idea_lab_withdraw_my_education_lesson_request/);
  assert.match(requests, /busy \|\| !window\.confirm\("So‘rovni bekor qilmoqchimisiz\?"\)/);
  assert.match(requests, /withdraw\.textContent = "Bekor qilinmoqda…"/);
  assert.match(requests, /withdraw\.textContent = "So‘rovni bekor qilish"/);
  assert.match(requests, /auth\.configure\(window\.IDEALAB_CONFIG, window\.supabase\)/);
  assert.match(requests, /Yuborilgan:/);
  assert.match(requests, /p_message: learnerMessage/);
  assert.match(requests, /if \(!client\)[\s\S]*?Kirish tekshirilmoqda/);
  assert.match(requests, /activeByLesson/);
  assert.match(requests, /function syncRequestButtons\(\)/);
  assert.match(requests, /if \(button\.textContent !== label\) button\.textContent = label/);
  assert.match(requests, /new MutationObserver\(syncRequestButtons\)/);
  assert.match(requests, /catalogueObserver\.observe\(catalogue, \{childList:true,subtree:true\}\)/);
  assert.match(requests, /So‘rov kutilmoqda/);
  assert.match(requests, /Bu amal joy band qilmaydi va pul yechmaydi/);
  assert.match(requests, /textContent/);
  assert.match(requests, /idea_lab_choose_education_lesson_time/);
  assert.match(requests, /data-time-choice/);
  assert.match(requests, /choiceButtons\.forEach\(\(item\) => \{ item\.disabled = true; \}\)/);
  assert.match(requests, /Jadval yaratilmoqda…/);
  assert.match(requests, /Dars jadvali:/);
  assert.match(requests, /session\.timezone \? " \("/);
  assert.match(requests, /proposal\.timezone \? " \("/);
  assert.match(html, /vaqt taklif qilsa, o‘zingizga mosini tanlab/);
  assert.doesNotMatch(requests, /innerHTML|insertAdjacentHTML|document\.write/);
});

test("teacher cabinet exposes a private request inbox with accept and decline actions", () => {
  const html = read("teacher-cabinet.html");
  const requests = read("assets/education-teacher-lesson-requests.js");
  assert.match(html, /id="teacher-lesson-requests-panel"/);
  assert.match(html, /education-teacher-lesson-requests\.js/);
  assert.match(requests, /idea_lab_list_teacher_education_lesson_requests/);
  assert.match(requests, /idea_lab_decide_education_lesson_request/);
  assert.ok(requests.includes("So‘rov qabul qilindi. Endi o‘quvchiga 2–3 ta bo‘sh vaqt taklifini yuboring."));
  assert.doesNotMatch(requests, /jadvalni alohida kelishishingiz mumkin/);
  assert.match(requests, /auth\.configure\(window\.IDEALAB_CONFIG, window\.supabase\)/);
  assert.match(requests, /Kelgan vaqt:/);
  assert.match(requests, /button.textContent = "Saqlanmoqda…"/);
  assert.match(requests, /actionButtons\.forEach\(\(item\) => \{ item\.disabled = true; \}\)/);
  assert.match(requests, /decide\(request, true, accept\)/);
  assert.match(requests, /decide\(request, false, decline\)/);
  assert.match(requests, /So‘rovni qabul qilish/);
  assert.match(requests, /Rad etish/);
  assert.match(requests, /idea_lab_propose_education_lesson_times/);
  assert.match(requests, /Dars jadvali:/);
  assert.match(html, /2–3 ta vaqt taklif qiling/);
  assert.match(requests, /textContent/);
  assert.doesNotMatch(requests, /innerHTML|insertAdjacentHTML|document\.write/);
});

test("teacher individual lesson cards expose scoped learner history and AI insight", () => {
  const teacher = read("assets/education-teacher-lesson-requests.js");
  const migration = read("supabase/migrations/20261230212000_teacher_individual_learner_history_session_lookup.sql");
  assert.match(teacher, /addIndividualLearnerHistoryPanel\(card, session\.session_id\)/);
  assert.match(teacher, /idea_lab_get_teacher_education_session_learner/);
  assert.match(teacher, /O‘quvchi tarixi va AI tahlilini ochish/);
  assert.match(migration, /s\.teacher_user_id = v_teacher/);
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /revoke all on function[\s\S]*from anon/i);
  assert.match(migration, /grant execute on function[\s\S]*to authenticated/i);
});

test("request migration enforces owner-derived authorization, history, and no payment side effects", () => {
  const sql = read("supabase/migrations/20261211120000_idea_lab_education_learner_lesson_requests.sql");
  assert.match(sql, /education_lesson_requests_one_pending_uidx/);
  assert.match(sql, /where status='pending'/);
  assert.match(sql, /r\.status='accepted'/);
  assert.match(sql, /auth\.uid\(\)/);
  assert.match(sql, /idea_private\.education_teacher_is_public/);
  assert.match(sql, /for update/);
  assert.match(sql, /revoke all on table idea_app\.education_lesson_requests from public,anon,authenticated/i);
  assert.doesNotMatch(sql, /wallet|idea_coin|education_free_trial_bookings|meeting_url/i);
});

test("teacher offers multiple time options and learner chooses one before a session is created", () => {
  const teacher = read("assets/education-teacher-lesson-requests.js");
  const student = read("assets/education-student-lesson-requests.js");
  const migration = read("supabase/migrations/20261211130100_idea_lab_education_lesson_time_proposals.sql");
  assert.match(teacher, /idea_lab_propose_education_lesson_times/);
  assert.match(teacher, /type = "datetime-local"/);
  assert.match(teacher, /Vaqt mintaqasi:/);
  assert.match(teacher, /rows.length >= 3/);
  assert.match(teacher, /rows.length <= 2/);
  assert.match(teacher, /new Set\(options.map\(\(value\) => value.starts_at\)\)/);
  assert.match(teacher, /resolutions\.some\(\(item\) => !item\.ok\)/);
  assert.match(teacher, /yozgi vaqt o‘zgarishini tekshiring/);
  assert.match(teacher, /vaqt o‘tgan/);
  assert.match(teacher, /o‘quvchi tanlashi kutilmoqda/);
  assert.match(teacher, /Takliflarni yuborish/);
  assert.match(teacher, /submit\.textContent = "Takliflarni yuborish"/);
  assert.match(teacher, /inputs\.forEach\(\(input\) => \{ input\.disabled = true; \}\)/);
  assert.match(teacher, /fields\.querySelectorAll\("button"\)\.forEach\(\(item\) => \{ item\.disabled = true; \}\)/);
  assert.match(teacher, /inputs\.forEach\(\(input\) => \{ input\.disabled = false; \}\)/);
  assert.match(teacher, /actions\.style\.flexWrap = "wrap"/);
  assert.match(teacher, /remove\.style\.width = "auto"/);
  assert.doesNotMatch(teacher, /Masalan: 2026-12-14T15:00/);
  assert.match(student, /idea_lab_choose_education_lesson_time/);
  assert.match(student, /Tanlash:/);
  assert.match(student, /optionStart\.getTime\(\) <= Date\.now\(\)/);
  assert.match(student, /Bu vaqt o‘tgan yoki yaroqsiz — tanlab bo‘lmaydi/);
  assert.match(student, /Vaqt o‘tgan — tanlab bo‘lmaydi/);
  assert.match(migration, /education_lesson_schedule_proposals/);
  assert.match(migration, /education_lesson_schedule_options/);
  assert.match(migration, /education_lesson_sessions/);
  assert.match(migration, /p_options jsonb/);
  const proposalRevalidation = read("supabase/migrations/20261214110000_idea_lab_education_revalidate_teacher_time_proposals.sql");
  assert.match(proposalRevalidation, /v_start < pg_catalog\.clock_timestamp\(\)\+interval '30 minutes'/);
  assert.match(proposalRevalidation, /v_start > pg_catalog\.clock_timestamp\(\)\+interval '90 days'/);
  const proposalLockIndex = proposalRevalidation.indexOf("pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_request.");
  const proposalRecheckIndex = proposalRevalidation.indexOf("from unnest(v_starts) as candidate(starts_at)", proposalLockIndex);
  const proposalInsertIndex = proposalRevalidation.indexOf("insert into idea_app.education_lesson_schedule_proposals(", proposalLockIndex);
  assert.ok(proposalLockIndex >= 0 && proposalRecheckIndex > proposalLockIndex && proposalInsertIndex > proposalRecheckIndex,
    "teacher time options must be revalidated after participant locks and before persistence");
  assert.match(proposalRevalidation, /revoke all on function public\.idea_lab_teacher_propose_education_lesson_times\(uuid,text,jsonb\) from public,anon,authenticated/i);
  assert.match(migration, /status='selected',selected_at=now\(\)/);
  assert.match(migration, /auth\.uid\(\)/);
  assert.match(migration, /hashtextextended\(least\(v_request\.teacher_user_id::text,v_request\.learner_user_id::text\),0\)/);
  assert.match(migration, /hashtextextended\(greatest\(v_proposal\.teacher_user_id::text,v_proposal\.learner_user_id::text\),0\)/);
  assert.doesNotMatch(migration, /wallet|idea_coin|meeting_url|livekit/i);
  const expiryGuard = read("supabase/migrations/20261214100000_idea_lab_education_reject_past_lesson_options.sql");
  assert.match(expiryGuard, /v_option\.starts_at <= pg_catalog\.clock_timestamp\(\)/);
  const lockIndex = expiryGuard.indexOf("pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(");
  const postLockGuardIndex = expiryGuard.indexOf("if v_option.starts_at <= pg_catalog.clock_timestamp()", lockIndex);
  const sessionInsertIndex = expiryGuard.indexOf("insert into idea_app.education_lesson_sessions", lockIndex);
  assert.ok(lockIndex >= 0 && postLockGuardIndex > lockIndex && sessionInsertIndex > postLockGuardIndex,
    "time option expiry must be checked again after lock acquisition and before session creation");
  assert.match(expiryGuard, /This time option has already started or passed/);
  assert.match(expiryGuard, /revoke all on function public\.idea_lab_choose_education_lesson_time\(uuid\) from public,anon,authenticated/i);
});

test("learner request history keeps the teacher name snapshot after public profile withdrawal", () => {
  const original = read("supabase/migrations/20261211120000_idea_lab_education_learner_lesson_requests.sql");
  const followup = read("supabase/migrations/20261213100000_idea_lab_education_request_teacher_name_snapshot.sql");
  assert.match(original, /teacher_display_name_snapshot text not null default ''/);
  assert.match(original, /before insert on idea_app\.education_lesson_requests/i);
  assert.match(original, /'teacher_display_name',r\.teacher_display_name_snapshot/);
  assert.match(followup, /add column if not exists teacher_display_name_snapshot text not null default ''/i);
  assert.match(followup, /update idea_app\.education_lesson_requests r[\s\S]*?set teacher_display_name_snapshot=p\.display_name/i);
  assert.match(followup, /before insert on idea_app\.education_lesson_requests/i);
  assert.match(followup, /revoke all on function public\.idea_lab_list_my_education_lesson_requests\(\) from public,anon,authenticated/i);
  const historyRpc = followup.slice(followup.indexOf("create or replace function public.idea_lab_list_my_education_lesson_requests()"));
  assert.match(historyRpc, /r\.teacher_display_name_snapshot/);
  assert.match(historyRpc, /'schedule_proposal'/);
  assert.match(historyRpc, /'scheduled_session'/);
  assert.match(historyRpc, /education_lesson_schedule_options/);
  assert.match(historyRpc, /education_lesson_sessions/);
  assert.doesNotMatch(historyRpc, /join idea_app\.education_teacher_public_profiles/i);
});


test("local datetime resolver rejects nonexistent and ambiguous DST times", () => {
  const previousTimezone = process.env.TZ;
  try {
    process.env.TZ = "America/New_York";
    const localTime = require("../assets/education-local-time.js");
    assert.equal(localTime.resolve("2026-03-08T02:30").reason, "nonexistent");
    assert.equal(localTime.resolve("2026-11-01T01:30").reason, "ambiguous");
    assert.equal(localTime.resolve("2026-11-01T03:30").ok, true);
    assert.equal(localTime.resolve("2026-11-01T03:30").date.toISOString(), "2026-11-01T08:30:00.000Z");

    // Lord Howe Island uses a 30-minute DST transition, not a one-hour shift.
    process.env.TZ = "Australia/Lord_Howe";
    assert.equal(localTime.resolve("2026-04-05T01:45").reason, "ambiguous");
    assert.equal(localTime.resolve("2026-10-04T02:15").reason, "nonexistent");
    assert.equal(localTime.resolve("2026-04-05T03:00").ok, true);
  } finally {
    if (previousTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimezone;
  }
});

test("teacher cabinet loads the local datetime resolver before lesson request controls", () => {
  const html = read("teacher-cabinet.html");
  assert.ok(html.indexOf('src="assets/education-local-time.js"') < html.indexOf('src="assets/education-teacher-lesson-requests.js"'));
  const teacher = read("assets/education-teacher-lesson-requests.js");
  assert.match(teacher, /IDEALAB_LOCAL_TIME\?\.resolve\(value\)/);
  assert.match(teacher, /vaqt mintaqasida ikki marta uchraydi/);
});

test("both cabinets receive the same persisted scheduled session after learner selection", () => {
  const migration = read("supabase/migrations/20261211130100_idea_lab_education_lesson_time_proposals.sql");
  const student = read("assets/education-student-lesson-requests.js");
  const teacher = read("assets/education-teacher-lesson-requests.js");
  const learnerList = migration.slice(
    migration.indexOf("create or replace function public.idea_lab_list_my_education_lesson_requests()"),
    migration.indexOf("create or replace function public.idea_lab_list_teacher_education_lesson_requests()")
  );
  const teacherList = migration.slice(
    migration.indexOf("create or replace function public.idea_lab_list_teacher_education_lesson_requests()"),
    migration.indexOf("create or replace function public.idea_lab_choose_education_lesson_time(")
  );
  for (const listing of [learnerList, teacherList]) {
    assert.match(listing, /'scheduled_session',case when ss\.id is null then null else jsonb_build_object\(/);
    assert.match(listing, /'starts_at',ss\.starts_at/);
    assert.match(listing, /'ends_at',ss\.ends_at/);
    assert.match(listing, /'timezone',ss\.timezone/);
    assert.match(listing, /left join idea_app\.education_lesson_sessions ss on ss\.request_id=r\.id/);
  }
  assert.match(student, /if \(session && session\.status === "scheduled"\) \{[\s\S]*?Dars jadvali:/);
  assert.match(teacher, /if \(session && session\.status === "scheduled"\) \{[\s\S]*?Dars jadvali:/);
  assert.match(student, /await load\(\);[\s\S]*?finally \{ busy = false; \}/);
  assert.match(teacher, /await load\(\);[\s\S]*?applyFilters\(\);/);
  assert.match(migration, /set status='selected',selected_at=now\(\)/);
});


test("both learner and teacher cabinets expose guarded lesson cancellation and history", () => {
  const student = read("assets/education-student-lesson-requests.js");
  const teacher = read("assets/education-teacher-lesson-requests.js");
  const migration = read("supabase/migrations/20261214120000_idea_lab_education_session_cancellation_and_reschedule.sql");
  for (const source of [student, teacher]) {
    assert.match(source, /idea_lab_cancel_education_lesson_session/);
    assert.match(source, /Darsni bekor qilish/);
    assert.match(source, /reason\.trim\(\)\.length < 3/);
    assert.match(source, /session\.status === "cancelled"/);
  }
  assert.match(migration, /v_user in \(s\.teacher_user_id,s\.learner_user_id\)/);
  assert.match(migration, /v_session\.starts_at <= v_now/);
  assert.match(migration, /education_lesson_session_cancellation_events/);
  assert.match(migration, /status='cancelled',cancelled_at=v_now,cancelled_by=v_user/);
  assert.match(migration, /where p\.request_id=v_request\.id and p\.status in \('pending','selected'\)/);
  assert.doesNotMatch(migration, /wallet|idea_coin|meeting_url|livekit/i);
});

test("teacher can replace a pending proposal after every offered time has expired", () => {
  const teacher = read("assets/education-teacher-lesson-requests.js");
  const migration = read("supabase/migrations/20261214130000_idea_lab_education_expire_stale_time_proposals.sql");
  assert.match(teacher, /hasFutureOfferedOption/);
  assert.match(teacher, /Barcha taklif qilingan vaqtlar o‘tgan\. Yangi vaqtlar yuborishingiz mumkin\./);
  assert.match(teacher, /proposal\.status === "pending" && !hasFutureOfferedOption/);
  assert.match(teacher, /Yangi vaqtlarni taklif qilish/);
  assert.match(migration, /set status='cancelled'[\s\S]*?p\.status='pending'/);
  assert.match(migration, /o\.status='offered'[\s\S]*?o\.starts_at > pg_catalog\.clock_timestamp\(\)/);
  assert.match(migration, /p\.status in \('pending','selected'\)/);
  assert.match(migration, /grant execute on function public\.idea_lab_teacher_propose_education_lesson_times/);
});


test("teacher lesson request inbox supports keyword search and status filtering", () => {
  const teacher = read("assets/education-teacher-lesson-requests.js");
  assert.match(teacher, /teacher-request-search/);
  assert.match(teacher, /teacher-request-status-filter/);
  assert.match(teacher, /O‘quvchi yoki dars nomi bo‘yicha qidirish/);
  assert.match(teacher, /\[\["", "Barcha holatlar"\], \["pending"/);
  assert.match(teacher, /\["accepted", "Qabul qilingan"\]/);
  assert.match(teacher, /\["declined", "Rad etilgan"\]/);
  assert.match(teacher, /\["withdrawn", "Bekor qilingan"\]/);
  assert.match(teacher, /card\.dataset\.status = request\.status/);
  assert.match(teacher, /card\.textContent\.toLocaleLowerCase\("uz"\)\.includes\(query\)/);
  assert.match(teacher, /card\.hidden = !matches/);
  assert.match(teacher, /grid-template-columns:repeat\(auto-fit/);
});


test("learner lesson request history supports keyword search and status filtering", () => {
  const student = read("assets/education-student-lesson-requests.js");
  assert.match(student, /student-request-search/);
  assert.match(student, /student-request-status-filter/);
  assert.match(student, /Ustoz yoki dars nomi bo‘yicha qidirish/);
  assert.match(student, /\[\["", "Barcha holatlar"\], \["pending"/);
  assert.match(student, /\["accepted", "Ustoz qabul qilgan"\]/);
  assert.match(student, /\["declined", "Ustoz rad etgan"\]/);
  assert.match(student, /\["withdrawn", "Bekor qilingan"\]/);
  assert.match(student, /card\.dataset\.status = request\.status/);
  assert.match(student, /card\.textContent\.toLocaleLowerCase\("uz"\)\.includes\(query\)/);
  assert.match(student, /card\.hidden = !matches/);
  assert.match(student, /grid-template-columns:repeat\(auto-fit/);
});
