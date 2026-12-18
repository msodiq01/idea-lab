-- Lesson time proposal and scheduling integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('a2000000-0000-4000-8000-000000000021'),
 ('a2000000-0000-4000-8000-000000000022'),
 ('a2000000-0000-4000-8000-000000000023'),
 ('a2000000-0000-4000-8000-000000000024');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,learning_level,learning_goal
) values
 ('a2000000-0000-4000-8000-000000000022','student','Schedule Learner One',array['mathematics'],'beginner','Practice algebra'),
 ('a2000000-0000-4000-8000-000000000023','student','Schedule Learner Two',array['mathematics'],'beginner','Practice algebra'),
 ('a2000000-0000-4000-8000-000000000024','student','Schedule Learner Three',array['mathematics'],'beginner','Practice algebra');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,
 teacher_verification_status
) values
 ('a2000000-0000-4000-8000-000000000021','teacher','Scheduling Test Teacher',array['mathematics'],5,'Guided practice','Teaching qualification','verified');

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'b2000000-0000-4000-8000-000000000021','a2000000-0000-4000-8000-000000000021',
 'Scheduling Test Teacher','Math teacher.',array['uz'],'individual',5,true,'published',now(),now(),now()
);

insert into idea_app.education_teacher_lessons(
 id,teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values
 ('c2000000-0000-4000-8000-000000000021','a2000000-0000-4000-8000-000000000021','Individual scheduled lesson','mathematics',
  'Practice algebra with a teacher.','A published individual lesson description long enough for the scheduling integration test.',
  'beginner','individual','online',45,null,'published',now(),now(),'a2000000-0000-4000-8000-000000000021',now()),
 ('c2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000021','Group scheduled lesson','mathematics',
  'Practice algebra with a small group.','A published group lesson description long enough for the scheduling integration test.',
  'beginner','group','online',60,2,'published',now(),now(),'a2000000-0000-4000-8000-000000000021',now());

insert into idea_app.education_lesson_requests(
 id,lesson_id,learner_user_id,teacher_user_id,status,decided_at,decided_by
) values
 ('d2000000-0000-4000-8000-000000000021','c2000000-0000-4000-8000-000000000021','a2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000021','accepted',now(),'a2000000-0000-4000-8000-000000000021'),
 ('d2000000-0000-4000-8000-000000000022','c2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000021','accepted',now(),'a2000000-0000-4000-8000-000000000021'),
 ('d2000000-0000-4000-8000-000000000023','c2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000023','a2000000-0000-4000-8000-000000000021','accepted',now(),'a2000000-0000-4000-8000-000000000021'),
 ('d2000000-0000-4000-8000-000000000024','c2000000-0000-4000-8000-000000000022','a2000000-0000-4000-8000-000000000024','a2000000-0000-4000-8000-000000000021','accepted',now(),'a2000000-0000-4000-8000-000000000021');

do $$
declare
 propose_oid oid:='public.idea_lab_propose_education_lesson_times(uuid,jsonb)'::regprocedure;
 learner_list_oid oid:='public.idea_lab_list_my_education_lesson_time_proposals()'::regprocedure;
 teacher_list_oid oid:='public.idea_lab_list_teacher_education_lesson_time_proposals()'::regprocedure;
 select_oid oid:='public.idea_lab_select_education_lesson_time_proposal(uuid)'::regprocedure;
begin
 if not (select bool_and(prosecdef) from pg_proc where oid in(propose_oid,learner_list_oid,teacher_list_oid,select_oid)) then
  raise exception 'Scheduling RPCs must use SECURITY DEFINER wrappers';
 end if;
 if has_function_privilege('anon',propose_oid,'EXECUTE')
  or has_function_privilege('anon',learner_list_oid,'EXECUTE')
  or has_function_privilege('anon',teacher_list_oid,'EXECUTE')
  or has_function_privilege('anon',select_oid,'EXECUTE') then
  raise exception 'Anonymous role must not execute scheduling RPCs';
 end if;
 if has_table_privilege('authenticated','idea_app.education_lesson_time_proposals','SELECT')
  or has_table_privilege('authenticated','idea_app.education_scheduled_lessons','SELECT')
  or has_table_privilege('authenticated','idea_app.education_scheduled_lesson_participants','SELECT') then
  raise exception 'Browser role must not directly read private scheduling tables';
 end if;
 if not (select bool_and(relrowsecurity and relforcerowsecurity)
  from pg_class where oid in (
   'idea_app.education_lesson_time_proposals'::regclass,
   'idea_app.education_scheduled_lessons'::regclass,
   'idea_app.education_scheduled_lesson_participants'::regclass
  )) then
  raise exception 'Scheduling tables must have enabled and forced RLS';
 end if;
end $$;

set local role anon;
do $$
begin
 begin
  perform public.idea_lab_list_my_education_lesson_time_proposals();
  raise exception 'Anonymous scheduling list unexpectedly succeeded';
 exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000021',true);
do $$
declare options jsonb; proposals jsonb;
begin
 options:=jsonb_build_array(
  jsonb_build_object('starts_at',date_trunc('minute',now()+interval '2 hours'),'timezone','Asia/Tashkent'),
  jsonb_build_object('starts_at',date_trunc('minute',now()+interval '4 hours'),'timezone','Asia/Tashkent')
 );
 proposals:=public.idea_lab_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000021',options
 );
 if jsonb_array_length(proposals)<>2 then raise exception 'Teacher must be able to propose up to three options'; end if;
 if jsonb_array_length(public.idea_lab_list_teacher_education_lesson_time_proposals())<>2 then
  raise exception 'Teacher proposal list did not return own options';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000022',true);
