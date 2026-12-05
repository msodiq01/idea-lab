"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = (name) => fs.readFileSync(path.join(root, name), "utf8");

const page = read("career.html");
const server = read("assets/idea-careers-server.js");
const data = read("assets/idea-data.js");
const resumeMigration = read("supabase/migrations/20261125180000_idea_app_job_seeker_profiles.sql");
const employerGate = read("supabase/migrations/20261125190000_idea_app_employer_verification_gate.sql");
const employerModeration = read("supabase/migrations/20261125200000_idea_app_employer_moderation.sql");
const jobModeration = read("supabase/migrations/20261125230000_idea_app_job_vacancy_moderation.sql");
const activityMigration = read("supabase/migrations/20261125220000_idea_app_job_application_notifications.sql");
const interviewActivityMigration = read("supabase/migrations/20261130133429_allow_interview_job_activity_status.sql");
const jobPostRpcMigration = read("supabase/migrations/20261130134322_harden_job_post_rpc_signature_and_description_validation.sql");
const candidateAccess = read("supabase/migrations/20261125240000_idea_app_candidate_resume_access.sql");
const jobChatMigration = read("supabase/migrations/20261128130000_idea_app_job_application_chat.sql");

function scriptSources(html) {
  return Array.from(html.matchAll(/<script[^>]*src=["']([^"']+)["'][^>]*>/g), match => match[1].split('?')[0]);
}


test("all local JavaScript assets loaded by career page parse without syntax errors", () => {
  const localScripts = scriptSources(page).filter(source => source.startsWith("assets/") && source.endsWith(".js"));
  assert.ok(localScripts.length > 0, "career page must load local JavaScript modules");
  for (const source of localScripts) {
    assert.doesNotThrow(() => new vm.Script(read(source)), source + " must parse");
  }
});

test("career route loads shared auth, data and career server modules in order", () => {
  const scripts = scriptSources(page);
  for (const item of ["assets/idea-auth.js", "assets/idea-data.js", "assets/idea-careers-server.js"]) {
    assert.ok(scripts.includes(item), item);
  }
  assert.ok(scripts.indexOf("assets/idea-data.js") < scripts.indexOf("assets/idea-careers-server.js"));
});

test("seeker and employer flows are distinct and resume matching is present", () => {
  assert.match(page, /id="modeSeeker"/);
  assert.match(page, /id="modeEmployer"/);
  assert.match(page, /id="jobSeekerResumeForm"/);
  assert.match(page, /id="matchingJobs"/);
  assert.match(server, /setCareerMode\("seeker"\)/);
  assert.match(server, /setCareerMode\("employer"\)/);
  for (const method of ["getMyJobSeekerProfile", "upsertJobSeekerProfile", "listMatchingJobs"]) {
    assert.match(data, new RegExp(method + "\\s*\\("));
  }
});

test("resume data is private and matching uses published vacancies only", () => {
  assert.match(resumeMigration, /alter table idea_app\.job_seeker_profiles enable row level security/i);
  assert.match(resumeMigration, /user_id = \(select auth\.uid\(\)\)/i);
  assert.match(resumeMigration, /security invoker/i);
  assert.match(resumeMigration, /idea_lab_public_job_directory/i);
});

test("employers cannot self-activate organizations or publish vacancies", () => {
  assert.match(employerGate, /pending_review/i);
  assert.match(employerGate, /already verified public organization/i);
  assert.match(employerModeration, /idea_lab_review_organization/i);
  assert.match(jobModeration, /guard_job_publication/i);
  assert.match(jobModeration, /Vacancy publication requires moderator approval/i);
  assert.match(jobModeration, /idea_lab_review_job_post/i);
});

