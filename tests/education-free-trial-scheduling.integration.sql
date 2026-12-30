-- Free live trial scheduling integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('93000000-0000-4000-8000-000000000001'),
 ('93000000-0000-4000-8000-000000000002'),
 ('93000000-0000-4000-8000-000000000003'),
 ('93000000-0000-4000-8000-000000000099');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values (
 '93000000-0000-4000-8000-000000000001','teacher','Verified Trial Teacher',
 array['mathematics'],5,'Guided practice','Teacher qualification'
);

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,learning_level,learning_goal
) values
 ('93000000-0000-4000-8000-000000000002','student','Trial Learner One',array['mathematics'],'beginner','Learn algebra'),
 ('93000000-0000-4000-8000-000000000003','student','Trial Learner Two',array['mathematics'],'beginner','Learn algebra');

insert into idea_app.education_teacher_lessons(
 teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values (
 '93000000-0000-4000-8000-000000000001','Trial mathematics lesson','mathematics',
 'Build confidence in mathematics.','A published teacher lesson with guided practice and a clear learning plan.',
 'beginner','individual','online',45,null,'published',now(),now(),
 '93000000-0000-4000-8000-000000000099',now()
);

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'a3000000-0000-4000-8000-000000000001',
 '93000000-0000-4000-8000-000000000001',
 'Verified Trial Teacher','Clear explanations and guided practice.',
 array['uz','en'],'individual',5,true,'published',now(),now(),now()
);

do $$
declare
 public_list oid := 'public.idea_lab_list_public_education_free_trial_slots(uuid,timestamptz,timestamptz,integer)'::regprocedure;
 create_slot oid := 'public.idea_lab_create_my_education_free_trial_slot(timestamptz,integer,text)'::regprocedure;
 get_slots oid := 'public.idea_lab_get_my_education_free_trial_slots()'::regprocedure;
 cancel_slot oid := 'public.idea_lab_cancel_my_education_free_trial_slot(uuid)'::regprocedure;
 book_slot oid := 'public.idea_lab_book_education_free_trial(uuid)'::regprocedure;
 cancel_booking oid := 'public.idea_lab_cancel_my_education_free_trial_booking(uuid)'::regprocedure;
 my_bookings oid := 'public.idea_lab_get_my_education_free_trial_bookings()'::regprocedure;
begin
 if not (select relrowsecurity from pg_class where oid='idea_app.education_free_trial_slots'::regclass)
   or not (select relrowsecurity from pg_class where oid='idea_app.education_free_trial_bookings'::regclass) then
   raise exception 'Trial scheduling tables must have RLS enabled';
 end if;
 if has_table_privilege('anon','idea_app.education_free_trial_slots','SELECT')
   or has_table_privilege('authenticated','idea_app.education_free_trial_slots','SELECT')
   or has_table_privilege('authenticated','idea_app.education_free_trial_bookings','INSERT') then
   raise exception 'Trial tables must not be directly exposed through Data API grants';
 end if;
 if exists (select 1 from pg_proc where oid in (public_list,create_slot,get_slots,cancel_slot,book_slot,cancel_booking,my_bookings) and prosecdef) then
   raise exception 'Public PostgREST wrappers must remain SECURITY INVOKER';
 end if;
 if has_function_privilege('anon',create_slot,'EXECUTE')
   or has_function_privilege('anon',get_slots,'EXECUTE')
   or has_function_privilege('anon',cancel_slot,'EXECUTE')
   or has_function_privilege('anon',book_slot,'EXECUTE')
   or has_function_privilege('anon',cancel_booking,'EXECUTE')
   or has_function_privilege('anon',my_bookings,'EXECUTE') then
   raise exception 'Anonymous role must not execute private trial booking actions';
 end if;
 if not has_function_privilege('anon',public_list,'EXECUTE')
   or not has_function_privilege('authenticated',book_slot,'EXECUTE')
   or not has_function_privilege('authenticated',my_bookings,'EXECUTE') then
   raise exception 'Expected trial public listing or authenticated booking grants are missing';
 end if;
 if not (select prosecdef from pg_proc where oid='idea_private.get_my_education_free_trial_bookings()'::regprocedure)
   or not (select prosecdef from pg_proc where oid='idea_private.book_education_free_trial(uuid)'::regprocedure)
   or not (select prosecdef from pg_proc where oid='idea_private.create_my_education_free_trial_slot(timestamptz,integer,text)'::regprocedure) then
   raise exception 'Internal scheduling transaction functions must be SECURITY DEFINER';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000001',true);
