-- Teacher time proposal and learner-confirmed schedule integration tests.
-- Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('a2000000-0000-4000-8000-000000000011'),
 ('a2000000-0000-4000-8000-000000000012'),
 ('a2000000-0000-4000-8000-000000000013'),
 ('a2000000-0000-4000-8000-000000000014'),
 ('a2000000-0000-4000-8000-000000000015');

insert into idea_app.education_profiles(user_id,role,display_name,subjects,learning_level,learning_goal)
values
 ('a2000000-0000-4000-8000-000000000012','student','Schedule Learner',array['mathematics'],'beginner','Learn algebra'),
 ('a2000000-0000-4000-8000-000000000014','student','Second Schedule Learner',array['mathematics'],'beginner','Learn algebra');
insert into idea_app.education_profiles(user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,teacher_verification_status)
values ('a2000000-0000-4000-8000-000000000011','teacher','Schedule Teacher',array['mathematics'],5,'Guided practice','Teaching qualification','verified'),
 ('a2000000-0000-4000-8000-000000000015','teacher','Other Schedule Teacher',array['mathematics'],3,'Guided practice','Teaching qualification','verified');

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
insert into idea_app.education_lesson_requests(
 id,lesson_id,learner_user_id,teacher_user_id,status,learner_message,teacher_response,decided_at,decided_by
) values (
 'd2000000-0000-4000-8000-000000000014','c2000000-0000-4000-8000-000000000011',
 'a2000000-0000-4000-8000-000000000014','a2000000-0000-4000-8000-000000000011',
 'accepted','','Let us arrange a time too.',now(),'a2000000-0000-4000-8000-000000000011'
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
declare proposal jsonb; teacher_rows jsonb; option_id uuid;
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
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
     'd2000000-0000-4000-8000-000000000011','Asia/Tashkent',
     jsonb_build_array(
       jsonb_build_object('starts_at',now()+interval '5 days'),
       jsonb_build_object('starts_at',now()+interval '6 days')
     )
   );
   raise exception 'A request must not receive duplicate time proposals';
 exception when sqlstate '23505' then null;
 end;
 teacher_rows:=public.idea_lab_list_teacher_education_lesson_requests();
 if jsonb_typeof(teacher_rows->0->'scheduled_session') <> 'null' then
   raise exception 'A schedule must not exist before learner selection';
 end if;
 -- Malformed later options must return the structured validation error,
 -- not leak a raw timestamptz cast failure from the overlap check.
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014',
    'Asia/Tashkent',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '4 days'),
     jsonb_build_object('starts_at','not-a-timestamp')
    )
   );
   raise exception 'Malformed option unexpectedly passed validation';
 exception when sqlstate '22023' then null;
 end;
 teacher_rows:=public.idea_lab_list_teacher_education_lesson_requests();
 if not exists(
   select 1 from jsonb_array_elements(teacher_rows) x
   where x.value->>'request_id'='d2000000-0000-4000-8000-000000000014'
     and (x.value->'schedule_proposal' is null
       or x.value->'schedule_proposal'='null'::jsonb)
 ) then
   raise exception 'Malformed time options must not create a proposal';
 end if;

 -- Invalid timezone identifiers must be rejected before any proposal is stored.
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Not/A_Real_Zone',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '4 days'),
     jsonb_build_object('starts_at',now()+interval '5 days')
    )
   );
   raise exception 'Invalid IANA timezone unexpectedly passed validation';
 exception when sqlstate '22023' then null;
 end;

 -- The API accepts exactly two through five candidate options.
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
    jsonb_build_array(jsonb_build_object('starts_at',now()+interval '4 days'))
   );
   raise exception 'A single candidate option unexpectedly passed validation';
 exception when sqlstate '22023' then null;
 end;
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '4 days'),
     jsonb_build_object('starts_at',now()+interval '5 days'),
     jsonb_build_object('starts_at',now()+interval '6 days'),
     jsonb_build_object('starts_at',now()+interval '7 days'),
     jsonb_build_object('starts_at',now()+interval '8 days'),
     jsonb_build_object('starts_at',now()+interval '9 days')
    )
   );
   raise exception 'Six candidate options unexpectedly passed validation';
 exception when sqlstate '22023' then null;
 end;

 -- Each candidate must meet the 30-minute to 90-day window.
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '10 minutes'),
     jsonb_build_object('starts_at',now()+interval '4 days')
    )
   );
   raise exception 'A candidate inside the 30-minute cutoff unexpectedly passed';
 exception when sqlstate '22023' then null;
 end;
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '4 days'),
     jsonb_build_object('starts_at',now()+interval '91 days')
    )
   );
   raise exception 'A candidate beyond 90 days unexpectedly passed';
 exception when sqlstate '22023' then null;
 end;

 -- Candidate intervals must not overlap one another.
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
    'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
    jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '4 days'),
     jsonb_build_object('starts_at',now()+interval '4 days 15 minutes')
    )
   );
   raise exception 'Overlapping candidate options unexpectedly passed validation';
 exception when sqlstate '22023' then null;
 end;

 -- A second request may receive the same candidate while no session exists yet.
 -- Final learner selection must re-check conflicts and keep the alternate option usable.
 perform public.idea_lab_teacher_propose_education_lesson_times(
  'd2000000-0000-4000-8000-000000000014',
  'Asia/Tashkent',
  jsonb_build_array(
   jsonb_build_object('starts_at',now()+interval '3 days'),
   jsonb_build_object('starts_at',now()+interval '5 days')
  )
 );
 teacher_rows:=public.idea_lab_list_teacher_education_lesson_requests();
 select (x.value->'schedule_proposal'->'options'->1->>'option_id')::uuid
 into strict option_id
 from jsonb_array_elements(teacher_rows) x
 where x.value->>'request_id'='d2000000-0000-4000-8000-000000000011';
 perform set_config('test.first_learner_option_id',option_id::text,true);
