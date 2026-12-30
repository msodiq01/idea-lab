-- Extend the learner-owned progress feed with real assessment attempts and score history.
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
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;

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
      'completed_at',p.completed_at,
      'attempt_count',coalesce(a.attempt_count,0),
      'latest_score',a.latest_score,
      'score_history',coalesce(a.score_history,'[]'::jsonb)
    ) as row_data,s.starts_at
    from idea_app.education_session_learning_progress p
    join idea_app.education_scheduled_lessons s
      on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
    join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    left join idea_app.education_teacher_public_profiles tp on tp.user_id=p.teacher_user_id
    left join idea_app.education_session_plans plan
      on plan.session_id=p.session_id and plan.session_kind='group'
    left join lateral (
      select count(*)::integer as attempt_count,
        (array_agg(coalesce(x.teacher_score,x.score) order by x.created_at desc))[1] as latest_score,
        jsonb_agg(jsonb_build_object(
          'score',coalesce(x.teacher_score,x.score),
          'max_score',x.max_score,
          'created_at',coalesce(x.reviewed_at,x.submitted_at,x.created_at),
          'reviewed',x.teacher_score is not null,
          'teacher_feedback',x.teacher_feedback
        ) order by x.created_at asc) filter (where coalesce(x.teacher_score,x.score) is not null) as score_history
      from idea_app.education_assessment_attempts x
      where x.session_id=p.session_id and x.session_kind='group'
        and x.learner_user_id=v_user and x.teacher_user_id=p.teacher_user_id
        and x.status <> 'in_progress'
    ) a on true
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
      'completed_at',p.completed_at,
      'attempt_count',coalesce(a.attempt_count,0),
      'latest_score',a.latest_score,
      'score_history',coalesce(a.score_history,'[]'::jsonb)
    ) as row_data,s.starts_at
    from idea_app.education_session_learning_progress p
    join idea_app.education_lesson_sessions s
      on s.id=p.session_id and s.teacher_user_id=p.teacher_user_id
    join idea_app.education_teacher_lessons l on l.id=s.lesson_id
    left join idea_app.education_teacher_public_profiles tp on tp.user_id=p.teacher_user_id
    left join idea_app.education_session_plans plan
      on plan.session_id=p.session_id and plan.session_kind='individual'
    left join lateral (
      select count(*)::integer as attempt_count,
        (array_agg(coalesce(x.teacher_score,x.score) order by x.created_at desc))[1] as latest_score,
        jsonb_agg(jsonb_build_object(
          'score',coalesce(x.teacher_score,x.score),
          'max_score',x.max_score,
          'created_at',coalesce(x.reviewed_at,x.submitted_at,x.created_at),
          'reviewed',x.teacher_score is not null,
          'teacher_feedback',x.teacher_feedback
        ) order by x.created_at asc) filter (where coalesce(x.teacher_score,x.score) is not null) as score_history
      from idea_app.education_assessment_attempts x
      where x.session_id=p.session_id and x.session_kind='individual'
        and x.learner_user_id=v_user and x.teacher_user_id=p.teacher_user_id
        and x.status <> 'in_progress'
    ) a on true
    where p.learner_user_id=v_user and p.session_kind='individual'
  ) items;

  return v_result;
end;
$function$;

revoke all on function public.idea_lab_list_my_education_learning_progress() from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_learning_progress() to authenticated;
