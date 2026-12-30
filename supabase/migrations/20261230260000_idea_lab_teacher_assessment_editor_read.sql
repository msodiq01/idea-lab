begin;
create or replace function public.idea_lab_get_teacher_education_session_plan(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_plan idea_app.education_session_plans%rowtype;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select * into v_plan from idea_app.education_session_plans p
 where p.session_id=p_session_id and p.teacher_user_id=v_user;
 if not found then return null; end if;
 return jsonb_build_object(
  'session_id',v_plan.session_id,'session_kind',v_plan.session_kind,'topic',v_plan.topic,
  'lecture_material',v_plan.lecture_material,'practical_tasks',v_plan.practical_tasks,
  'assessment_type',v_plan.assessment_type,'assessment_instructions',v_plan.assessment_instructions,
  'pass_score',v_plan.pass_score,'assessment_questions',v_plan.assessment_questions
 );
end;
$function$;
revoke all on function public.idea_lab_get_teacher_education_session_plan(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_get_teacher_education_session_plan(uuid) to authenticated;
commit;