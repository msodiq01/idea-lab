-- Teacher-only group leaderboard for one scheduled lesson.
begin;
create or replace function public.idea_lab_list_teacher_education_group_ranking(p_session_id uuid)
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 if not exists(select 1 from idea_app.education_scheduled_lessons s where s.id=p_session_id and s.teacher_user_id=v_user and s.lesson_format in ('group','open')) then
  raise exception using errcode='42501',message='Bu guruh darsi sizga tegishli emas';
 end if;
 with roster as (
  select p.learner_user_id,
   coalesce(ep.display_name,pr.display_name,'O‘quvchi') as learner_name,
   coalesce(lp.attendance_status,'pending') as attendance_status,
   coalesce(lp.reinforcement_status,'pending') as reinforcement_status,
   coalesce(lp.exam_status,'pending') as exam_status,
   lp.best_score,
   row_number() over(order by
    case when lp.exam_status='completed' then 0 when lp.exam_status='needs_review' then 1 when lp.exam_status='needs_revision' then 2 else 3 end,
    lp.best_score desc nulls last,coalesce(ep.display_name,pr.display_name,'') asc
   ) as rank
  from idea_app.education_scheduled_lesson_participants p
  left join idea_app.education_session_learning_progress lp
   on lp.session_id=p.session_id and lp.session_kind='group' and lp.learner_user_id=p.learner_user_id
  left join idea_app.education_profiles ep on ep.user_id=p.learner_user_id
  left join idea_app.profiles pr on pr.user_id=p.learner_user_id
  where p.session_id=p_session_id and p.teacher_user_id=v_user and p.status='scheduled'
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'rank',rank,'learner_user_id',learner_user_id,'learner_name',learner_name,
  'attendance_status',attendance_status,'reinforcement_status',reinforcement_status,
  'exam_status',exam_status,'best_score',best_score
 ) order by rank),'[]'::jsonb) into v_rows from roster;
 return v_rows;
end;
$function$;
revoke all on function public.idea_lab_list_teacher_education_group_ranking(uuid) from public,anon;
grant execute on function public.idea_lab_list_teacher_education_group_ranking(uuid) to authenticated;
commit;