test("job applications create private notifications for participants", () => {
  assert.match(activityMigration, /alter table idea_app\.job_application_activity enable row level security/i);
  assert.match(activityMigration, /recipient_id=\(select auth\.uid\(\)\)/i);
  assert.match(activityMigration, /security definer/i);
  assert.match(data, /listMyJobActivity\s*\(/);
  assert.match(data, /markJobActivityRead\s*\(/);
});

test("vacancies with an existing application cannot be applied to again", () => {
  assert.match(server, /appliedJobIds=new Set\(\)/);
  assert.match(server, /appliedJobIds\.has\(job\.id\)/);
  assert.match(server, /apply\.disabled=alreadyApplied/);
  assert.match(server, /appliedJobIds=new Set\(\(Array\.isArray\(r\.data\)\?r\.data:\[\]\)\.map\(item=>item\.job_post_id\)/);
});

test("candidate resumes are visible to employers only after application", () => {
  assert.match(candidateAccess, /job_seeker_profiles_applied_employer_read/i);
  assert.match(candidateAccess, /a\.applicant_id=job_seeker_profiles\.user_id/i);
  assert.match(candidateAccess, /j\.created_by=\(select auth\.uid\(\)\)/i);
  assert.match(server, /candidate_experience_summary/);
});

const closedJobAccessMigration = read("supabase/migrations/20261126160000_idea_app_closed_job_read_applicants_only.sql");

test("closed vacancies are visible only to applicants, owners and moderators", () => {
  assert.match(closedJobAccessMigration, /status\s*=\s*'closed'/i);
  assert.match(closedJobAccessMigration, /a\.job_post_id\s*=\s*job_posts\.id/i);
  assert.match(closedJobAccessMigration, /a\.applicant_id\s*=\s*\(select auth\.uid\(\)\)/i);
  assert.match(closedJobAccessMigration, /drop policy if exists job_posts_select_closed_for_authenticated/i);
});

test("async employer, resume and vacancy form handlers await actions and recover from errors", () => {
  assert.match(server, /try\s*\{\s*await createEmployerOrganization\(event\);\s*\}\s*catch/);
  assert.match(server, /try\s*\{\s*await saveResume\(event\);\s*\}\s*catch/);
  assert.match(server, /try\s*\{\s*await createJob\(event\);\s*\}\s*catch/);
  assert.match(server, /resumeSaveStatus.*Rezyumeni saqlashda xatolik/s);
});

const careerIndexMigration = read("supabase/migrations/20261126161000_idea_app_career_foreign_key_indexes.sql");

test("career foreign keys have covering indexes", () => {
  assert.match(careerIndexMigration, /job_posts_organization_idx/i);
  assert.match(careerIndexMigration, /job_application_activity_application_idx/i);
  assert.match(careerIndexMigration, /job_application_activity_actor_idx/i);
  assert.match(careerIndexMigration, /create index if not exists/i);
});

test("homepage and career page contain no duplicate IDs or broken local anchors", () => {
  for (const [name, html] of [["index.html", read("index.html")], ["career.html", page]]) {
    const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(match => match[1]);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
    assert.deepEqual([...new Set(duplicates)], [], name + " must not contain duplicate IDs");
    const anchors = [...html.matchAll(/\\bhref=["']#([^"']+)["']/g)].map(match => match[1]);
    const missing = [...new Set(anchors.filter(anchor => !ids.includes(anchor)))];
    assert.deepEqual(missing, [], name + " must not contain broken local anchors");
  }
});

const withdrawnResumeAccessMigration = read("supabase/migrations/20261126170000_idea_app_withdrawn_resume_access.sql");

test("candidate resume access ends when the candidate withdraws an application", () => {
  assert.match(withdrawnResumeAccessMigration, /drop policy if exists job_seeker_profiles_applied_employer_read/i);
  assert.match(withdrawnResumeAccessMigration, /create policy job_seeker_profiles_applied_employer_read/i);
  assert.match(withdrawnResumeAccessMigration, /a\.status\s*<>\s*'withdrawn'/i);
  assert.match(withdrawnResumeAccessMigration, /a\.applicant_id=job_seeker_profiles\.user_id/i);
  assert.match(withdrawnResumeAccessMigration, /j\.created_by=\(select auth\.uid\(\)\)/i);
});

const applicationTransitions = read("supabase/migrations/20261126171000_idea_app_job_application_status_transitions.sql");

test("job application status transitions are one-way and participant-authorized", () => {
  assert.match(applicationTransitions, /old\.status\s*<>\s*'submitted'/i);
  assert.match(applicationTransitions, /v_actor\s*=\s*old\.applicant_id\s+and\s+new\.status\s*=\s*'withdrawn'/i);
  assert.match(applicationTransitions, /v_actor\s*=\s*v_owner\s+and\s+new\.status\s+in\s*\('accepted',\s*'declined'\)/i);
  assert.match(applicationTransitions, /before update of status on idea_app\.job_applications/i);
  assert.match(applicationTransitions, /security definer/i);
});

const withdrawnApplicationAccessMigration = read("supabase/migrations/20261126172000_idea_app_withdrawn_application_visibility.sql");

test("withdrawn applications and their private message are hidden from employers by RLS", () => {
  assert.match(withdrawnApplicationAccessMigration, /drop policy if exists job_applications_select_participant/i);
  assert.match(withdrawnApplicationAccessMigration, /create policy job_applications_select_participant/i);
  assert.match(withdrawnApplicationAccessMigration, /applicant_id\s*=\s*\(select auth\.uid\(\)\)/i);
  assert.match(withdrawnApplicationAccessMigration, /status\s*<>\s*'withdrawn'/i);
  assert.match(withdrawnApplicationAccessMigration, /j\.created_by\s*=\s*\(select auth\.uid\(\)\)/i);
});

test("application notifications are visible in both seeker and employer modes", () => {
  assert.match(server, /myActivity\.dataset\.careerFlow="both"/);
  assert.match(server, /node\.hidden=false/);
  assert.match(server, /document\.querySelectorAll\("\[data-career-flow\]"\)/);
  assert.match(server, /loadMyActivity\(\)/);
});

const organizationRpcSecurity = read("supabase/migrations/20261128071000_restrict_org_create_rpc.sql");

test("organization creation RPC is executable only by authenticated users", () => {
  assert.ok(organizationRpcSecurity.includes("revoke all on function public.idea_lab_create_active_organization(text,text,text,text,text,text,text) from public, anon"));
  assert.ok(organizationRpcSecurity.includes("grant execute on function public.idea_lab_create_active_organization(text,text,text,text,text,text,text) to authenticated"));
});

test("vacancy form provides a safe preview and clear salary examples", () => {
  assert.match(page, /jobPreviewButton/);
  assert.match(page, /120 000 so‘m/);
  assert.match(server, /function showJobPreview/);
  assert.match(server, /preview\.append\(body\)/);
});


test("vacancy form validates inputs, prevents duplicate submits and preserves drafts", () => {
  assert.match(server, /if\(jobSubmitInFlight\)return/);
  assert.match(server, /jobSubmitInFlight=true/);
  assert.match(server, /jobSubmitInFlight=false/);
  assert.match(server, /localStorage\.setItem\(jobDraftKey/);
  assert.match(server, /localStorage\.getItem\(jobDraftKey/);
  assert.match(server, /clearJobDraft\(\)/);
  assert.match(server, /restoreJobOrganizationDraft\(\)/);
  assert.match(server, /Vakansiya nomi 3–100 belgi bo‘lishi kerak/);
  assert.match(server, /Tavsif 40–3000 belgi bo‘lishi kerak/);
  assert.match(server, /input\.experienceYearsMin<0\|\|input\.experienceYearsMin>50/);
});


test("vacancy empty state never clears external vacancy cards", () => {
  assert.match(server, /emptyNotice\.className="empty"/);
  assert.doesNotMatch(server, /if\(!visible\.length\)\{empty\(jobList/);
});

test("sourced announcements render inside the active vacancy catalogue and share its filters", () => {
  const external = read("assets/idea-external-vacancies.js");
  assert.match(external, /window\.IDEALAB_EXTERNAL_VACANCIES = jobs/);
  assert.match(external, /window\.IDEALAB_BUILD_EXTERNAL_VACANCY_CARD = buildCard/);
  assert.doesNotMatch(external, /new MutationObserver/);
  assert.match(server, /const externalJobs=Array\.isArray\(window\.IDEALAB_EXTERNAL_VACANCIES\)/);
  assert.match(server, /const externalVisible=externalJobs\.filter/);
  assert.ok(server.includes('kind:"external"'));
  assert.match(server, /updateCounts\(visible\.length\)/);
  assert.match(server, /Tashqi e’lon — ish o‘rni holati ish beruvchi bilan qayta tasdiqlanmagan/);
});

test("signed-out users still see employer, application and notification panel states", () => {
  assert.ok(server.includes("async function renderSignedOutCareerPanels()"));
  assert.ok(server.includes("await Promise.all([loadOrganizations(),loadOwnedJobs(),loadMyApplications(),loadMyActivity()])"));
  assert.ok(server.includes("await renderSignedOutCareerPanels()"));
  const modeSetter = server.slice(server.indexOf("function setCareerMode"), server.indexOf('  $("careerWorkspaceTabs")?.addEventListener'));
  assert.ok(modeSetter.includes("if(orgPanel){orgPanel.hidden=false"));
  assert.ok(modeSetter.includes("if(jobPanel){jobPanel.hidden=false"));
});

const matchingQualityMigration = read("supabase/migrations/20261130130000_improve_career_vacancy_matching_quality.sql");

test("vacancy matching uses normalized whole-phrase role and skill matching", () => {
  assert.match(matchingQualityMigration, /security invoker/i);
  assert.match(matchingQualityMigration, /position\(' '\|\|btrim\(n\.role_norm\)/i);
  assert.doesNotMatch(matchingQualityMigration, /lower\(roles\.role\) like '%'\|\|lower\(j\.title\)/i);
  assert.match(matchingQualityMigration, /required_skills/i);
  assert.match(matchingQualityMigration, /candidate_text/i);
  assert.match(matchingQualityMigration, /experience_summary/i);
  assert.match(matchingQualityMigration, /education_summary/i);
  assert.match(matchingQualityMigration, /region_label/i);
  assert.match(matchingQualityMigration, /district_label/i);
  assert.match(matchingQualityMigration, /where role_hit or skill_hits>0/i);
  assert.match(matchingQualityMigration, /order by w\.score desc,w\.published_at desc/i);
});

test("matching RPC remains private to authenticated users", () => {
  assert.match(matchingQualityMigration, /revoke all on function public\.idea_lab_list_matching_jobs\(\) from public,anon/i);
  assert.match(matchingQualityMigration, /grant execute on function public\.idea_lab_list_matching_jobs\(\) to authenticated/i);
});

  
test("interview status notifications accept the interview state in the database", () => {
  assert.match(interviewActivityMigration, /job_application_activity_to_status_check/i);
  assert.match(interviewActivityMigration, /'submitted'.*'interview'.*'accepted'.*'declined'.*'withdrawn'/s);
});

test("vacancy description length is consistent across form, server and data gateway", () => {
  assert.match(page, /id="jobDescription" required minlength="40" maxlength="3000"/);
  assert.match(server, /Tavsif 40–3000 belgi bo‘lishi kerak/);
  assert.ok(data.includes("!requiredText(input.description, 40, 3000)"));
});

test("mobile vacancy cards use a single column and readable text contrast", () => {
  const css = read("assets/idea-career-studio.css");
  assert.ok(css.includes("#career-section #jobList.cards"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr)!important"));
  assert.ok(css.includes("#career-section #jobList>.card h3"));
  assert.ok(server.includes("applyVacancyCardPresentation();"));
});

test("career workspace tabs synchronize seeker and employer actions", () => {
  assert.match(server, /careerWorkspaceTabs.*addEventListener/s);
  assert.ok(server.includes('button.hidden=active==="employer"'));
  assert.doesNotMatch(server, /resumeAiConsent|resumeAiResult|resumeForAI/);
});


test("all generated Career Studio cards receive a shared readable contrast class", () => {
  assert.match(server, /node\.className="card career-card"/);
  const css = read("assets/idea-career-studio.css");
  assert.ok(css.includes("main.wrap .career-card h3"));
  assert.ok(css.includes("main.wrap .career-card p"));
  assert.ok(css.includes("main.wrap .career-card a"));
});


test("external vacancies share the active catalogue filters and sorting instead of bypassing them", () => {
  assert.doesNotMatch(server, /Poyabzal ishlab chiqarish fabrikasiga ishga taklif/);
  assert.doesNotMatch(server, /HR Specialist — kadrlar bo‘yicha mutaxassis/);
  assert.match(server, /const entries=\[/);
  assert.match(server, /entries\.sort/);
  const external = read("assets/idea-external-vacancies.js");
  assert.match(external, /Online Academic Support — o‘qituvchi assistenti/);
  assert.match(external, /Jacobs savdo vakili/);
  assert.match(external, /Qoraqalpog‘iston Respublikasi/);
  assert.match(external, /Manba 03\.12\.2026 kuni tekshirildi/);
});

test("vacancy statistics count all sourced listings and only count filtered cards as visible", () => {
  assert.match(server, /const allExternal=Array\.isArray\(window\.IDEALAB_EXTERNAL_VACANCIES\)/);
  assert.match(server, /visibleExternalCount=jobList\.querySelectorAll/);
  assert.match(server, /statsJobs=jobs\.filter\(job=>!isTestVacancy\(job\)\)\.concat\(externalStats\)/);
});


test("career catalogue keeps an accessible empty state when no filter matches", () => {
  assert.match(server, /if\(!entries\.length\)/);
  assert.match(server, /emptyNotice\.className="empty"/);
});


test("job post RPC exposes one complete validated signature", () => {
  assert.match(jobPostRpcMigration, /drop function if exists public\.idea_lab_create_job_post/g);
  assert.match(jobPostRpcMigration, /p_description is null or char_length\(btrim\(p_description\)\) not between 40 and 3000/);
  assert.match(jobPostRpcMigration, /p_contact_name text/);
  assert.match(jobPostRpcMigration, /p_contact_phone text/);
  assert.ok(page.includes("idea-data.js?v=20261202-employer-edit-1"));
});


test("all Career Studio card grids stack on narrow screens without relying on shell injection", () => {
  const css = read("assets/idea-career-studio.css");
  assert.ok(css.includes("main.wrap .cards{"));
  assert.ok(css.includes("grid-template-columns:minmax(0,1fr)!important"));
  assert.ok(css.includes("main.wrap .cards>.card"));
  assert.ok(read("career.html").includes("idea-shell.css?v=20261130-career-audit-1"));
  assert.ok(read("career.html").includes("idea-shell.js?v=20261130-career-audit-1"));
});


test("employer vacancy editing uses a validated server RPC and sends edits back through moderation", () => {
  const migration = read("supabase/migrations/20261202110000_idea_app_employer_vacancy_editing.sql");
  assert.ok(data.includes("updateJobPost(input = {})"));
  assert.ok(data.includes("idea_lab_update_job_post"));
  assert.ok(server.includes("ilVacancyEditForm"));
  assert.ok(server.includes("Qayta ko‘rib chiqishga yuborish"));
  assert.match(migration, /security definer/i);
  assert.ok(migration.includes("j.created_by=auth.uid()"));
  assert.ok(migration.includes("status='pending_review'"));
  assert.ok(migration.includes("idea_private.has_job_application(id)"));
  assert.match(migration, /already has applications/i);
});

test("reopening a closed vacancy requests moderator review instead of direct publication", () => {
  const migration = read("supabase/migrations/20261202110000_idea_app_employer_vacancy_editing.sql");
  assert.ok(server.includes('const nextStatus=job.status==="published"?"closed":"pending_review";'));
  assert.ok(migration.includes("p_status='pending_review' and j.status='closed'"));
  assert.ok(migration.includes("status in ('closed','pending_review') and idea_private.has_job_application(id)"));
});


test("employer application centre supports vacancy filtering, quick status chips and one-tap reset", () => {
  assert.ok(server.includes('id="ilCentralApplicationVacancy"'));
  assert.ok(server.includes('id="ilCentralApplicationQuickFilters"'));
  assert.ok(server.includes('id="ilClearCentralApplicationFilters"'));
  assert.ok(server.includes('item.job_post_id===vacancy'));
  assert.ok(server.includes('aria-pressed'));
  assert.ok(server.includes('renderCentralApplications();'));
  assert.ok(read("assets/idea-career-studio.css").includes(".il-app-filter-chip.is-active"));
  assert.ok(read("assets/idea-career-studio.css").includes("@media(max-width:760px)"));
});


test("external matching requires a real role-title match and considers salary expectations", () => {
  const start = server.indexOf("function normalizeMatchText");
  const end = server.indexOf("function renderExternalMatches", start);
  assert.ok(start >= 0 && end > start, "external scoring helpers must be present");
  const sandbox = { clean: value => String(value ?? "").trim() };
  vm.runInNewContext(server.slice(start, end) + ";globalThis.scoreExternalVacancy=scoreExternalVacancy;", sandbox);
  const profile = { desired_roles:["administrator"], skill_tags:[], experience_years:0, city:"", employment_types:[], min_salary_uzs:5000000 };
  const falseRole = sandbox.scoreExternalVacancy({title:"Marketing bo‘yicha yordamchi",details:"Administrator bilan ishlash tajribasi",experience:"Tajriba talab qilinmaydi",pay:"7 500 000–9 000 000 so‘m"}, profile);
  assert.equal(falseRole.score, 15, "a role mentioned only in details must not earn role-title points");
  assert.ok(falseRole.reasons.some(reason => reason.includes("Maosh kutilmangizga mos")));
  const lowSalaryJob = {title:"Administrator",details:"Mijozlar bilan ishlash",experience:"Tajriba talab qilinmaydi",pay:"3 000 000–4 000 000 so‘m"};
  const exactRole = sandbox.scoreExternalVacancy(lowSalaryJob, profile);
  const sameJobWithoutSalaryPreference = sandbox.scoreExternalVacancy(lowSalaryJob, {...profile,min_salary_uzs:0});
  assert.ok(exactRole.score < sameJobWithoutSalaryPreference.score, "a salary below the stated minimum should lower the same vacancy's score");
  assert.ok(exactRole.reasons.some(reason => reason.includes("kutilmangizdan past")));
});

test("external matching accepts exact role phrases and avoids partial-word false positives", () => {
  const start = server.indexOf("function normalizeMatchText");
  const end = server.indexOf("function renderExternalMatches", start);
  const sandbox = { clean: value => String(value ?? "").trim() };
  vm.runInNewContext(server.slice(start, end) + ";globalThis.scoreExternalVacancy=scoreExternalVacancy;", sandbox);
  const profile = { desired_roles:["admin"], skill_tags:[], experience_years:0, city:"", employment_types:[] };
  const score = sandbox.scoreExternalVacancy({title:"Administrator",details:"",experience:"",pay:""}, profile);
  assert.equal(score.score, 0, "admin must not match administrator as a substring");
  const exact = sandbox.scoreExternalVacancy({title:"Admin",details:"",experience:"",pay:""}, profile);
  assert.equal(exact.score, 35);
});

test("career matching respects seeker availability and preferred employment types", () => {
  assert.match(server, /availability_status:\$\("resumeAvailability"\)\?\.value\|\|"open"/);
  assert.match(server, /if\(profile\.availability_status==="unavailable"\)/);
  assert.match(server, /employment_types:Array\.from\(\$\("resumeEmploymentTypes"\)/);
  assert.match(server, /const typeSignals=\{/);
  assert.match(server, /Bandlik turi mos:/);
});

test("seeker cabinet consolidates resume readiness, applications, notifications and matching shortcuts", () => {
  assert.match(server, /id="ilSeekerCabinetOverview"/);
  assert.match(server, /id="ilSeekerResumePercent"/);
  assert.match(server, /id="ilSeekerApplicationCount"/);
  assert.match(server, /id="ilSeekerUnreadCount"/);
  assert.match(server, /data-seeker-cabinet-target="resume"/);
  assert.match(server, /data-seeker-cabinet-target="matches"/);
  assert.match(server, /data-seeker-cabinet-target="applications"/);
  assert.match(server, /data-seeker-cabinet-target="activity"/);
  assert.match(server, /function updateSeekerCabinet\(/);
  assert.match(server, /seekerUnreadCount=\(Array\.isArray\(r\.data\)\?r\.data:\[\]\)\.filter\(item=>!item\.read_at\)\.length/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /\.il-seeker-overview-grid/);
  assert.match(css, /data-career-workspace="seeker"\] #ilSeekerCabinetOverview/);
  assert.match(css, /data-career-workspace="cabinet"\] #ilSeekerCabinetOverview/);
  assert.match(css, /@media\(max-width:640px\)\{body\.career-page \.il-seeker-overview-grid/);
});

test("seeker catalogue order is resume, matching, filters, then all vacancy cards", () => {
  const resumeIndex = page.indexOf('<section class="section" id="resume-section"');
  const catalogueIndex = page.indexOf('<section class="section il-vacancy-hub-v2" id="career-section"');
  assert.ok(resumeIndex >= 0 && catalogueIndex > resumeIndex, "vacancy catalogue must remain a sibling after the resume section");
  assert.doesNotMatch(server, /matchingSection\\.insertAdjacentElement\\("afterend",section\\)/);
  const orderBlock = server.slice(server.indexOf('const careerHead=section.querySelector'), server.indexOf('section.style.display="block";'));
  assert.ok(orderBlock.indexOf('careerHead.insertAdjacentElement("afterend",filterHeading)') >= 0);
  assert.ok(orderBlock.indexOf('filterHeading.insertAdjacentElement("afterend",vacancyFilters)') < orderBlock.indexOf('vacancyFilters.insertAdjacentElement("afterend",vacancySummary)'));
  assert.ok(orderBlock.indexOf('vacancyFilters.insertAdjacentElement("afterend",vacancySummary)') < orderBlock.indexOf('vacancySummary.insertAdjacentElement("afterend",jobList)'));
  assert.match(orderBlock, /Vakansiyalarni filtrlash/);
  assert.match(page, /<h2>Barcha ishlar<\/h2>/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /\.il-vacancy-filter-heading/);
});


test("employer workspace hides the seeker-only vacancy filter panel without hiding the catalogue", () => {
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /data-career-workspace="employer"\] #career-section \.il-vacancy-filter-heading/);
  assert.match(css, /data-career-workspace="employer"\] #career-section \.searchrow\{display:none!important\}/);
  assert.match(css, /The public vacancy catalogue stays visible in every workspace/);
});


test("seeker application history supports accessible status filters and live result counts", () => {
  assert.match(server, /il-seeker-application-filters/);
  assert.match(server, /Arizalarni holati bo‘yicha saralash/);
  assert.match(server, /button\.dataset\.status===selected/);
  assert.match(server, /aria-pressed/);
  assert.match(server, /aria-live/);
  assert.match(server, /node\.dataset\.applicationStatus=item\.status/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /il-seeker-application-filters/);
  assert.match(css, /\[data-application-status\]\[hidden\]/);
});


test("resume form uses a clear professional hierarchy and responsive low-friction fields", () => {
  assert.match(page, /resume-form-intro/);
  assert.match(page, /SIZNING KASBIY PROFILINGIZ/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /#jobSeekerResumeForm \.form-grid/);
  assert.match(css, /resume-form-intro-icon/);
  assert.match(css, /employment-choices\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /resumeSaveStatus/);
});


test("resume form groups personal details, career direction, experience and work conditions", () => {
  const resumeForm = page.slice(page.indexOf('<form id="jobSeekerResumeForm">'), page.indexOf('</form>', page.indexOf('<form id="jobSeekerResumeForm">')));
  assert.equal((resumeForm.match(/class="resume-group-heading"/g)||[]).length, 4);
  assert.match(resumeForm, /Shaxsiy ma’lumotlar/);
  assert.match(resumeForm, /Kasbiy yo‘nalish/);
  assert.match(resumeForm, /Tajriba va ta’lim/);
  assert.match(resumeForm, /Ish shartlari/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /\.resume-group-heading/);
});


test("resume form shows a live completion meter synced with the seeker cabinet readiness score", () => {
  assert.match(page, /id="resumeProgressValue"/);
  assert.match(page, /id="resumeProgressBar"/);
  assert.match(page, /id="resumeProgressHint"/);
  assert.match(server, /\["resumeProgressValue","resumeProgressBar","resumeProgressHint"\]/);
  assert.match(server, /\["ilSeekerResumePercent","ilSeekerResumeProgress","ilSeekerResumeHint"\]/);
  assert.match(server, /checks\.filter\(Boolean\)\.length/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /\.resume-progress-track/);
  assert.match(css, /#resumeProgressBar/);
});


test("resume guidance identifies the next incomplete field and offers a direct focus action", () => {
  assert.match(page, /id="resumeNextStep"/);
  assert.match(page, /id="resumeNextTitle"/);
  assert.match(page, /id="resumeNextDescription"/);
  assert.match(page, /id="resumeNextButton"/);
  assert.match(server, /const guidance=\[/);
  assert.match(server, /const nextIndex=checks\.findIndex\(done=>!done\)/);
  assert.match(server, /scrollIntoView\(\{behavior:"smooth",block:"center"\}\)/);
  assert.match(server, /Rezyumening 7 ta asosiy bo‘limi to‘liq/);
  assert.match(read("assets/idea-career-studio.css"), /\.resume-next-step/);
});

test("resume editing clearly warns about unsaved changes and resets after loading saved data", () => {
  assert.match(server, /resumeSavedSnapshot=null/);
  assert.match(server, /function resumeSnapshot\(\)/);
  assert.match(server, /function updateResumeDirtyStatus\(\)/);
  assert.match(server, /Saqlanmagan o‘zgarishlar bor/);
  assert.match(server, /Barcha o‘zgarishlar saqlangan/);
  assert.match(server, /resumeSavedSnapshot=resumeSnapshot\(\)/);
  assert.match(server, /updateResumeDirtyStatus\(\)/);
});


test("resume readiness measures seven profile sections and accepts zero years of experience", () => {
  assert.match(server, /function getResumeProgressChecks\(\)/);
  assert.match(server, /Boolean\(clean\(\$\("resumeCity"\)\?\.value\)\)/);
  assert.match(server, /splitTags\(\$\("resumeSkills"\)\?\.value\|\|""/);
  assert.match(server, /Boolean\(clean\(\$\("resumeEducation"\)\?\.value\)\)/);
  assert.match(server, /Number\.isInteger\(years\)&&years>=0&&years<=50/);
  assert.match(server, /const checks=getResumeProgressChecks\(\)/);
  assert.match(server, /getResumeProgressChecks\(\)\.findIndex/);
  const progressBlock=server.slice(server.indexOf("function updateSeekerCabinet"),server.indexOf("let seekerApplicationCount"));
  assert.match(progressBlock, /completed\+" \/ 7 ta asosiy bo‘lim to‘ldirilgan/);
  assert.match(progressBlock, /resumeEmploymentTypes/);
});

test("resume labels clearly mark optional fields and explain zero-experience entry", () => {
  assert.match(page, /resumeCity[^\n]*ixtiyoriy/);
  assert.match(page, /resumeSkills[^\n]*ixtiyoriy/);
  assert.match(page, /resumeEducation[^\n]*ixtiyoriy/);
  assert.match(page, /Tajribangiz bo‘lmasa, 0 ni qoldiring/);
});

test("application message counter guides length and prevents too-short submissions", () => {
  assert.match(server, /id="ilApplyMessageCount"/);
  assert.match(server, /id="ilApplyMessageHint"/);
  assert.match(server, /id="ilApplySubmit" type="submit" disabled/);
  assert.match(server, /function updateApplyMessageState\(\)/);
  assert.match(server, /length<10\|\|length>2000/);
  assert.match(server, /Xabar 10–2000 belgidan iborat bo‘lishi kerak/);
  assert.match(server, /updateApplyMessageState\(\)/);
  assert.match(read("assets/idea-career-studio.css"), /\.il-apply-message-meta/);
});

test("job application withdrawal requires explicit confirmation and supports cancellation", () => {
  assert.match(server, /il-withdraw-confirm/);
  assert.match(server, /Arizani qaytarib olishni tasdiqlaysizmi/);
  assert.match(server, /Ha, qaytarib olish/);
  assert.match(server, /Yo‘q, qoldirish/);
  assert.match(server, /aria-expanded/);
  assert.match(server, /confirmButton\.addEventListener\("click"/);
  assert.match(server, /cancelButton\.addEventListener\("click"/);
  assert.match(read("assets/idea-career-studio.css"), /\.il-withdraw-confirm/);
});


test("career application chat is available to application participants with safe RPC permissions", () => {
  for (const method of ["listMyJobChats", "listJobChatMessages", "sendJobChatMessage"]) {
    assert.match(data, new RegExp(method + "\\s*\\("));
  }
  assert.match(server, /function attachJobChat/);
  assert.match(server, /activeMode==="employer"\?"Nomzod bilan muloqot":"Ish beruvchi bilan muloqot"/);
  assert.match(server, /data\.listJobChatMessages\(applicationId\)/);
  assert.match(server, /if\(loading\)return false/);
  assert.match(server, /const loaded=await loadMessages\(\);if\(loaded\)panel\.dataset\.loaded="true"/);
  assert.match(server, /if\(!entries\.length\)\{empty\(messages,"Hozircha xabar yo‘q\. Birinchi xabarni yuborishingiz mumkin\."\);return true;\}/);
  assert.match(server, /const hasExistingMessages=!!messages\.querySelector\("\.il-job-chat-bubble"\)/);
  assert.match(server, /if\(hasExistingMessages\)status\.textContent="Yangilash amalga oshmadi: "\+errorText\(result\)/);
  assert.match(server, /data\.sendJobChatMessage\(applicationId,body\)/);
  assert.match(server, /if\(!\["withdrawn","declined"\]\.includes\(item\.status\)\)attachJobChat/);
  assert.match(server, /il-job-chat-messages/);
  assert.match(server, /Xabar yuborildi/);
  assert.match(server, /il-job-chat-privacy/);
  assert.match(server, /telefon raqami, uy manzili, parol yoki pasport ma’lumotlarini yubormang/);
  assert.match(read("assets/idea-career-studio.css"), /\.il-job-chat-privacy/);
  assert.match(jobChatMigration, /sender_id=\(select auth\.uid\(\)\)/i);
  assert.match(jobChatMigration, /a\.applicant_id=auth\.uid\(\) or j\.created_by=auth\.uid\(\)/i);
  assert.match(jobChatMigration, /char_length\(btrim\(p_body\)\) not between 1 and 2000/i);
  assert.match(jobChatMigration, /grant execute on function public\.idea_lab_send_job_chat_message\(uuid,text\) to authenticated/i);
  assert.match(read("assets/idea-career-studio.css"), /\.il-job-chat-panel/);
});


test("vacancy placement CTA opens employer workspace before scrolling to the form", () => {
  assert.match(page, /id="openJobPostForm"[^>]*data-career-flow="employer"/);
  assert.match(page, /<button class="btn green" id="openJobPostForm"[^>]*>Vakansiya joylash<\/button>/);
  const handler = server.slice(server.indexOf('$("openJobPostForm")'), server.indexOf('const resumeForm='));
  assert.match(handler, /setCareerMode\("employer"\)/);
  assert.match(handler, /panel\.hidden=false/);
  assert.match(handler, /loadOrganizations\(\)/);
  assert.match(handler, /jobPanel\?\.scrollIntoView/);
});


test("employer workspace buttons have an early inline fallback and refresh the Career script cache", () => {
  assert.ok(page.includes("window.IDEALAB_CAREER_OPEN_EMPLOYER=function(targetId)"));
  assert.ok(!page.includes('onclick="return window.IDEALAB_CAREER_OPEN_EMPLOYER'));
  assert.ok(page.includes("idea-careers-server.js?v=20261205-match-catalog-fallback-1"));
});

test("vacancy posting panel has clear steps and responsive employer form styling", () => {
  assert.match(page, /id="jobFormPanel"[^>]*il-job-post-panel|class="panel il-job-post-panel" id="jobFormPanel"/);
  assert.match(page, /il-job-post-steps/);
  assert.match(page, /Tashkilot/);
  assert.match(page, /Vakansiya/);
  assert.match(page, /Tekshirish/);
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /\.il-job-post-steps/);
  assert.match(css, /@media\(max-width:680px\)/);
});

test("external vacancy salary filters parse space-grouped UZS amounts and million units", () => {
  assert.ok(server.includes("const externalSalary=job=>"));
  assert.ok(server.includes('\\d{1,3}(?:[\\s\\u00a0]\\d{3})+'));
  assert.ok(server.includes('replace(/[\\s\\u00a0]/g,"")'));
  assert.ok(server.includes("mln|million|млн"));
});
test("Career first-time experience uses concise role choices and progressive filters", () => {
  assert.ok(page.includes("<h1>Ish topish va kuchli jamoa qurish — bitta aqlli platformada.</h1>"));
  assert.ok(page.includes("career-mode-actions"), "the original hero actions should remain");
  assert.ok(page.includes("career-hero-points"), "the original hero benefit chips should remain");
  assert.ok(!page.includes("career-workspace-tabs"), "the extra three-tab strip should be removed");
    assert.ok(page.includes('<details class="career-advanced-filters">'), "advanced vacancy filters should be collapsed by default");
  for (const id of ["jobSearch","jobLocationFilter","jobSalaryFilter","jobSort","jobFilter"]) {
    assert.ok(page.includes('id="'+id+'"'), "filter control must remain available: "+id);
  }
  assert.ok(page.includes("assets/idea-career-studio.css?v=20261205-match-skill-check-1"));
  const css = read("assets/idea-career-studio.css");
  assert.match(css, /career-mode-actions/);
  assert.match(css, /hero-actions[.]career-mode-actions/);
  assert.match(css, /display:inline-flex/);
});


test("career employer map picker stores optional validated workplace coordinates", () => {
  const map = read("assets/idea-job-map.js");
  const css = read("assets/idea-job-map.css");
  const paidFunction = read("supabase/functions/idea-vacancy-paid/index.ts");
  const migration = read("supabase/migrations/20261204130742_idea_job_map_coordinates.sql");
  assert.match(page, /data-il-location-picker/);
  assert.match(page, /id="jobLatitude"/);
  assert.match(page, /id="jobLongitude"/);
  assert.match(map, /new maplibregl\.Map\(\{container:mapElement/);
  assert.match(map, /data-il-location-open/);
  assert.match(map, /toFixed\(6\)/);
  assert.match(css, /\.il-location-picker-map/);
  assert.match(server, /latitude:clean\(\$\("jobLatitude"\)/);
  assert.match(server, /name="latitude" data-il-location-lat/);
  assert.match(data, /idea_lab_update_job_post_with_location/);
  assert.match(data, /p_latitude: latitude/);
  assert.match(paidFunction, /idea_coin_create_paid_vacancy_with_location/);
  assert.match(paidFunction, /p_longitude: vacancy\.longitude/);
  assert.match(migration, /job_posts_coordinates_pair_check/);
  assert.match(migration, /security invoker/i);
});


test("IDEA MATCH separates skills listed in the resume from vacancy requirements not yet listed", () => {
  assert.match(server, /const requiredSkills=\(Array\.isArray\(job\.required_skills\)\?job\.required_skills:\[\]\)/);
  assert.match(server, /const candidateSkills=new Set\(\(profile\.skill_tags\|\|\[\]\)\.map\(normalizeMatchText\)/);
  assert.match(server, /Rezyumeda ko‘rsatilgan/);
  assert.match(server, /Rezyumeda ko‘rsatilmagan/);
  assert.match(server, /Hozircha aniq mos ko‘nikma topilmadi/);
  assert.match(read("assets/idea-career-studio.css"), /\.career-match-skill-check/);
  assert.match(read("assets/idea-career-studio.css"), /@media\(max-width:560px\)/);
});


test("resume readiness meter measures the seven sections shown in the Career form", () => {
  assert.match(server, /function getResumeProgressChecks\(\)/);
  assert.match(server, /Boolean\(clean\(\$\("resumeCity"\)\?\.value\)\)/);
  assert.match(server, /splitTags\(\$\("resumeSkills"\)\?\.value\|\|"",30\)\.length>0/);
  assert.match(server, /Boolean\(clean\(\$\("resumeEducation"\)\?\.value\)\)/);
  assert.match(server, /const checks=getResumeProgressChecks\(\)/);
  assert.match(server, /completed\+" \/ 7 ta asosiy bo‘lim to‘ldirilgan/);
  assert.match(server, /getResumeProgressChecks\(\)\.findIndex/);
  assert.match(page, /id="resumeProgressHint">0 \/ 7 ta asosiy bo‘lim to‘ldirilgan/);
});

test("platform matching falls back to the complete public vacancy catalogue", () => {
  assert.match(server, /function scorePlatformVacancy\(job,profile\)/);
  assert.match(server, /const matchedById=new Map\(\)/);
  assert.match(server, /\(Array\.isArray\(jobs\)\?jobs:\[\]\)\.forEach/);
  assert.match(server, /if\(match\.score<25\)return/);
  assert.match(server, /Server moslik xizmati vaqtincha javob bermadi/);
  assert.match(server, /Barcha e’lonlarni pastdagi katalogdan ko‘rishingiz mumkin/);
  const start=server.indexOf("function normalizeMatchText");
  const end=server.indexOf("function renderExternalMatches",start);
  const sandbox={clean:value=>String(value??"").trim()};
  vm.runInNewContext(server.slice(start,end)+";globalThis.scorePlatformVacancy=scorePlatformVacancy;",sandbox);
  const profile={desired_roles:["administrator"],skill_tags:["excel","rus tili"],experience_years:0,city:"Samarqand",employment_types:["part_time"]};
  const role=sandbox.scorePlatformVacancy({title:"Administrator",description:"Excel bilan ishlash",required_skills:["Excel"],experience_years_min:0,region_label:"Samarqand viloyati",employment_type:"part_time"},profile);
  assert.ok(role.score>=25);
  assert.ok(role.reasons.some(reason=>reason.includes("Kasbiy yo‘nalish")));
  const unrelated=sandbox.scorePlatformVacancy({title:"Payvandchi",description:"Metall bilan ishlash",required_skills:["Payvandlash"],experience_years_min:3,region_label:"Buxoro",employment_type:"full_time"},profile);
  assert.equal(unrelated.score,0);
});

test("public vacancy visibility does not hide genuine listings because a description or skill says test", () => {
  const start=server.indexOf("function isTestVacancy");
  const end=server.indexOf("function buildExternalVacancyFallback",start);
  const sandbox={clean:value=>String(value??"").trim()};
  vm.runInNewContext(server.slice(start,end)+";globalThis.isTestVacancy=isTestVacancy;",sandbox);
  assert.equal(sandbox.isTestVacancy({title:"QA mutaxassisi",company_name:"Real kompaniya",description:"Test jarayonlarini boshqaradi",required_skills:["test"]}),false);
  assert.equal(sandbox.isTestVacancy({title:"Test",company_name:"",description:""}),true);
  assert.equal(sandbox.isTestVacancy({title:"Pizza maker",company_name:"Restoran",description:"Tajriba shart emas"}),false);
});
