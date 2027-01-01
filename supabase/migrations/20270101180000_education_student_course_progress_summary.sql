begin;

create or replace function public.idea_lab_list_my_education_course_progress()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_items jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_user and p.role='student'
  ) then
    raise exception using errcode='42501',message='Student profile required';
  end if;

  select coalesce(jsonb_agg(course_row order by course_title),'[]'::jsonb)
  into v_items
  from (
    select
      c.title as course_title,
      jsonb_build_object(
        'course_id',c.id,
        'title',c.title,
        'subject_label',c.subject_label,
        'grade_label',c.grade_label,
        'description',c.description,
        'levels',(
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'level_id',l.id,
              'level_number',l.level_number,
              'title',l.title,
              'description',l.description,
              'pass_score',l.pass_score,
              'status',coalesce(p.status,case when l.level_number=1 then 'available' else 'locked' end),
              'entry_method',p.entry_method,
              'best_score',p.best_score,
              'completed_at',p.completed_at,
              'assessment_ready',(jsonb_typeof(l.assessment_questions)='array'
                and jsonb_array_length(l.assessment_questions) between 3 and 10),
              'attempt_count',coalesce(exam.attempt_count,0),
              'last_score',exam.last_score,
              'last_attempt_status',exam.last_attempt_status,
              'last_attempt_purpose',exam.last_attempt_purpose,
              'last_attempt_at',exam.last_attempt_at,
              'group_id',cohort.group_id,
              'group_title',cohort.group_title,
              'group_status',cohort.group_status,
              'member_status',cohort.member_status
            ) order by l.level_number
          ),'[]'::jsonb)
          from idea_app.education_course_levels l
          left join idea_app.education_course_level_progress p
            on p.course_id=c.id and p.level_id=l.id and p.learner_user_id=v_user
          left join lateral (
            select
              count(*)::integer as attempt_count,
              (select a.score from idea_app.education_course_level_exam_attempts a
                where a.course_id=c.id and a.level_id=l.id and a.learner_user_id=v_user
                order by a.created_at desc limit 1) as last_score,
              (select a.status from idea_app.education_course_level_exam_attempts a
                where a.course_id=c.id and a.level_id=l.id and a.learner_user_id=v_user
                order by a.created_at desc limit 1) as last_attempt_status,
              (select a.attempt_purpose from idea_app.education_course_level_exam_attempts a
                where a.course_id=c.id and a.level_id=l.id and a.learner_user_id=v_user
                order by a.created_at desc limit 1) as last_attempt_purpose,
              max(a.created_at) as last_attempt_at
            from idea_app.education_course_level_exam_attempts a
            where a.course_id=c.id and a.level_id=l.id and a.learner_user_id=v_user
          ) exam on true
          left join lateral (
            select g.id as group_id,g.title as group_title,g.status as group_status,
              m.member_status
            from idea_app.education_course_groups g
            left join idea_app.education_course_group_members m
              on m.group_id=g.id and m.learner_user_id=v_user
            where g.course_id=c.id and g.level_id=l.id
              and (
                m.learner_user_id=v_user
                or exists (
                  select 1 from idea_app.education_course_group_applications a
                  where a.group_id=g.id and a.learner_user_id=v_user
                    and a.status in ('pending','accepted_trial')
                )
              )
            order by case m.member_status when 'active' then 0 when 'trial' then 1 else 2 end,
              g.created_at desc
            limit 1
          ) cohort on true
          where l.course_id=c.id
        )
      ) as course_row
    from idea_app.education_courses c
    where c.status='published'
      and c.teacher_user_id<>v_user
      and (
        exists (
          select 1 from idea_app.education_course_level_progress p
          where p.course_id=c.id and p.learner_user_id=v_user
        )
        or exists (
          select 1 from idea_app.education_course_level_exam_attempts a
          where a.course_id=c.id and a.learner_user_id=v_user
        )
        or exists (
          select 1
          from idea_app.education_course_groups g
          join idea_app.education_course_group_members m on m.group_id=g.id
          where g.course_id=c.id and m.learner_user_id=v_user
            and m.member_status in ('trial','active')
        )
        or exists (
          select 1
          from idea_app.education_course_groups g
          join idea_app.education_course_group_applications a on a.group_id=g.id
          where g.course_id=c.id and a.learner_user_id=v_user
            and a.status in ('pending','accepted_trial')
        )
      )
  ) courses;

  return jsonb_build_object('items',v_items);
end;
$function$;

revoke all on function public.idea_lab_list_my_education_course_progress() from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_course_progress() to authenticated;

commit;
