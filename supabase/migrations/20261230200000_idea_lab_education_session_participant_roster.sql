-- IDEA LAB Education: teacher-scoped roster for secure LiveKit participant permissions.
begin;

create or replace function public.idea_lab_list_my_education_session_participants(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_teacher uuid:=auth.uid();
  v_result jsonb;
begin
  if v_teacher is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode='22023',message='Session identifier is required';
  end if;
  if not exists(
    select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher and p.role='teacher'
  ) then
    raise exception using errcode='42501',message='Teacher profile required';
  end if;

  if exists(
    select 1 from idea_app.education_scheduled_lessons s
    where s.id=p_session_id and s.teacher_user_id=v_teacher and s.status='scheduled'
  ) then
    select coalesce(jsonb_agg(jsonb_build_object(
      'user_id',p.learner_user_id,
      'display_name',coalesce(ep.display_name,'O‘quvchi')
    ) order by ep.display_name),'[]'::jsonb)
    into v_result
    from idea_app.education_scheduled_lesson_participants p
    left join idea_app.education_profiles ep
      on ep.user_id=p.learner_user_id and ep.role='student'
    where p.session_id=p_session_id
      and p.teacher_user_id=v_teacher
      and p.status='scheduled';
    return coalesce(v_result,'[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id',b.learner_user_id,
    'display_name',coalesce(ep.display_name,'O‘quvchi')
  )),'[]'::jsonb)
  into v_result
  from idea_app.education_free_trial_bookings b
  left join idea_app.education_profiles ep
    on ep.user_id=b.learner_user_id and ep.role='student'
  where b.id=p_session_id
    and b.teacher_user_id=v_teacher
    and b.status='booked';

  if v_result='[]'::jsonb then
    raise exception using errcode='42501',message='This session is not owned by the teacher';
  end if;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_list_my_education_session_participants(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_session_participants(uuid) to authenticated;

comment on function public.idea_lab_list_my_education_session_participants(uuid) is
  'Returns only learner identities in a scheduled session owned by the authenticated teacher; used by the server to authorize LiveKit permission changes.';
commit;
