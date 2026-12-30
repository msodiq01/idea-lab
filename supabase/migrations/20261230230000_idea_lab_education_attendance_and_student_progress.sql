create or replace function public.idea_lab_mark_my_education_session_attendance(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_teacher uuid;
  v_kind text;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='student') then
    raise exception using errcode='42501',message='Student profile required';
  end if;
  select s.teacher_user_id into v_teacher
  from idea_app.education_scheduled_lesson_participants p
  join idea_app.education_scheduled_lessons s on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
  where p.session_id=p_session_id and p.learner_user_id=v_user and p.status='scheduled' and s.status='scheduled';
  if found then v_kind:='group';
  else
    select s.teacher_user_id into v_teacher
    from idea_app.education_lesson_sessions s
    where s.id=p_session_id and s.learner_user_id=v_user and s.status='scheduled';
    if found then v_kind:='individual'; end if;
  end if;
  if v_teacher is null then raise exception using errcode='42501',message='This learner is not enrolled in the session'; end if;

  insert into idea_app.education_session_learning_progress(
    session_id,session_kind,learner_user_id,teacher_user_id,attendance_status,reinforcement_status,exam_status
  ) values (p_session_id,v_kind,v_user,v_teacher,'present','pending','pending')
  on conflict(session_kind,session_id,learner_user_id) do update set
    attendance_status='present',updated_at=now();
  return jsonb_build_object('attendance_status','present','reinforcement_status','pending','exam_status','pending');
end;
$function$;

create or replace function public.idea_lab_list_my_education_learning_progress()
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
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  select coalesce(jsonb_agg(row_data order by starts_at desc),'[]'::jsonb)
  into v_result
  from (
    select jsonb_build_object(
      'session_id',p.session_id,'session_kind',p.session_kind,
      'lesson_title',l.title,'topic',coalesce(plan.topic,l.title),
      'teacher_display_name',coalesce(tp.display_name,'Ustoz'),
      'starts_at',s.starts_at,'timezone',s.timezone,
      'attendance_status',p.attendance_status,
      'reinforcement_status',p.reinforcement_status,
      'exam_status',p.exam_status,'best_score',p.best_score,
      'completed_at',p.completed_at
    ) as row_data,s.starts_at
    from idea_app.education_session_learning_progress p
    join idea_app.education_scheduled_lessons s on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
    join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    left join idea_app.education_teacher_public_profiles tp on tp.user_id=p.teacher_user_id
    left join idea_app.education_session_plans plan on plan.session_id=p.session_id and plan.session_kind='group'
    where p.learner_user_id=v_user and p.session_kind='group'
    union all
    select jsonb_build_object(
      'session_id',p.session_id,'session_kind',p.session_kind,
      'lesson_title',l.title,'topic',coalesce(plan.topic,l.title),
      'teacher_display_name',coalesce(tp.display_name,'Ustoz'),
      'starts_at',s.starts_at,'timezone',s.timezone,
      'attendance_status',p.attendance_status,
      'reinforcement_status',p.reinforcement_status,
      'exam_status',p.exam_status,'best_score',p.best_score,
      'completed_at',p.completed_at
    ) as row_data,s.starts_at
    from idea_app.education_session_learning_progress p
    join idea_app.education_lesson_sessions s on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
    join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    left join idea_app.education_teacher_public_profiles tp on tp.user_id=p.teacher_user_id
    left join idea_app.education_session_plans plan on plan.session_id=p.session_id and plan.session_kind='individual'
    where p.learner_user_id=v_user and p.session_kind='individual'
  ) items;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_mark_my_education_session_attendance(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_learning_progress() from public,anon,authenticated;
grant execute on function public.idea_lab_mark_my_education_session_attendance(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_learning_progress() to authenticated;