end $$;

-- Simulate a pending proposal whose first offered time has since passed.
reset role;
update idea_app.education_lesson_schedule_options
set starts_at=now()-interval '1 minute',ends_at=now()+interval '44 minutes'
where proposal_id=(
  select proposal_id from idea_app.education_lesson_schedule_options
  where id=current_setting('test.first_learner_option_id')::uuid
)
  and status='offered'
  and id<>current_setting('test.first_learner_option_id')::uuid;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000012',true);
do $$
declare rows jsonb; option_id uuid; stale_option uuid; chosen jsonb; selected_count integer; other_count integer;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 or rows->0->'schedule_proposal'->>'status'<>'pending'
   or jsonb_array_length(rows->0->'schedule_proposal'->'options')<>2 then
   raise exception 'Learner must see the teacher time options';
 end if;
 stale_option:=(rows->0->'schedule_proposal'->'options'->0->>'option_id')::uuid;
 option_id:=(rows->0->'schedule_proposal'->'options'->1->>'option_id')::uuid;
 begin
   perform public.idea_lab_choose_education_lesson_time(stale_option);
   raise exception 'A learner must not select a time option that has already started';
 exception when sqlstate '22023' then null;
 end;
 chosen:=public.idea_lab_choose_education_lesson_time(option_id);
 if chosen->>'status'<>'scheduled' or chosen->>'timezone'<>'Asia/Tashkent' then
   raise exception 'Learner time selection did not create a scheduled lesson';
 end if;
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if rows->0->'scheduled_session'->>'status'<>'scheduled' then
   raise exception 'Learner schedule projection is missing';
 end if;
 select count(*) into selected_count from jsonb_array_elements(rows->0->'schedule_proposal'->'options') x
 where x.value->>'status'='selected';
 select count(*) into other_count from jsonb_array_elements(rows->0->'schedule_proposal'->'options') x
 where x.value->>'status'='not_selected';
 if selected_count<>1 or other_count<>1 then
   raise exception 'Choosing one option must close the other options';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000014',true);
