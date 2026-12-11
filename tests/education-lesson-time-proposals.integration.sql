-- Teacher time proposal and learner-confirmed schedule integration tests.
-- Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('a2000000-0000-4000-8000-000000000011'),
 ('a2000000-0000-4000-8000-000000000012'),
 ('a2000000-0000-4000-8000-000000000013');

insert into idea_app.education_profiles(user_id,role,display_name,subjects,learning_level,learning_goal)
values ('a2000000-0000-4000-8000-000000000012','student','Schedule Learner',array['mathematics'],'beginner','Learn algebra');
insert into idea_app.education_profiles(user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,teacher_verification_status)
values ('a2000000-0000-4000-8000-000000000011','teacher','Schedule Teacher',array['mathematics'],5,'Guided practice','Teaching qualification','verified');

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'b2000000-0000-4000-8000-000000000011','a2000000-0000-4000-8000-000000000011',
 'Schedule Teacher','Algebra teacher.',array['uz'],'individual',5,true,'published',now(),now(),now()
);

insert into idea_app.education_teacher_lessons(
 id,teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values (
 'c2000000-0000-4000-8000-000000000011','a2000000-0000-4000-8000-000000000011',
 'Scheduled algebra lesson','mathematics','Algebra practice.',
 'A published lesson description long enough for the schedule workflow integration test.',
 'beginner','individual','online',45,null,'published',now(),now(),
 'a2000000-0000-4000-8000-000000000013',now()
);

insert into idea_app.education_lesson_requests(
 id,lesson_id,learner_user_id,teacher_user_id,status,learner_message,teacher_response,decided_at,decided_by
) values (
 'd2000000-0000-4000-8000-000000000011','c2000000-0000-4000-8000-000000000011',
 'a2000000-0000-4000-8000-000000000012','a2000000-0000-4000-8000-000000000011',
 'accepted','','Let us arrange a time.',now(),'a2000000-0000-4000-8000-000000000011'
);

do $$
declare propose_oid oid := 'public.idea_lab_teacher_propose_education_lesson_times(uuid,text,jsonb)'::regprocedure;
 choose_oid oid := 'public.idea_lab_choose_education_lesson_time(uuid)'::regprocedure;
begin
 if not (select bool_and(prosecdef) from pg_proc where oid in (propose_oid,choose_oid)) then
   raise exception 'Scheduling RPCs must be SECURITY DEFINER';
 end if;
 if has_function_privilege('anon',propose_oid,'EXECUTE') or has_function_privilege('anon',choose_oid,'EXECUTE') then
   raise exception 'Anonymous role must not execute scheduling RPCs';
 end if;
 if not (select bool_and(relrowsecurity and relforcerowsecurity)
   from pg_class where oid in (
    'idea_app.education_lesson_schedule_proposals'::regclass,
    'idea_app.education_lesson_schedule_options'::regclass,
    'idea_app.education_lesson_sessions'::regclass
   )) then raise exception 'Scheduling tables must have forced RLS'; end if;
 if has_table_privilege('authenticated','idea_app.education_lesson_sessions','SELECT')
   or has_table_privilege('authenticated','idea_app.education_lesson_sessions','INSERT') then
   raise exception 'Browser roles must not directly access scheduled sessions'; end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000011',true);
do $$
declare proposal jsonb;
begin
 proposal:=public.idea_lab_teacher_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000011',
  'Asia/Tashkent',
  jsonb_build_array(
   jsonb_build_object('starts_at',now()+interval '2 days'),
   jsonb_build_object('starts_at',now()+interval '3 days')
  )
 );
 if proposal->>'status'<>'pending' or jsonb_array_length(proposal->'options')<>2 then
   raise exception 'Teacher must be able to propose two options';
 end if;
 if exists(select 1 from idea_app.education_lesson_sessions where request_id='d2000000-0000-4000-8000-000000000011') then
   raise exception 'A schedule must not exist before learner selection';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000012',true);
do $$
declare rows jsonb; option_id uuid; chosen jsonb; session_count integer;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 or rows->0->'schedule_proposal'->>'status'<>'pending'
   or jsonb_array_length(rows->0->'schedule_proposal'->'options')<>2 then
   raise exception 'Learner must see the teacher time options';
 end if;
 option_id:=(rows->0->'schedule_proposal'->'options'->0->>'option_id')::uuid;
 chosen:=public.idea_lab_choose_education_lesson_time(option_id);
 if chosen->>'status'<>'scheduled' or chosen->>'timezone'<>'Asia/Tashkent' then
   raise exception 'Learner time selection did not create a scheduled lesson';
 end if;
 select count(*) into session_count from idea_app.education_lesson_sessions
 where request_id='d2000000-0000-4000-8000-000000000011';
 if session_count<>1 then raise exception 'Exactly one scheduled lesson must be created'; end if;
 if (select count(*) from idea_app.education_lesson_schedule_options where status='selected')<>1
   or (select count(*) from idea_app.education_lesson_schedule_options where status='not_selected')<>1 then
   raise exception 'Choosing one option must close the other options';
 end if;
 if (public.idea_lab_list_my_education_lesson_requests()->0->'scheduled_session'->>'status')<>'scheduled' then
   raise exception 'Learner schedule projection is missing';
 end if;
end $$;

reset role;
do $$
begin
 if exists(select 1 from idea_app.education_lesson_sessions where request_id='d2000000-0000-4000-8000-000000000011') then
   raise exception 'Transaction fixture should remain isolated until commit';
 end if;
end $$;
rollback;
