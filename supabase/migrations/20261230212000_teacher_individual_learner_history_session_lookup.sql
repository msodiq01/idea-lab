create or replace function public.idea_lab_get_teacher_education_session_learner(p_session_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_teacher uuid := auth.uid();
  v_learner uuid;
begin
  if v_teacher is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode = '22023', message = 'Session is required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id = v_teacher and p.role = 'teacher'
  ) then
    raise exception using errcode = '42501', message = 'Teacher profile required';
  end if;

  select s.learner_user_id
    into v_learner
  from idea_app.education_lesson_sessions s
  where s.id = p_session_id
    and s.teacher_user_id = v_teacher;

  if v_learner is null then
    raise exception using errcode = '42501', message = 'Bu individual dars sizga tegishli emas yoki o‘quvchi topilmadi';
  end if;

  return v_learner;
end;
$function$;

revoke all on function public.idea_lab_get_teacher_education_session_learner(uuid) from public;
revoke all on function public.idea_lab_get_teacher_education_session_learner(uuid) from anon;
grant execute on function public.idea_lab_get_teacher_education_session_learner(uuid) to authenticated;