do $$
declare rows jsonb; conflicting_option uuid; alternate_option uuid; foreign_option uuid; chosen jsonb;
begin
 foreign_option:=current_setting('test.first_learner_option_id')::uuid;
 begin
   perform public.idea_lab_choose_education_lesson_time(foreign_option);
   raise exception 'A learner must not select another learner time option';
 exception when sqlstate 'P0002' then
   null;
 end;
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 then
   raise exception 'Second learner must see only their own request';
 end if;
 conflicting_option:=(rows->0->'schedule_proposal'->'options'->0->>'option_id')::uuid;
 alternate_option:=(rows->0->'schedule_proposal'->'options'->1->>'option_id')::uuid;
 begin
   perform public.idea_lab_choose_education_lesson_time(conflicting_option);
   raise exception 'Overlapping learner selection must be rejected';
 exception when sqlstate '23P01' then
   null;
 end;
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if rows->0->'scheduled_session' is not null and rows->0->'scheduled_session'<>'null'::jsonb then
   raise exception 'A conflicting selection must not create a session';
 end if;
 chosen:=public.idea_lab_choose_education_lesson_time(alternate_option);
 if chosen->>'status'<>'scheduled' then
   raise exception 'Learner must still be able to choose a non-conflicting alternative';
 end if;
end $$;



-- Either participant may cancel a future scheduled lesson; history remains and
-- the teacher may propose a fresh set of times for the same accepted request.
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000011',true);
do $cancel_teacher$
declare rows jsonb; session_id uuid; cancelled jsonb; proposal jsonb;
begin
 rows:=public.idea_lab_list_teacher_education_lesson_requests();
 session_id:=(select (x.value->'scheduled_session'->>'session_id')::uuid
   from jsonb_array_elements(rows) x
   where x.value->>'request_id'='d2000000-0000-4000-8000-000000000011');
 if session_id is null then raise exception 'Teacher must see the confirmed session'; end if;
 cancelled:=public.idea_lab_cancel_education_lesson_session(session_id,'Ustoz jadvali o‘zgardi');
 if cancelled->>'status'<>'cancelled' then raise exception 'Teacher cancellation did not complete'; end if;
 begin
   perform public.idea_lab_cancel_education_lesson_session(session_id,'Takroriy bekor qilish');
   raise exception 'A cancelled session must not be cancelled twice';
 exception when sqlstate '55000' then null;
 end;
 proposal:=public.idea_lab_teacher_propose_education_lesson_times(
   'd2000000-0000-4000-8000-000000000011','Asia/Tashkent',
   jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '8 days'),
     jsonb_build_object('starts_at',now()+interval '9 days')
   )
 );
 if proposal->>'status'<>'pending' or jsonb_array_length(proposal->'options')<>2 then
   raise exception 'Teacher must be able to propose new times after cancellation';
 end if;
 rows:=public.idea_lab_list_teacher_education_lesson_requests();
 if not exists(select 1 from jsonb_array_elements(rows) x
   where x.value->>'request_id'='d2000000-0000-4000-8000-000000000011'
     and x.value->'scheduled_session'->>'status'='cancelled'
     and x.value->'schedule_proposal'->>'status'='pending') then
   raise exception 'Teacher view must retain cancelled session while showing the new proposal';
 end if;
end $cancel_teacher$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000012',true);
do $cancel_learner_confirm$
declare rows jsonb; option_id uuid; chosen jsonb; session_id uuid; cancelled jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if rows->0->'scheduled_session'->>'status'<>'cancelled'
   or rows->0->'schedule_proposal'->>'status'<>'pending' then
   raise exception 'Learner must see cancellation and replacement proposal';
 end if;
 option_id:=(rows->0->'schedule_proposal'->'options'->0->>'option_id')::uuid;
 chosen:=public.idea_lab_choose_education_lesson_time(option_id);
 if chosen->>'status'<>'scheduled' then raise exception 'Learner could not confirm replacement time'; end if;
 rows:=public.idea_lab_list_my_education_lesson_requests();
 session_id:=(rows->0->'scheduled_session'->>'session_id')::uuid;
 if rows->0->'scheduled_session'->>'status'<>'scheduled' then
   raise exception 'Replacement session must be the latest visible session';
 end if;
