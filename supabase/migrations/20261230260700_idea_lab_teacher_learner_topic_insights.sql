-- Teacher-scoped learner history across group and individual lessons.
create or replace function public.idea_lab_get_teacher_education_learner_history(p_learner_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_teacher uuid := auth.uid();
  v_rows jsonb;
begin
  if v_teacher is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  if p_learner_user_id is null then
    raise exception using errcode='22023', message='Learner is required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher and p.role='teacher'
  ) then
    raise exception using errcode='42501', message='Teacher profile required';
  end if;

  with teacher_sessions as (
    select s.id as session_id, 'group'::text as session_kind,
      s.starts_at, s.ends_at, s.status as session_status,
      s.lesson_format, coalesce(l.title,'Guruh darsi') as lesson_title
    from idea_app.education_scheduled_lessons s
    left join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    where s.teacher_user_id=v_teacher
      and exists (
        select 1 from idea_app.education_scheduled_lesson_participants p
        where p.session_id=s.id and p.teacher_user_id=v_teacher
          and p.learner_user_id=p_learner_user_id and p.status='scheduled'
      )
    union all
    select s.id, 'individual'::text, s.starts_at, s.ends_at, s.status,
      coalesce(l.lesson_format,'individual'), coalesce(l.title,'Individual dars')
    from idea_app.education_lesson_sessions s
    left join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    where s.teacher_user_id=v_teacher and s.learner_user_id=p_learner_user_id
  ),
  history as (
    select ts.*,
      coalesce(lp.attendance_status,'pending') as attendance_status,
      coalesce(lp.reinforcement_status,'pending') as reinforcement_status,
      coalesce(lp.exam_status,'pending') as exam_status,
      lp.best_score,
      coalesce(sp.topic,ts.lesson_title) as topic,
      a.latest_teacher_feedback,
      coalesce(a.attempt_count,0) as attempt_count,
      a.latest_score, a.last_activity_at
    from teacher_sessions ts
    left join idea_app.education_session_learning_progress lp
      on lp.session_id=ts.session_id and lp.session_kind=ts.session_kind
      and lp.learner_user_id=p_learner_user_id and lp.teacher_user_id=v_teacher
    left join lateral (
      select count(*)::integer as attempt_count,
        (array_agg(coalesce(x.teacher_score,x.score) order by x.created_at desc))[1] as latest_score,
        (array_agg(x.teacher_feedback order by x.created_at desc) filter (where x.teacher_feedback is not null and btrim(x.teacher_feedback) <> ''))[1] as latest_teacher_feedback,
        max(coalesce(x.reviewed_at,x.submitted_at,x.created_at)) as last_activity_at
      from idea_app.education_assessment_attempts x
      where x.session_id=ts.session_id and x.session_kind=ts.session_kind
        and x.learner_user_id=p_learner_user_id and x.teacher_user_id=v_teacher
        and x.status <> 'in_progress'
    ) a on true
    left join idea_app.education_session_plans sp
      on sp.session_id=ts.session_id and sp.session_kind=ts.session_kind
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'session_id',session_id,'session_kind',session_kind,
    'starts_at',starts_at,'ends_at',ends_at,'session_status',session_status,
    'lesson_format',lesson_format,'lesson_title',lesson_title,'topic',topic,
    'teacher_feedback',latest_teacher_feedback,
    'attendance_status',attendance_status,
    'reinforcement_status',reinforcement_status,
    'exam_status',exam_status,'best_score',best_score,
    'attempt_count',attempt_count,'latest_score',latest_score,
    'last_activity_at',last_activity_at
  ) order by starts_at desc),'[]'::jsonb)
  into v_rows from history;

  if jsonb_array_length(v_rows)=0 then
    raise exception using errcode='42501', message='Bu o‘quvchi bilan sizda dars tarixi topilmadi';
  end if;
  return v_rows;
end;
$function$;

revoke all on function public.idea_lab_get_teacher_education_learner_history(uuid) from public, anon;
grant execute on function public.idea_lab_get_teacher_education_learner_history(uuid) to authenticated;
