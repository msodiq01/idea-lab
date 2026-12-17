-- Education private messaging integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('a3000000-0000-4000-8000-000000000031'),
 ('a3000000-0000-4000-8000-000000000032'),
 ('a3000000-0000-4000-8000-000000000033'),
 ('a3000000-0000-4000-8000-000000000034');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,learning_level,learning_goal
) values
 ('a3000000-0000-4000-8000-000000000032','student','Message Learner',array['mathematics'],'beginner','Practice algebra'),
 ('a3000000-0000-4000-8000-000000000033','student','Unrelated Learner',array['mathematics'],'beginner','Practice algebra');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,
 teacher_verification_status
) values (
 'a3000000-0000-4000-8000-000000000031','teacher','Message Teacher',array['mathematics'],5,
 'Guided practice','Teaching qualification','verified'
);

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'b3000000-0000-4000-8000-000000000031','a3000000-0000-4000-8000-000000000031',
 'Message Teacher','Teacher profile.',array['uz'],'individual',5,true,'published',now(),now(),now()
);

insert into idea_app.education_teacher_lessons(
 id,teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values (
 'c3000000-0000-4000-8000-000000000031','a3000000-0000-4000-8000-000000000031',
 'Messaging lesson','mathematics','Private conversation lesson.',
 'A published lesson description long enough for the messaging integration test.',
 'beginner','individual','online',45,null,'published',now(),now(),
 'a3000000-0000-4000-8000-000000000034',now()
);

insert into idea_app.education_lesson_requests(
 id,lesson_id,learner_user_id,teacher_user_id,status,learner_message,
 decided_at,decided_by
) values
 ('d3000000-0000-4000-8000-000000000031','c3000000-0000-4000-8000-000000000031',
  'a3000000-0000-4000-8000-000000000032','a3000000-0000-4000-8000-000000000031',
  'pending','Can we discuss the lesson?',null,null),
 ('d3000000-0000-4000-8000-000000000032','c3000000-0000-4000-8000-000000000031',
  'a3000000-0000-4000-8000-000000000033','a3000000-0000-4000-8000-000000000031',
  'declined','Historical request.',now(),'a3000000-0000-4000-8000-000000000031');

do $$
declare
 list_oid oid:='public.idea_lab_list_education_lesson_messages(uuid)'::regprocedure;
 send_oid oid:='public.idea_lab_send_education_lesson_message(uuid,text)'::regprocedure;
 read_oid oid:='public.idea_lab_mark_education_lesson_messages_read(uuid)'::regprocedure;
 notification_oid oid:='public.idea_lab_list_my_education_message_notifications()'::regprocedure;
 count_oid oid:='public.idea_lab_count_my_education_unread_messages()'::regprocedure;
begin
 if not (select bool_and(prosecdef) from pg_proc where oid in(list_oid,send_oid,read_oid,notification_oid,count_oid)) then
  raise exception 'Messaging RPCs must be SECURITY DEFINER';
 end if;
 if has_function_privilege('anon',list_oid,'EXECUTE')
  or has_function_privilege('anon',send_oid,'EXECUTE')
  or has_function_privilege('anon',read_oid,'EXECUTE')
  or has_function_privilege('anon',notification_oid,'EXECUTE')
  or has_function_privilege('anon',count_oid,'EXECUTE') then
  raise exception 'Anonymous role must not execute messaging RPCs';
 end if;
 if has_table_privilege('authenticated','idea_app.education_lesson_messages','SELECT')
  or has_table_privilege('authenticated','idea_app.education_lesson_messages','INSERT')
  or has_table_privilege('authenticated','idea_app.education_lesson_messages','UPDATE') then
  raise exception 'Browser role must not directly access private message rows';
 end if;
 if not (select relrowsecurity and relforcerowsecurity
  from pg_class where oid='idea_app.education_lesson_messages'::regclass) then
  raise exception 'Private messages table must enforce RLS';
 end if;
end $$;

set local role anon;
do $$
begin
 begin
  perform public.idea_lab_list_education_lesson_messages('d3000000-0000-4000-8000-000000000031');
  raise exception 'Anonymous messaging unexpectedly succeeded';
 exception when insufficient_privilege then null; end;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000032',true);
do $$
declare message_id uuid; rows jsonb; notices jsonb; own_read integer;
begin
 message_id:=public.idea_lab_send_education_lesson_message(
  'd3000000-0000-4000-8000-000000000031','Assalomu alaykum, dars haqida savolim bor.'
 );
 if message_id is null then raise exception 'Learner message was not created'; end if;
 rows:=public.idea_lab_list_education_lesson_messages('d3000000-0000-4000-8000-000000000031');
 if jsonb_array_length(rows)<>1 or rows->0->>'sender_id'<>'a3000000-0000-4000-8000-000000000032' then
  raise exception 'Learner must see their own request conversation';
 end if;
 own_read:=public.idea_lab_mark_education_lesson_messages_read('d3000000-0000-4000-8000-000000000031');
 if own_read<>0 then raise exception 'Sender must not mark their own message as read'; end if;
 if public.idea_lab_count_my_education_unread_messages()<>0 then
  raise exception 'Sender must not count their own message as unread';
 end if;
 notices:=public.idea_lab_list_my_education_message_notifications();
 if jsonb_array_length(notices)<>0 then raise exception 'Sender must not receive a notification for their own message'; end if;
 begin
  perform public.idea_lab_send_education_lesson_message('d3000000-0000-4000-8000-000000000031','   ');
  raise exception 'Empty message unexpectedly accepted';
 exception when invalid_parameter_value then null; end;
 begin
  perform public.idea_lab_send_education_lesson_message(
   'd3000000-0000-4000-8000-000000000032','Cannot message a declined request'
  );
  raise exception 'Declined request accepted a new message';
 exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000031',true);
do $$
declare rows jsonb; notices jsonb; marked integer;
begin
 rows:=public.idea_lab_list_education_lesson_messages('d3000000-0000-4000-8000-000000000031');
 if jsonb_array_length(rows)<>1 or rows->0->>'read_at' is not null then
  raise exception 'Teacher must see unread learner message';
 end if;
 notices:=public.idea_lab_list_my_education_message_notifications();
 if jsonb_array_length(notices)<>1 or notices->0->>'sender_display_name'<>'Message Learner' then
  raise exception 'Teacher notification must show only the incoming learner message';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>1 then
  raise exception 'Teacher unread count must include the incoming learner message';
 end if;
 marked:=public.idea_lab_mark_education_lesson_messages_read('d3000000-0000-4000-8000-000000000031');
 if marked<>1 then raise exception 'Teacher must mark the learner message as read'; end if;
 if public.idea_lab_count_my_education_unread_messages()<>0 then
  raise exception 'Teacher unread count must clear after reading';
 end if;
 notices:=public.idea_lab_list_my_education_message_notifications();
 if notices->0->>'read_at' is null then raise exception 'Read notification must expose read receipt'; end if;
 perform public.idea_lab_send_education_lesson_message(
  'd3000000-0000-4000-8000-000000000031','Va alaykum assalom. Marhamat, savolingizni yozing.'
 );
 rows:=public.idea_lab_list_education_lesson_messages('d3000000-0000-4000-8000-000000000031');
 if jsonb_array_length(rows)<>2 then raise exception 'Teacher reply was not persisted'; end if;
 if rows->1->>'sender_id'<>'a3000000-0000-4000-8000-000000000031' then
  raise exception 'Teacher reply sender is incorrect';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000032',true);
do $$
declare notices jsonb;
begin
 notices:=public.idea_lab_list_my_education_message_notifications();
 if jsonb_array_length(notices)<>1 or notices->0->>'sender_display_name'<>'Message Teacher' then
  raise exception 'Learner must receive teacher reply notification';
 end if;
 if public.idea_lab_count_my_education_unread_messages()<>1 then
  raise exception 'Learner unread count must include the teacher reply';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a3000000-0000-4000-8000-000000000033',true);
do $$
declare notices jsonb;
begin
 notices:=public.idea_lab_list_my_education_message_notifications();
 if jsonb_array_length(notices)<>0 then raise exception 'Unrelated learner received another learner notification'; end if;
 if public.idea_lab_count_my_education_unread_messages()<>0 then
  raise exception 'Unrelated learner received another learner unread count';
 end if;
 begin
  perform public.idea_lab_list_education_lesson_messages('d3000000-0000-4000-8000-000000000031');
  raise exception 'Unrelated learner read another conversation';
 exception when insufficient_privilege then null; end;
 begin
  perform public.idea_lab_send_education_lesson_message(
   'd3000000-0000-4000-8000-000000000031','Unauthorized message'
  );
  raise exception 'Unrelated learner sent a message';
 exception when insufficient_privilege then null; end;
end $$;

reset role;
do $$
begin
 if (select count(*) from idea_app.education_lesson_messages
     where request_id='d3000000-0000-4000-8000-000000000031')<>2 then
  raise exception 'Expected two messages in the participant conversation';
 end if;
 if exists(select 1 from idea_app.education_lesson_messages
   where request_id='d3000000-0000-4000-8000-000000000032') then
  raise exception 'Declined request must not receive new messages';
 end if;
end $$;

rollback;