do $$
declare
 first_slot jsonb;
 second_slot jsonb;
 third_slot jsonb;
begin
 first_slot:=public.idea_lab_create_my_education_free_trial_slot(
   date_trunc('minute',now()+interval '2 days'),20,'Asia/Tashkent'
 );
 if first_slot->>'status'<>'open' or first_slot->>'timezone'<>'Asia/Tashkent' then
   raise exception 'Teacher trial slot creation failed';
 end if;
 second_slot:=public.idea_lab_create_my_education_free_trial_slot(
   date_trunc('minute',now()+interval '3 days'),30,'Europe/London'
 );
 if second_slot->>'status'<>'open' or second_slot->>'timezone'<>'Europe/London' then
   raise exception 'Global IANA timezone support failed';
 end if;
 third_slot:=public.idea_lab_create_my_education_free_trial_slot(
   date_trunc('minute',now()+interval '4 days'),15,'Asia/Tashkent'
 );
 begin
   perform public.idea_lab_create_my_education_free_trial_slot(
     (first_slot->>'starts_at')::timestamptz+interval '5 minutes',20,'Asia/Tashkent'
   );
   raise exception 'Overlapping teacher trial slots were accepted';
 exception when sqlstate '23P01' then null; end;
 begin
   perform public.idea_lab_create_my_education_free_trial_slot(
     date_trunc('minute',now()+interval '2 days 4 hours'),20,'Not/A_Real_Zone'
   );
   raise exception 'Invalid IANA timezone was accepted';
 exception when sqlstate '22023' then null; end;
 begin
   perform public.idea_lab_create_my_education_free_trial_slot(
     date_trunc('minute',now()+interval '2 days 5 hours'),25,'Asia/Tashkent'
   );
   raise exception 'Unsupported free trial duration was accepted';
 exception when sqlstate '22023' then null; end;
 if jsonb_array_length(public.idea_lab_get_my_education_free_trial_slots())<>3 then
   raise exception 'Teacher must see their own created slots';
 end if;
 perform public.idea_lab_cancel_my_education_free_trial_slot((third_slot->>'slot_id')::uuid);
 if not exists(
   select 1 from jsonb_array_elements(public.idea_lab_get_my_education_free_trial_slots()) as item
   where item->>'slot_id'=third_slot->>'slot_id' and item->>'status'='cancelled'
 ) then
   raise exception 'Teacher could not cancel their own open slot';
 end if;
end $$;
reset role;

-- Anonymous visitors can see only the public time projection, not owner IDs or booking records.
set local role anon;
do $$
declare result jsonb;
begin
 result:=public.idea_lab_list_public_education_free_trial_slots(
   'a3000000-0000-4000-8000-000000000001',now(),now()+interval '30 days',20
 );
 if jsonb_array_length(result)<>2 then
   raise exception 'Public trial slot list should contain both approved teacher slots';
 end if;
 if result->0 ? 'teacher_user_id' or result->0 ? 'learner_user_id' then
   raise exception 'Internal participant identifiers leaked from public trial slots';
 end if;
end $$;
reset role;

-- Student One books the first slot; the booking and slot status change must be atomic.
set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000002',true);
do $$
declare
 slots jsonb;
 chosen uuid;
 booked jsonb;
 renewed jsonb;
 second_slot uuid;
 my_bookings jsonb;
