"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.resolve(__dirname,"..");
const read=(p)=>fs.readFileSync(path.join(root,p),"utf8");
const education=read("supabase/migrations/20261224180500_idea_lab_systemwide_auto_approval.sql");
const career=read("supabase/migrations/20261224181000_idea_lab_career_auto_approval.sql");
const profile=read("assets/education-teacher-public-profile.js");
const intro=read("assets/education-teacher-intro-video.js");

test("teacher public profile auto-publishes only with identity verification, consent and a published lesson",()=>{
  assert.match(education,/teacher_verification_status='verified'/);
  assert.match(education,/p_public_consent is distinct from true/);
  assert.match(education,/status='published' and l\.published_at is not null/);
  assert.match(education,/publication_state='published'/);
  assert.match(education,/idea_lab_submit_my_education_teacher_public_profile_legacy/);
});
test("intro videos use validated server submission and an auditable automatic state",()=>{
  assert.match(education,/idea_private\.submit_my_education_teacher_intro_video/);
  assert.match(education,/status='auto_approved'/);
  assert.match(education,/status in \('approved','auto_approved'\)/);
  assert.match(education,/p_teacher_public_id/);
});
test("career organizations and vacancies auto-publish only after ownership and field checks",()=>{
  assert.match(career,/Organization failed automatic publication checks/);
  assert.match(career,/o\.owner_id=\(select auth\.uid\(\)\)/);
  assert.match(career,/Invalid job post fields or contact details/);
  assert.match(career,/btrim\(p_district_label\),'published',now\(\)/);
  assert.match(career,/job_posts_insert_owner_org/);
  assert.match(career,/idea_coin_create_paid_vacancy/);
  assert.match(career,/idea_lab_update_organization/);
  assert.match(career,/status='published',published_at=now\(\)/);
});
test("teacher-facing profile and video interfaces no longer promise moderator review",()=>{
  assert.match(profile,/avtomatik nashr qilinadi/);
  assert.match(profile,/avtomatik tekshiruvdan o‘tdi/);
  assert.doesNotMatch(profile,/Profil moderator tekshiruvida/);
  assert.match(intro,/auto_approved/);
  assert.match(intro,/Video avtomatik tasdiqlandi/);
  assert.doesNotMatch(intro,/Video moderator tekshiruvini kutmoqda/);
});
test("updated automatic approval scripts parse",()=>{
  assert.doesNotThrow(()=>new vm.Script(profile));
  assert.doesNotThrow(()=>new vm.Script(intro));
});
