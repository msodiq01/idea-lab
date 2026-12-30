begin;

create or replace function public.idea_lab_apply_to_education_course_group(p_group_id uuid,p_message text default '')
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_application_id uuid; v_status text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='student') then
  raise exception using errcode='42501',message='Student profile required';
 end if;
 if char_length(coalesce(p_message,''))>800 then raise exception using errcode='22023',message='Izoh juda uzun'; end if;
 if not exists(select 1 from idea_app.education_course_groups g join idea_app.education_courses c on c.id=g.course_id
  where g.id=p_group_id and g.status in ('collecting','trial') and c.status='published' and g.teacher_user_id<>v_user) then
  raise exception using errcode='42501',message='Guruhga qabul hozir ochiq emas';
 end if;
 if exists(select 1 from idea_app.education_course_group_members m
  where m.group_id=p_group_id and m.learner_user_id=v_user and m.member_status in ('trial','active')) then
  raise exception using errcode='23505',message='Siz ushbu guruh a’zosisiz';
 end if;
 insert into idea_app.education_course_group_applications(group_id,learner_user_id,message)
 values(p_group_id,v_user,coalesce(p_message,''))
 on conflict(group_id,learner_user_id) do update
 set message=excluded.message,status='pending',decided_at=null
 where idea_app.education_course_group_applications.status in ('rejected','withdrawn')
 returning id,status into v_application_id,v_status;
 if v_application_id is null then
  select id,status into v_application_id,v_status from idea_app.education_course_group_applications
  where group_id=p_group_id and learner_user_id=v_user;
 end if;
 return jsonb_build_object('application_id',v_application_id,'status',v_status);
end;
$function$;

create or replace function public.idea_lab_list_my_education_course_group_sessions(p_group_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(row_data order by starts_at),'[]'::jsonb) into v_rows
 from (
  select gs.starts_at,jsonb_build_object(
   'session_id',gs.session_id,'group_id',gs.group_id,'group_title',g.title,
   'course_title',c.title,'level_title',l.title,'topic_id',t.id,'topic_number',t.topic_number,
   'topic_title',t.title,'session_type',gs.session_type,'starts_at',gs.starts_at,
   'ends_at',gs.ends_at,'timezone',g.timezone,'session_status',s.status,
   'participant_count',(select count(*) from idea_app.education_scheduled_lesson_participants p
    where p.session_id=gs.session_id),
   'teacher_owner',(g.teacher_user_id=v_user)
  ) as row_data
  from idea_app.education_course_group_sessions gs
  join idea_app.education_course_groups g on g.id=gs.group_id
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  join idea_app.education_course_topics t on t.id=gs.topic_id
  join idea_app.education_scheduled_lessons s on s.id=gs.session_id
  where (p_group_id is null or gs.group_id=p_group_id)
   and (g.teacher_user_id=v_user or exists(
    select 1 from idea_app.education_course_group_members m
    where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')
   ))
 ) rows;
 return v_rows;
end;
$function$;

create or replace function public.idea_lab_get_my_education_course_group_session(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb; v_role text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select case when g.teacher_user_id=v_user then 'teacher' else 'student' end,
  jsonb_build_object(
   'session_id',gs.session_id,'group_id',gs.group_id,'group_title',g.title,
   'course_title',c.title,'level_title',l.title,'topic_id',t.id,'topic_title',t.title,
   'session_type',gs.session_type,'starts_at',gs.starts_at,'ends_at',gs.ends_at,
   'timezone',g.timezone,'status',s.status,
   'has_plan',(p.session_id is not null),
   'question_count',case when jsonb_typeof(p.assessment_questions)='array'
      then jsonb_array_length(p.assessment_questions) else 0 end,
   'assessment_type',p.assessment_type
  )
 into v_role,v_result
 from idea_app.education_course_group_sessions gs
 join idea_app.education_course_groups g on g.id=gs.group_id
 join idea_app.education_courses c on c.id=g.course_id
 join idea_app.education_course_levels l on l.id=g.level_id
 join idea_app.education_course_topics t on t.id=gs.topic_id
 join idea_app.education_scheduled_lessons s on s.id=gs.session_id
 left join idea_app.education_session_plans p
  on p.session_id=gs.session_id and p.session_kind='group' and p.teacher_user_id=g.teacher_user_id
 where gs.session_id=p_session_id
  and (g.teacher_user_id=v_user or exists(
   select 1 from idea_app.education_scheduled_lesson_participants sp
   join idea_app.education_course_group_members m
    on m.group_id=sp.course_group_id and m.learner_user_id=sp.learner_user_id
   where sp.session_id=gs.session_id and sp.learner_user_id=v_user
    and sp.course_group_id=g.id and sp.status in ('scheduled','present')
    and m.member_status in ('trial','active')
  ));
 if v_result is null then
  raise exception using errcode='42501',message='Ushbu guruh darsiga kirish huquqingiz yo‘q';
 end if;
 return v_result||jsonb_build_object('role',v_role);
end;
$function$;

revoke all on function public.idea_lab_apply_to_education_course_group(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_course_group_sessions(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_course_group_session(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_apply_to_education_course_group(uuid,text) to authenticated;
grant execute on function public.idea_lab_list_my_education_course_group_sessions(uuid) to authenticated;
grant execute on function public.idea_lab_get_my_education_course_group_session(uuid) to authenticated;

commit;