begin
 slots:=public.idea_lab_list_public_education_free_trial_slots(
   'a3000000-0000-4000-8000-000000000001',now(),now()+interval '30 days',20
 );
 chosen:=(slots->0->>'slot_id')::uuid;
 second_slot:=(slots->1->>'slot_id')::uuid;
 booked:=public.idea_lab_book_education_free_trial(chosen);
 if booked->>'status'<>'booked' or booked->>'teacher_name'<>'Verified Trial Teacher' then
   raise exception 'Student free trial booking failed';
 end if;
 if jsonb_array_length(public.idea_lab_list_education_trial_messages((booked->>'booking_id')::uuid))<>0 then
   raise exception 'New free-trial conversation should start empty';
 end if;
 perform public.idea_lab_send_education_trial_message((booked->>'booking_id')::uuid,'Sinov darsi uchun salom');
 if jsonb_array_length(public.idea_lab_list_education_trial_messages((booked->>'booking_id')::uuid))<>1 then
   raise exception 'Learner trial message was not persisted';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>0 then
   raise exception 'Trial sender must not count their own message as unread';
 end if;
 if jsonb_array_length(public.idea_lab_list_my_education_message_notifications())<>0 then
   raise exception 'Trial sender must not receive a notification for their own message';
 end if;
 my_bookings:=public.idea_lab_get_my_education_free_trial_bookings();
 if jsonb_array_length(my_bookings)<>1
   or my_bookings->0->>'teacher_name'<>'Verified Trial Teacher'
   or my_bookings->0->>'status'<>'booked' then
   raise exception 'Learner booking history did not return their own booked trial';
 end if;
 if my_bookings->0 ? 'teacher_user_id' or my_bookings->0 ? 'learner_user_id'
   or my_bookings->0 ? 'email' or my_bookings->0 ? 'phone' then
   raise exception 'Private identity or contact fields leaked into learner booking history';
 end if;
 if jsonb_array_length(public.idea_lab_list_public_education_free_trial_slots(
   'a3000000-0000-4000-8000-000000000001',now(),now()+interval '30 days',20
 ))<>1 then
   raise exception 'Booked slot remained in public availability';
 end if;
 begin
   perform public.idea_lab_book_education_free_trial(second_slot);
   raise exception 'Same student booked multiple active trials with the same teacher';
 exception when sqlstate '23505' then null; end;

 -- Save the fixture IDs. The clock simulation below runs as the database owner,
 -- not as authenticated, because base table access is intentionally revoked.
 perform set_config('test.free_trial_chosen_slot_id',chosen::text,true);
 perform set_config('test.free_trial_second_slot_id',second_slot::text,true);
 perform set_config('test.free_trial_first_booking_id',booked->>'booking_id',true);
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000001',true);
do $free_trial_chat$
declare booking_id uuid:=current_setting('test.free_trial_first_booking_id')::uuid; messages jsonb;
begin
 messages:=public.idea_lab_list_education_trial_messages(booking_id);
 if jsonb_array_length(messages)<>1 or messages->0->>'body'<>'Sinov darsi uchun salom' then
  raise exception 'Teacher could not read learner free-trial message';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>1 then
  raise exception 'Teacher unread count must include the incoming free-trial message';
 end if;
 if jsonb_array_length(public.idea_lab_list_my_education_message_notifications())<>1
    or public.idea_lab_list_my_education_message_notifications()->0->>'booking_id'<>booking_id::text
    or public.idea_lab_list_my_education_message_notifications()->0->>'conversation_type'<>'free_trial' then
  raise exception 'Teacher must receive a booking-linked free-trial notification';
 end if;
 if public.idea_lab_mark_education_trial_messages_read(booking_id)<>1 then
  raise exception 'Teacher could not mark learner trial message read';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>0 then
  raise exception 'Teacher unread count must clear after reading trial message';
 end if;
 perform public.idea_lab_send_education_trial_message(booking_id,'Uchrashuvda ko‘rishamiz');
end $free_trial_chat$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000002',true);
do $free_trial_chat$
declare booking_id uuid:=current_setting('test.free_trial_first_booking_id')::uuid; messages jsonb;
begin
 messages:=public.idea_lab_list_education_trial_messages(booking_id);
 if jsonb_array_length(messages)<>2 or messages->0->>'read_at' is null
    or messages->1->>'body'<>'Uchrashuvda ko‘rishamiz' then
  raise exception 'Learner could not see teacher reply/read receipt';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>1 then
  raise exception 'Learner unread count must include teacher free-trial reply';
 end if;
 if jsonb_array_length(public.idea_lab_list_my_education_message_notifications())<>1
    or public.idea_lab_list_my_education_message_notifications()->0->>'booking_id'<>booking_id::text then
  raise exception 'Learner must receive booking-linked free-trial notification';
 end if;
end $free_trial_chat$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000003',true);
do $free_trial_chat$
declare booking_id uuid:=current_setting('test.free_trial_first_booking_id')::uuid;
begin
 begin
  perform public.idea_lab_list_education_trial_messages(booking_id);
  raise exception 'Unrelated learner read another free-trial conversation';
 exception when sqlstate '42501' then null; end;
 begin
  perform public.idea_lab_send_education_trial_message(booking_id,'Ruxsatsiz xabar');
  raise exception 'Unrelated learner sent a free-trial message';
 exception when sqlstate '42501' then null; end;
