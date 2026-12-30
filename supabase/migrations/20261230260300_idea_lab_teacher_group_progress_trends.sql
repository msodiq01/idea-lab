-- Add score trend and attempt history summary to teacher group ranking.
begin;
create or replace function public.idea_lab_list_teacher_education_group_ranking(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then raise exception using errcode='42501',message='Teacher profile required'; end if;
 if not exists(select 1 from idea_app.education_scheduled_lessons s where s.id=p_session_id and s.teacher_user_id=v_user and s.lesson_format in ('group','open')) then raise exception using errcode='42501',message='Bu guruh darsi sizga tegishli emas'; end if;
 with attempt_stats as (
  select a.learner_user_id,count(*)::integer as attempt_count,
   (array_agg(coalesce(a.teacher_score,a.score) order by a.created_at asc))[1] as first_score,
   (array_agg(coalesce(a.teacher_score,a.score) order by a.created_at desc))[1] as latest_score,
   max(coalesce(a.reviewed_at,a.submitted_at,a.created_at)) as last_activity_at
  from idea_app.education_assessment_attempts a
  where a.session_id=p_session_id and a.session_kind='group' and a.teacher_user_id=v_user and a.status<>'in_progress'
  group by a.learner_user_id
 ), roster as (
  select p.learner_user_id,coalesce(ep.display_name,pr.display_name,'O‘quvchi') as learner_name,
   coalesce(lp.attendance_status,'pending') as attendance_status,
   coalesce(lp.reinforcement_status,'pending') as reinforcement_status,
   coalesce(lp.exam_status,'pending') as exam_status,lp.best_score,
   coalesce(st.attempt_count,0) as attempt_count,st.first_score,st.latest_score,st.last_activity_at,
   case when st.first_score is not null and st.latest_score is not null then round(st.latest_score-st.first_score,1) else null end as score_change,
   row_number() over(order by case when lp.exam_status='completed' then 0 when lp.exam_status='needs_review' then 1 when lp.exam_status='needs_revision' then 2 else 3 end,
    lp.best_score desc nulls last,coalesce(ep.display_name,pr.display_name,'') asc) as rank
  from idea_app.education_scheduled_lesson_participants p
  left join idea_app.education_session_learning_progress lp on lp.session_id=p.session_id and lp.session_kind='group' and lp.learner_user_id=p.learner_user_id
  left join idea_app.education_profiles ep on ep.user_id=p.learner_user_id
  left join idea_app.profiles pr on pr.user_id=p.learner_user_id
  left join attempt_stats st on st.learner_user_id=p.learner_user_id
  where p.session_id=p_session_id and p.teacher_user_id=v_user and p.status='scheduled'
 )
 select coalesce(jsonb_agg(jsonb_build_object('rank',rank,'learner_user_id',learner_user_id,'learner_name',learner_name,
  'attendance_status',attendance_status,'reinforcement_status',reinforcement_status,'exam_status',exam_status,'best_score',best_score,
  'attempt_count',attempt_count,'first_score',first_score,'latest_score',latest_score,'score_change',score_change,'last_activity_at',last_activity_at)
  order by rank),'[]'::jsonb) into v_rows from roster;
 return v_rows;
end;$function$;
revoke all on function public.idea_lab_list_teacher_education_group_ranking(uuid) from public,anon;
grant execute on function public.idea_lab_list_teacher_education_group_ranking(uuid) to authenticated;
commit;
