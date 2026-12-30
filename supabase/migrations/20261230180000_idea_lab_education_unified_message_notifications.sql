-- Include scheduled lessons and free-trial bookings in one private unread/notification feed.
begin;

create or replace function public.idea_lab_list_my_education_message_notifications()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_result jsonb;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;

 select coalesce(jsonb_agg(n.payload order by n.created_at desc,n.message_id desc),'[]'::jsonb)
 into v_result
 from (
  select x.message_id,x.created_at,x.payload
  from (
   select m.id as message_id,m.created_at,
    jsonb_build_object(
     'message_id',m.id,'request_id',r.id,'booking_id',null,
     'lesson_id',r.lesson_id,'lesson_title',l.title,
     'sender_id',m.sender_user_id,
     'sender_display_name',case
      when r.teacher_user_id=v_user then coalesce((
       select p.display_name from idea_app.education_profiles p
       where p.user_id=r.learner_user_id and p.role='student'
      ),'O‘quvchi')
      else coalesce(nullif(r.teacher_display_name_snapshot,''),'Ustoz')
     end,
     'body',m.body,'created_at',m.created_at,'read_at',m.read_at,
     'conversation_type','lesson'
    ) as payload
   from idea_app.education_lesson_messages m
   join idea_app.education_lesson_requests r on r.id=m.request_id
   join idea_app.education_teacher_lessons l on l.id=r.lesson_id
   where v_user in (r.teacher_user_id,r.learner_user_id)
     and m.sender_user_id<>v_user

   union all

   select m.id as message_id,m.created_at,
    jsonb_build_object(
     'message_id',m.id,'request_id',null,'booking_id',b.id,
     'lesson_id',null,'lesson_title','Bepul sinov darsi',
     'sender_id',m.sender_user_id,
     'sender_display_name',coalesce((
      select p.display_name from idea_app.education_profiles p
      where p.user_id=case when b.teacher_user_id=v_user then b.learner_user_id else b.teacher_user_id end
       and p.role=case when b.teacher_user_id=v_user then 'student' else 'teacher' end
     ),case when b.teacher_user_id=v_user then 'O‘quvchi' else 'Ustoz' end),
     'body',m.body,'created_at',m.created_at,'read_at',m.read_at,
     'conversation_type','free_trial'
    ) as payload
   from idea_app.education_free_trial_messages m
   join idea_app.education_free_trial_bookings b on b.id=m.booking_id
   where v_user in (b.teacher_user_id,b.learner_user_id)
     and m.sender_user_id<>v_user
  ) x
  order by x.created_at desc,x.message_id desc
  limit 50
 ) n;
 return v_result;
end;
$function$;

create or replace function public.idea_lab_count_my_education_unread_messages()
returns bigint
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_count bigint;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;

 select
  (select count(*) from idea_app.education_lesson_messages m
   join idea_app.education_lesson_requests r on r.id=m.request_id
   where v_user in (r.teacher_user_id,r.learner_user_id)
    and m.sender_user_id<>v_user and m.read_at is null)
  +
  (select count(*) from idea_app.education_free_trial_messages m
   join idea_app.education_free_trial_bookings b on b.id=m.booking_id
   where v_user in (b.teacher_user_id,b.learner_user_id)
    and m.sender_user_id<>v_user and m.read_at is null)
 into v_count;
 return v_count;
end;
$function$;

revoke all on function public.idea_lab_list_my_education_message_notifications() from public,anon,authenticated;
revoke all on function public.idea_lab_count_my_education_unread_messages() from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_message_notifications() to authenticated;
grant execute on function public.idea_lab_count_my_education_unread_messages() to authenticated;

commit;
