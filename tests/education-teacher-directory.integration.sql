-- Public teacher directory RPC integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('91000000-0000-4000-8000-000000000001'),
 ('91000000-0000-4000-8000-000000000002'),
 ('91000000-0000-4000-8000-000000000003'),
 ('91000000-0000-4000-8000-000000000099');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,
 teacher_verification_status
) values
 ('91000000-0000-4000-8000-000000000001','teacher','Public Mathematics Teacher',array['mathematics'],7,'Practice and feedback','Teacher qualification','verified'),
 ('91000000-0000-4000-8000-000000000002','teacher','Unverified Physics Teacher',array['mathematics'],3,'Guided practice','Teacher qualification','unverified'),
 ('91000000-0000-4000-8000-000000000003','teacher','No Published Lesson Teacher',array['mathematics'],2,'Practice','Teacher qualification','verified');

insert into idea_app.education_teacher_lessons(
 teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values
 ('91000000-0000-4000-8000-000000000001','Algebra foundations','mathematics',
  'Build confidence in algebra.','A structured lesson on equations, expressions and guided practice.',
  'beginner','individual','online',45,null,'published',now(),now(),
  '91000000-0000-4000-8000-000000000099',now()),
 ('91000000-0000-4000-8000-000000000002','Physics foundations','mathematics',
  'Build confidence in physics.','A structured lesson on equations, expressions and guided practice.',
  'beginner','individual','online',45,null,'published',now(),now(),
  '91000000-0000-4000-8000-000000000099',now());

insert into idea_app.education_teacher_lessons(
 teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status
) values
 ('91000000-0000-4000-8000-000000000001','Private draft lesson','mathematics',
  'Draft lesson must stay private.','This draft lesson is not approved for public display and must remain private.',
  'beginner','individual','online',45,null,'draft');

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values
 ('a1000000-0000-4000-8000-000000000001','91000000-0000-4000-8000-000000000001','Public Mathematics Teacher','Clear explanations and guided practice.',
  array['uz','en'],'individual',7,true,'published',now(),now(),now()),
 ('a1000000-0000-4000-8000-000000000002','91000000-0000-4000-8000-000000000002','Unverified Physics Teacher','Profile is not identity verified.',
  array['uz'],'individual',3,false,'approved',now(),now(),null),
 ('a1000000-0000-4000-8000-000000000003','91000000-0000-4000-8000-000000000003','No Published Lesson Teacher','Verified profile without a public lesson.',
  array['ru'],'both',2,true,'published',now(),now(),now());

insert into idea_app.education_teacher_public_subjects(public_profile_id,subject_id)
select p.public_id,s.id
from idea_app.education_teacher_public_profiles p
join idea_app.education_subjects s on s.slug='mathematics'
where p.user_id in (
 '91000000-0000-4000-8000-000000000001',
 '91000000-0000-4000-8000-000000000002',
 '91000000-0000-4000-8000-000000000003'
);

do $$
declare
 fn oid := 'public.idea_lab_list_public_education_teachers(text,text,integer,integer)'::regprocedure;
 trigger_fn oid := 'idea_app.suspend_public_teacher_profile_on_verification_revocation()'::regprocedure;
begin
 if not (select prosecdef from pg_proc where oid=fn) then
   raise exception 'Directory RPC must use its narrow SECURITY DEFINER projection';
 end if;
 if has_function_privilege('anon',fn,'EXECUTE') is false
   or has_function_privilege('authenticated',fn,'EXECUTE') is false then
   raise exception 'Public and authenticated users must be able to read the directory';
 end if;
 if not (select prosecdef from pg_proc where oid=trigger_fn) then
   raise exception 'Verification-revocation trigger must safely update private public-profile projection';
 end if;
 if not exists(select 1 from pg_trigger
   where tgname='education_teacher_verification_revocation_hides_public_profile'
     and not tgisinternal) then
   raise exception 'Teacher verification revocation trigger is missing';
 end if;
end $$;

set local role anon;
do $$
declare result jsonb;
begin
 result:=public.idea_lab_list_public_education_teachers(null,null,24,0);
 if (result->>'total')::integer <> 1 then
   raise exception 'Directory must show only verified, consented, published teacher with a published lesson';
 end if;
 if result->'items'->0->>'display_name' <> 'Public Mathematics Teacher' then
   raise exception 'Expected public teacher projection was not returned';
 end if;
 if result->'items'->0 ? 'user_id' or result->'items'->0 ? 'email' or result->'items'->0 ? 'phone' then
   raise exception 'Private owner/contact data leaked into the public directory';
 end if;
 if result->'items'->0->>'teacher_id' is null then
   raise exception 'Public profile identifier must be available for future profile routing';
 end if;
 result:=public.idea_lab_list_public_education_teachers('english',null,24,0);
 if (result->>'total')::integer <> 1 then
   raise exception 'Search by public teaching language failed';
 end if;
 result:=public.idea_lab_list_public_education_teachers(null,'mathematics',24,0);
 if (result->>'total')::integer <> 1 then
   raise exception 'Search by public subject failed';
 end if;
 result:=public.idea_lab_list_public_education_teachers(null,'physics',24,0);
 if (result->>'total')::integer <> 0 then
   raise exception 'Subject filter returned an unrelated teacher';
 end if;
 result:=public.idea_lab_list_published_education_lessons(null,24);
 if jsonb_array_length(result)<>1 or result->0->>'title'<>'Algebra foundations' then
   raise exception 'Public lesson catalogue must exclude lessons from unverified or unpublished teacher profiles';
 end if;
 if (select count(*) from idea_app.education_teacher_lessons where status='published' and published_at is not null)<>1 then
   raise exception 'Direct public lesson table access bypassed teacher profile eligibility';
 end if;
 result:=public.idea_lab_list_public_education_teachers(null,null,1,1);
 if (result->>'total')::integer <> 1 or jsonb_array_length(result->'items') <> 0 then
   raise exception 'Directory pagination metadata is inconsistent';
 end if;
 result:=public.idea_lab_get_public_education_teacher('a1000000-0000-4000-8000-000000000001');
 if result is null then
   raise exception 'Verified public teacher profile detail was not returned';
 end if;
 if result->'teacher'->>'display_name' <> 'Public Mathematics Teacher' then
   raise exception 'Public teacher detail projection is incorrect';
 end if;
 if result->'teacher' ? 'user_id' or result->'teacher' ? 'email' then
   raise exception 'Private owner or contact fields leaked in teacher detail';
 end if;
 if jsonb_array_length(result->'lessons') <> 1 then
   raise exception 'Teacher detail must include published lessons only';
 end if;
 result:=public.idea_lab_get_public_education_teacher('a1000000-0000-4000-8000-000000000002');
 if result is not null then
   raise exception 'Unverified teacher profile must not be publicly readable';
 end if;
end $$;
reset role;

-- Revoking an identity check must hide a previously published teacher immediately.
update idea_app.education_profiles
set teacher_verification_status='pending'
where user_id='91000000-0000-4000-8000-000000000001' and role='teacher';

do $$
declare profile_state text; profile_verified boolean; profile_published_at timestamptz;
begin
 select publication_state,teacher_verified,published_at
 into profile_state,profile_verified,profile_published_at
 from idea_app.education_teacher_public_profiles
 where user_id='91000000-0000-4000-8000-000000000001';
 if profile_state<>'approved' or profile_verified is not false or profile_published_at is not null then
   raise exception 'Verification revocation did not suspend public publication safely';
 end if;
end $$;

set local role anon;
do $$
declare result jsonb;
begin
 result:=public.idea_lab_list_public_education_teachers(null,null,24,0);
 if (result->>'total')::integer <> 0 then
   raise exception 'Teacher remained visible in public directory after verification revocation';
 end if;
 result:=public.idea_lab_get_public_education_teacher('a1000000-0000-4000-8000-000000000001');
 if result is not null then
   raise exception 'Teacher detail remained public after verification revocation';
 end if;
 result:=public.idea_lab_list_published_education_lessons(null,24);
 if jsonb_array_length(result)<>0 then
   raise exception 'Published lessons remained public after teacher verification revocation';
 end if;
 if (select count(*) from idea_app.education_teacher_lessons where status='published' and published_at is not null)<>0 then
   raise exception 'Direct lesson table access remained available after teacher verification revocation';
 end if;
end $$;
reset role;

-- Re-verification alone must not silently republish the teacher.
update idea_app.education_profiles
set teacher_verification_status='verified'
where user_id='91000000-0000-4000-8000-000000000001' and role='teacher';

do $$
declare profile_state text; profile_published_at timestamptz;
begin
 select publication_state,published_at into profile_state,profile_published_at
 from idea_app.education_teacher_public_profiles
 where user_id='91000000-0000-4000-8000-000000000001';
 if profile_state<>'approved' or profile_published_at is not null then
   raise exception 'Re-verification must not bypass the moderator publication action';
 end if;
end $$;

rollback;
