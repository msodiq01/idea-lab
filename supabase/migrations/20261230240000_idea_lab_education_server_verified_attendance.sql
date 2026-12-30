create or replace function public.idea_lab_mark_education_session_attendance_for_service(
  p_session_id uuid,
  p_learner_user_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_teacher uuid;
  v_kind text;
begin
  if p_session_id is null or p_learner_user_id is null then
    raise exception using errcode='22023',message='Session and learner identifiers are required';
  end if;
  select s.teacher_user_id into v_teacher
  from idea_app.education_scheduled_lesson_participants p
  join idea_app.education_scheduled_lessons s on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
  where p.session_id=p_session_id and p.learner_user_id=p_learner_user_id
    and p.status='scheduled' and s.status='scheduled';
  if found then v_kind:='group';
  else
    select s.teacher_user_id into v_teacher
    from idea_app.education_lesson_sessions s
    where s.id=p_session_id and s.learner_user_id=p_learner_user_id and s.status='scheduled';
    if found then v_kind:='individual'; end if;
  end if;
  if v_teacher is null then
    raise exception using errcode='42501',message='Learner is not enrolled in this session';
  end if;
  insert into idea_app.education_session_learning_progress(
    session_id,session_kind,learner_user_id,teacher_user_id,attendance_status,reinforcement_status,exam_status
  ) values (p_session_id,v_kind,p_learner_user_id,v_teacher,'present','pending','pending')
  on conflict(session_kind,session_id,learner_user_id) do update set
    attendance_status='present',updated_at=now();
  return jsonb_build_object('attendance_status','present');
end;
$function$;

revoke all on function public.idea_lab_mark_my_education_session_attendance(uuid) from public,anon,authenticated,service_role;
revoke all on function public.idea_lab_mark_education_session_attendance_for_service(uuid,uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_mark_education_session_attendance_for_service(uuid,uuid) to service_role;