-- Learner lesson-request workflow integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('a1000000-0000-4000-8000-000000000011'),
 ('a1000000-0000-4000-8000-000000000012'),
 ('a1000000-0000-4000-8000-000000000013'),
 ('a1000000-0000-4000-8000-000000000014');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,learning_level,learning_goal
) values
 ('a1000000-0000-4000-8000-000000000012','student','Learner One',array['mathematics'],'beginner','Learn algebra'),
 ('a1000000-0000-4000-8000-000000000013','student','Learner Two',array['mathematics'],'beginner','Practice algebra');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,
 teacher_verification_status
) values
 ('a1000000-0000-4000-8000-000000000011','teacher','Request Workflow Teacher',array['mathematics'],5,'Guided practice','Teaching qualification','verified'),
 ('a1000000-0000-4000-8000-000000000014','teacher','Other Request Teacher',array['mathematics'],3,'Guided practice','Teaching qualification','verified');

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values
 ('b1000000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000011',
  'Request Workflow Teacher','Algebra teacher.',array['uz'],'individual',5,true,'published',now(),now(),now());

insert into idea_app.education_teacher_lessons(
 id,teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values (
 'c1000000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000011','Algebra request lesson','mathematics',
 'Practice algebra with a teacher.','A published lesson description long enough for the request workflow integration test.',
 'beginner','individual','online',45,null,'published',now(),now(),
 'a1000000-0000-4000-8000-000000000014',now()
);

do $$
declare
 submit_oid oid := 'public.idea_lab_submit_education_lesson_request(uuid,text)'::regprocedure;
 learner_list_oid oid := 'public.idea_lab_list_my_education_lesson_requests()'::regprocedure;
 withdraw_oid oid := 'public.idea_lab_withdraw_my_education_lesson_request(uuid)'::regprocedure;
 teacher_list_oid oid := 'public.idea_lab_list_teacher_education_lesson_requests()'::regprocedure;
 decide_oid oid := 'public.idea_lab_decide_education_lesson_request(uuid,boolean,text)'::regprocedure;
begin
 if not (select bool_and(prosecdef) from pg_proc where oid in
   (submit_oid,learner_list_oid,withdraw_oid,teacher_list_oid,decide_oid)) then
   raise exception 'Request RPCs must use narrow SECURITY DEFINER wrappers';
 end if;
 if has_function_privilege('anon',submit_oid,'EXECUTE')
   or has_function_privilege('anon',learner_list_oid,'EXECUTE')
   or has_function_privilege('anon',withdraw_oid,'EXECUTE')
   or has_function_privilege('anon',teacher_list_oid,'EXECUTE')
   or has_function_privilege('anon',decide_oid,'EXECUTE') then
   raise exception 'Anonymous role must not execute private request RPCs';
 end if;
 if not (select relrowsecurity and relforcerowsecurity
   from pg_class where oid='idea_app.education_lesson_requests'::regclass) then
   raise exception 'Request table must have enabled and forced RLS';
 end if;
 if has_table_privilege('authenticated','idea_app.education_lesson_requests','SELECT')
   or has_table_privilege('authenticated','idea_app.education_lesson_requests','INSERT')
   or has_table_privilege('authenticated','idea_app.education_lesson_requests','UPDATE') then
   raise exception 'Browser role must not directly access request rows';
 end if;
end $$;

set local role anon;
do $$
begin
 begin
  perform public.idea_lab_submit_education_lesson_request(
   'c1000000-0000-4000-8000-000000000011','Hello'
  );
  raise exception 'Anonymous request submission unexpectedly succeeded';
 exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000012',true);
do $$
declare first_request jsonb;
begin
 first_request:=public.idea_lab_submit_education_lesson_request(
  (select id from idea_app.education_teacher_lessons where title='Algebra request lesson'),
  'I want to improve my algebra skills.'
 );
 if first_request->>'status'<>'pending' then raise exception 'New learner request must be pending'; end if;
end $$;

-- Simulate a later public-profile rename as the database owner, outside the authenticated RPC call.
reset role;
update idea_app.education_teacher_public_profiles
set display_name='Renamed Public Teacher'
where user_id='a1000000-0000-4000-8000-000000000011';

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000012',true);
do $$
declare rows jsonb; request_id uuid; second_request jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 or rows->0->>'teacher_display_name'<>'Request Workflow Teacher' then
   raise exception 'Learner request history must preserve the original teacher display-name snapshot';
 end if;
 request_id:=(rows->0->>'request_id')::uuid;
 begin
  perform public.idea_lab_submit_education_lesson_request(
   (select id from idea_app.education_teacher_lessons where title='Algebra request lesson'),'Duplicate'
  );
  raise exception 'Duplicate pending request was accepted';
 exception when unique_violation then null; end;
 if not public.idea_lab_withdraw_my_education_lesson_request(request_id) then
   raise exception 'Learner withdrawal did not return true';
 end if;
 second_request:=public.idea_lab_submit_education_lesson_request(
  (select id from idea_app.education_teacher_lessons where title='Algebra request lesson'),
  'I am sending a new request after withdrawing the first one.'
 );
 if second_request->>'status'<>'pending' or (second_request->>'request_id')::uuid=request_id then
   raise exception 'Learner could not create a new request after withdrawal';
 end if;
 if jsonb_array_length(public.idea_lab_list_my_education_lesson_requests())<>2 then
   raise exception 'Request history must retain withdrawn requests';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000011',true);
do $$
declare rows jsonb; decision jsonb; request_id uuid;
begin
 rows:=public.idea_lab_list_teacher_education_lesson_requests();
 if jsonb_array_length(rows)<>2 or rows->0->>'learner_display_name'<>'Learner One' then
   raise exception 'Teacher cannot see requests for own lessons with learner-safe display projection';
 end if;
 select (item->>'request_id')::uuid into request_id
 from jsonb_array_elements(rows) item where item->>'status'='pending' limit 1;
 decision:=public.idea_lab_decide_education_lesson_request(request_id,false,'Please choose another time.');
 if decision->>'status'<>'declined' then raise exception 'Teacher decline transition failed'; end if;
 begin
  perform public.idea_lab_decide_education_lesson_request(request_id,true,'Conflicting decision');
  raise exception 'Teacher was able to decide the same request twice';
 exception when sqlstate 'P0002' then null; end;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000013',true);
do $$
declare first_request jsonb; request_id uuid;
begin
 first_request:=public.idea_lab_submit_education_lesson_request(
  (select id from idea_app.education_teacher_lessons where title='Algebra request lesson'),
  'I would like to join.'
 );
 request_id:=(first_request->>'request_id')::uuid;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000011',true);
do $$
declare rows jsonb; request_id uuid; decision jsonb;
begin
 rows:=public.idea_lab_list_teacher_education_lesson_requests();
 select (item->>'request_id')::uuid into request_id
 from jsonb_array_elements(rows) item
 where item->>'learner_display_name'='Learner Two';
 decision:=public.idea_lab_decide_education_lesson_request(request_id,true,'Let us arrange a schedule.');
 if decision->>'status'<>'accepted' then raise exception 'Teacher acceptance transition failed'; end if;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000013',true);
do $$
declare rows jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 or rows->0->>'status'<>'accepted' then
   raise exception 'Learner did not receive accepted status';
 end if;
 if rows->0->>'teacher_response'<>'Let us arrange a schedule.' then
   raise exception 'Teacher response was not returned to learner';
 end if;
 begin
  perform public.idea_lab_submit_education_lesson_request(
   (select id from idea_app.education_teacher_lessons where title='Algebra request lesson'),'Try again'
  );
  raise exception 'Accepted request should not be resubmitted';
 exception when unique_violation then null; end;
end $$;

-- This request workflow must not create trial bookings, wallet movements, or lesson sessions.
reset role;
do $$
begin
 if exists(select 1 from idea_app.education_free_trial_bookings
   where learner_user_id in ('a1000000-0000-4000-8000-000000000012','a1000000-0000-4000-8000-000000000013')) then
   raise exception 'Lesson request unexpectedly created a trial booking';
 end if;
end $$;

reset role;
rollback;