do $$
declare proposals jsonb; proposal_id uuid; first_result jsonb; retry_result jsonb; rows jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_time_proposals();
 if jsonb_array_length(rows)<>2 then raise exception 'Learner must see only their own proposals'; end if;
 proposals:=rows;
 select (item->>'proposal_id')::uuid into proposal_id
 from jsonb_array_elements(proposals) item
 order by item->>'starts_at' limit 1;
 first_result:=public.idea_lab_select_education_lesson_time_proposal(proposal_id);
 if first_result->>'status'<>'scheduled' or first_result->>'session_id' is null then
  raise exception 'Learner selection must create a scheduled session';
 end if;
 retry_result:=public.idea_lab_select_education_lesson_time_proposal(proposal_id);
 if retry_result->>'session_id'<>first_result->>'session_id'
  or retry_result->>'already_scheduled'<>'true' then
  raise exception 'Repeated selection must be idempotent';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000021',true);
do $$
declare options jsonb; proposals jsonb;
begin
 options:=jsonb_build_array(
  jsonb_build_object('starts_at',date_trunc('minute',now()+interval '8 hours'),'timezone','Asia/Tashkent')
 );
 proposals:=public.idea_lab_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000022',options
 );
 if jsonb_array_length(proposals)<>1 then raise exception 'Teacher could not propose group lesson time'; end if;
 perform public.idea_lab_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000023',options
 );
 perform public.idea_lab_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000024',options
 );
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000022',true);
do $$
declare rows jsonb; proposal_id uuid;
begin
 rows:=public.idea_lab_list_my_education_lesson_time_proposals();
 select (item->>'proposal_id')::uuid into proposal_id
 from jsonb_array_elements(rows) item where item->>'lesson_id'='c2000000-0000-4000-8000-000000000022'
 order by item->>'starts_at' limit 1;
 perform public.idea_lab_select_education_lesson_time_proposal(proposal_id);
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000023',true);
do $$
declare rows jsonb; proposal_id uuid; result jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_time_proposals();
 select (item->>'proposal_id')::uuid into proposal_id
 from jsonb_array_elements(rows) item where item->>'lesson_id'='c2000000-0000-4000-8000-000000000022'
 order by item->>'starts_at' limit 1;
 result:=public.idea_lab_select_education_lesson_time_proposal(proposal_id);
 if result->>'status'<>'scheduled' then raise exception 'Second learner should join available group capacity'; end if;
 if (select count(*) from idea_app.education_scheduled_lesson_participants p
   join idea_app.education_scheduled_lessons s on s.id=p.session_id
   where s.lesson_id='c2000000-0000-4000-8000-000000000022')<>2 then
  raise exception 'Group session capacity was not shared correctly';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000024',true);
do $$
declare rows jsonb; proposal_id uuid;
begin
 rows:=public.idea_lab_list_my_education_lesson_time_proposals();
 select (item->>'proposal_id')::uuid into proposal_id
 from jsonb_array_elements(rows) item where item->>'lesson_id'='c2000000-0000-4000-8000-000000000022'
 order by item->>'starts_at' limit 1;
 begin
  perform public.idea_lab_select_education_lesson_time_proposal(proposal_id);
  raise exception 'Group capacity limit was exceeded';
 exception when exclusion_violation then null; end;
end $$;

reset role;
do $$
begin
 if (select count(*) from idea_app.education_scheduled_lessons)<>2 then
  raise exception 'Expected one individual and one shared group session';
 end if;
 if (select count(*) from idea_app.education_scheduled_lesson_participants)<>3 then
  raise exception 'Unexpected scheduled participant count';
 end if;
 if exists(select 1 from idea_app.education_free_trial_bookings where created_at>=transaction_timestamp()) then
  raise exception 'Scheduling workflow must not create free trial bookings';
 end if;
end $$;

rollback;