end $cancel_learner_confirm$;

-- The learner side may also cancel its own future scheduled lesson.
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000014',true);
do $cancel_learner_actor$
declare rows jsonb; session_id uuid; cancelled jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 session_id:=(rows->0->'scheduled_session'->>'session_id')::uuid;
 cancelled:=public.idea_lab_cancel_education_lesson_session(session_id,'O‘quvchi jadvali o‘zgardi');
 if cancelled->>'status'<>'cancelled' then raise exception 'Learner cancellation did not complete'; end if;
end $cancel_learner_actor$;

reset role;
do $cancel_audit$
begin
 if (select count(*) from idea_app.education_lesson_sessions
     where request_id='d2000000-0000-4000-8000-000000000011')<>2 then
   raise exception 'Cancellation and rescheduling must preserve both session records';
 end if;
 if (select count(*) from idea_app.education_lesson_session_cancellation_events
     where request_id='d2000000-0000-4000-8000-000000000011')<>1 then
   raise exception 'Teacher cancellation event must be audited';
 end if;
 if (select count(*) from idea_app.education_lesson_session_cancellation_events
     where request_id='d2000000-0000-4000-8000-000000000014')<>1 then
   raise exception 'Learner cancellation event must be audited';
 end if;
end $cancel_audit$;


-- Fully expired pending proposals must be retired automatically so the teacher can resend times.
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000011',true);
do $expire_setup$
declare proposal jsonb; proposal_id uuid;
begin
 proposal:=public.idea_lab_teacher_propose_education_lesson_times(
   'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
   jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '15 days'),
     jsonb_build_object('starts_at',now()+interval '16 days')
   )
 );
 proposal_id:=(proposal->>'proposal_id')::uuid;
 perform set_config('test.expired_proposal_id',proposal_id::text,true);
end $expire_setup$;

reset role;
update idea_app.education_lesson_schedule_options
set starts_at=pg_catalog.clock_timestamp()-interval '2 days',
    ends_at=pg_catalog.clock_timestamp()-interval '2 days'+interval '45 minutes'
where proposal_id=current_setting('test.expired_proposal_id')::uuid;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000011',true);
do $expire_replace$
declare proposal jsonb;
begin
 proposal:=public.idea_lab_teacher_propose_education_lesson_times(
   'd2000000-0000-4000-8000-000000000014','Asia/Tashkent',
   jsonb_build_array(
     jsonb_build_object('starts_at',now()+interval '20 days'),
     jsonb_build_object('starts_at',now()+interval '21 days')
   )
 );
 if proposal->>'status'<>'pending' or jsonb_array_length(proposal->'options')<>2 then
   raise exception 'Teacher must be able to send fresh options after all previous options expire';
 end if;
end $expire_replace$;

reset role;
do $expire_history$
declare old_status text;
begin
 select status into strict old_status
 from idea_app.education_lesson_schedule_proposals
 where id=current_setting('test.expired_proposal_id')::uuid;
 if old_status<>'cancelled' then
   raise exception 'A fully expired proposal must be retained as cancelled history';
 end if;
end $expire_history$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000011',true);
do $expire_inbox$
declare rows jsonb;
begin
 rows:=public.idea_lab_list_teacher_education_lesson_requests();
 if (select count(*) from jsonb_array_elements(rows) x
   where x.value->>'request_id'='d2000000-0000-4000-8000-000000000014') <> 1 then
   raise exception 'Teacher inbox must show one request row, not duplicate rows for proposal history';
 end if;
 if not exists(select 1 from jsonb_array_elements(rows) x
   where x.value->>'request_id'='d2000000-0000-4000-8000-000000000014'
     and x.value->'schedule_proposal'->>'status'='pending') then
   raise exception 'Teacher inbox must show the replacement proposal';
 end if;
end $expire_inbox$;