end $free_trial_chat$;
reset role;

-- Advance the first booked slot into the past using the privileged test role.
update idea_app.education_free_trial_slots
set starts_at=now()-interval '1 day',
    ends_at=now()-interval '1 day'+interval '20 minutes'
where id=current_setting('test.free_trial_chosen_slot_id')::uuid
  and status='booked';

-- The same learner can book again after the previous trial has ended.
set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000002',true);
do $$
declare
 chosen uuid:=current_setting('test.free_trial_chosen_slot_id')::uuid;
 second_slot uuid:=current_setting('test.free_trial_second_slot_id')::uuid;
 first_booking uuid:=current_setting('test.free_trial_first_booking_id')::uuid;
 renewed jsonb;
 my_bookings jsonb;
 prior_status text;
 prior_slot_status text;
begin
 renewed:=public.idea_lab_book_education_free_trial(second_slot);
 if renewed->>'status'<>'booked' then
   raise exception 'Expired trial did not release teacher/learner pair';
 end if;
 my_bookings:=public.idea_lab_get_my_education_free_trial_bookings();
 if jsonb_array_length(my_bookings)<>2
   or not exists (
     select 1 from jsonb_array_elements(my_bookings) as item
     where item->>'status'='expired'
   ) then
   raise exception 'Learner booking history did not retain expired trial history';
 end if;

 -- The booking id is retained only in the private booking table, not in the public listing.
 perform public.idea_lab_cancel_my_education_free_trial_booking((renewed->>'booking_id')::uuid);
 my_bookings:=public.idea_lab_get_my_education_free_trial_bookings();
 if not exists (
   select 1 from jsonb_array_elements(my_bookings) as item
   where item->>'status'='cancelled'
 ) then
   raise exception 'Learner booking history did not retain cancellation state';
 end if;
 if jsonb_array_length(public.idea_lab_list_public_education_free_trial_slots(
   'a3000000-0000-4000-8000-000000000001',now(),now()+interval '30 days',20
 ))<>1 then
   raise exception 'Cancelled future trial did not reopen its slot';
 end if;
end $$;
reset role;

-- A second learner can book the reopened slot. A non-participant cannot cancel it.
set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000003',true);
do $$
declare
 slots jsonb;
 chosen uuid;
 booked jsonb;
 my_bookings jsonb;
begin
 slots:=public.idea_lab_list_public_education_free_trial_slots(
   'a3000000-0000-4000-8000-000000000001',now(),now()+interval '30 days',20
 );
 chosen:=(slots->0->>'slot_id')::uuid;
 booked:=public.idea_lab_book_education_free_trial(chosen);
 if booked->>'status'<>'booked' then raise exception 'Second learner could not book reopened slot'; end if;
 my_bookings:=public.idea_lab_get_my_education_free_trial_bookings();
 if jsonb_array_length(my_bookings)<>1 or my_bookings->0->>'status'<>'booked' then
   raise exception 'Second learner booking history returned an incorrect result';
 end if;
 perform set_config('test.free_trial_booking_id',booked->>'booking_id',true);
end $$;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000002',true);
do $$
declare my_bookings jsonb;
begin
  my_bookings:=public.idea_lab_get_my_education_free_trial_bookings();
  if jsonb_array_length(my_bookings)<>2
     or exists (
       select 1 from jsonb_array_elements(my_bookings) as item
       where item->>'booking_id'=current_setting('test.free_trial_booking_id')
     )
     or not exists (
       select 1 from jsonb_array_elements(my_bookings) as item
       where item->>'status'='expired'
     )
     or not exists (
       select 1 from jsonb_array_elements(my_bookings) as item
       where item->>'status'='cancelled'
     ) then
    raise exception 'Learner booking history exposed another learner booking';
  end if;
  begin
    perform public.idea_lab_cancel_my_education_free_trial_booking(
      current_setting('test.free_trial_booking_id')::uuid
    );
    raise exception 'Non-participant cancellation unexpectedly succeeded';
  exception when sqlstate 'P0002' then null; end;
end $$;
reset role;

rollback;