reset role;

-- A different teacher cannot propose times for another teacher's accepted request.
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000015',true);
do $$
begin
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
     'd2000000-0000-4000-8000-000000000011',
     'Asia/Tashkent',
     jsonb_build_array(
       jsonb_build_object('starts_at',now()+interval '7 days'),
       jsonb_build_object('starts_at',now()+interval '8 days')
     )
   );
   raise exception 'A different teacher unexpectedly proposed times for another teacher request';
 exception when sqlstate 'P0002' then null;
 end;
end $$;

-- A non-teacher account cannot read teacher requests or propose lesson times.
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000013',true);
do $$
begin
 begin
   perform public.idea_lab_list_teacher_education_lesson_requests();
   raise exception 'A non-teacher account unexpectedly read teacher requests';
 exception when sqlstate 'P0002' then null;
 end;
 begin
   perform public.idea_lab_teacher_propose_education_lesson_times(
     'd2000000-0000-4000-8000-000000000011',
     'Asia/Tashkent',
     jsonb_build_array(
       jsonb_build_object('starts_at',now()+interval '5 days'),
       jsonb_build_object('starts_at',now()+interval '6 days')
     )
   );
   raise exception 'A non-teacher account unexpectedly proposed lesson times';
 exception when sqlstate 'P0002' then null;
 end;
end $$;

reset role;

-- A learner retains access to request history after a teacher withdraws their public profile.
update idea_app.education_teacher_public_profiles
set publication_state='withdrawn',teacher_consent_at=null,published_at=null,display_name='Hidden public name'
where user_id='a2000000-0000-4000-8000-000000000011';
set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000012',true);
do $$
declare rows jsonb;
begin
 rows:=public.idea_lab_list_my_education_lesson_requests();
 if jsonb_array_length(rows)<>1 then
   raise exception 'Teacher public profile withdrawal must not hide learner request history';
 end if;
 if rows->0->>'teacher_display_name' <> 'Schedule Teacher' then
   raise exception 'Request history must retain the teacher display name snapshot after public profile withdrawal';
 end if;
 if rows->0->'schedule_proposal'->>'status' <> 'selected'
   or rows->0->'scheduled_session'->>'status' <> 'scheduled' then
   raise exception 'Teacher name snapshot migration must preserve learner schedule history';
 end if;
 if jsonb_array_length(rows->0->'schedule_proposal'->'options') <> 2 then
   raise exception 'Teacher name snapshot migration must preserve proposed time options';
 end if;
end $$;


-- Cancellation must fail once the lesson has started, and a non-participant
-- must not be able to cancel another learner's session.
reset role;
do $cancel_guard_setup$
declare v_session uuid;
begin
 select id into strict v_session
 from idea_app.education_lesson_sessions
 where request_id='d2000000-0000-4000-8000-000000000011'
   and status='scheduled'
 order by created_at desc,id desc limit 1;
 update idea_app.education_lesson_sessions
 set starts_at=pg_catalog.clock_timestamp()-interval '1 minute',
     ends_at=pg_catalog.clock_timestamp()+interval '44 minutes'
 where id=v_session;
 perform set_config('test.cancel_guard_session_id',v_session::text,true);
end $cancel_guard_setup$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000012',true);
do $cancel_after_start$
begin
 begin
  perform public.idea_lab_cancel_education_lesson_session(
   current_setting('test.cancel_guard_session_id')::uuid,'Dars boshlanganidan keyingi test'
  );
  raise exception 'A lesson that has started must not be cancellable';
 exception when sqlstate '22023' then null;
 end;
end $cancel_after_start$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000013',true);
do $cancel_foreign$
begin
 begin
  perform public.idea_lab_cancel_education_lesson_session(
   current_setting('test.cancel_guard_session_id')::uuid,'Begona darsni bekor qilish testi'
  );
  raise exception 'A non-participant must not cancel another learner lesson';
 exception when sqlstate 'P0002' then null;
 end;
end $cancel_foreign$;

reset role;

reset role;
rollback;
