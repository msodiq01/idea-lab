-- Learner submits evidence of work; teacher reviews and either requests revision or approves completion.
alter table idea_app.education_individual_learning_plans
 drop constraint if exists education_individual_learning_plans_status_check;
alter table idea_app.education_individual_learning_plans
 add constraint education_individual_learning_plans_status_check
 check(status in ('assigned','submitted','revision_requested','completed','archived'));
alter table idea_app.education_individual_learning_plans
 add column if not exists learner_report text,
 add column if not exists learner_submitted_at timestamptz,
 add column if not exists teacher_feedback text,
 add column if not exists reviewed_at timestamptz;
alter table idea_app.education_individual_learning_plans
 add constraint education_individual_learning_plans_learner_report_check
 check(learner_report is null or char_length(btrim(learner_report)) between 10 and 3000);
alter table idea_app.education_individual_learning_plans
 add constraint education_individual_learning_plans_teacher_feedback_check
 check(teacher_feedback is null or char_length(btrim(teacher_feedback)) between 3 and 1500);

create or replace function public.idea_lab_submit_my_education_individual_learning_plan(p_plan_id uuid,p_learner_report text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_id uuid;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if char_length(btrim(coalesce(p_learner_report,''))) not between 10 and 3000 then
  raise exception using errcode='22023',message='Hisobot kamida 10 ta belgidan iborat bo‘lsin';
 end if;
 update idea_app.education_individual_learning_plans set learner_report=btrim(p_learner_report),
  learner_submitted_at=now(),status='submitted',teacher_feedback=null,reviewed_at=null,updated_at=now()
 where id=p_plan_id and learner_user_id=v_user and status in ('assigned','revision_requested') returning id into v_id;
 if v_id is null then raise exception using errcode='42501',message='Reja topilmadi yoki hisobot yuborish holatida emas'; end if;
 return jsonb_build_object('id',v_id,'status','submitted');
end;
$function$;

create or replace function public.idea_lab_list_teacher_individual_learning_plan_reports(p_learner_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_teacher uuid:=auth.uid(); v_rows jsonb;
begin
 if v_teacher is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_teacher and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'topic',p.topic,'instructions',p.instructions,
  'status',p.status,'learner_report',p.learner_report,'learner_submitted_at',p.learner_submitted_at,
  'teacher_feedback',p.teacher_feedback,'reviewed_at',p.reviewed_at,'created_at',p.created_at)
  order by p.created_at desc),'[]'::jsonb)
 into v_rows from idea_app.education_individual_learning_plans p
 where p.teacher_user_id=v_teacher and p.learner_user_id=p_learner_user_id;
 return v_rows;
end;
$function$;

create or replace function public.idea_lab_teacher_review_individual_learning_plan(p_plan_id uuid,p_decision text,p_feedback text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_teacher uuid:=auth.uid(); v_id uuid;
begin
 if v_teacher is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_decision not in ('completed','revision_requested') then raise exception using errcode='22023',message='Review decision is invalid'; end if;
 if char_length(btrim(coalesce(p_feedback,''))) not between 3 and 1500 then
  raise exception using errcode='22023',message='Ustoz izohini kiriting';
 end if;
 update idea_app.education_individual_learning_plans set status=p_decision,teacher_feedback=btrim(p_feedback),
  reviewed_at=now(),updated_at=now(),completed_at=case when p_decision='completed' then now() else null end
 where id=p_plan_id and teacher_user_id=v_teacher and status='submitted' returning id into v_id;
 if v_id is null then raise exception using errcode='42501',message='Hisobot topilmadi yoki ko‘rib chiqish uchun yuborilmagan'; end if;
 return jsonb_build_object('id',v_id,'status',p_decision);
end;
$function$;

create or replace function public.idea_lab_list_my_education_individual_learning_plans()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'topic',p.topic,'instructions',p.instructions,
  'status',p.status,'created_at',p.created_at,'completed_at',p.completed_at,'learner_report',p.learner_report,
  'learner_submitted_at',p.learner_submitted_at,'teacher_feedback',p.teacher_feedback,
  'teacher_display_name',coalesce(t.display_name,'Ustoz')) order by p.created_at desc),'[]'::jsonb)
 into v_rows from idea_app.education_individual_learning_plans p
 left join idea_app.education_profiles t on t.user_id=p.teacher_user_id
 where p.learner_user_id=v_user and p.status <> 'archived';
 return v_rows;
end;
$function$;

create or replace function public.idea_lab_complete_my_education_individual_learning_plan(p_plan_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $function$
begin
 raise exception using errcode='0A000',message='Rejani yakunlash uchun ustozning hisobot ko‘rigi talab qilinadi';
end;
$function$;

revoke all on function public.idea_lab_submit_my_education_individual_learning_plan(uuid,text) from public,anon;
revoke all on function public.idea_lab_list_teacher_individual_learning_plan_reports(uuid) from public,anon;
revoke all on function public.idea_lab_teacher_review_individual_learning_plan(uuid,text,text) from public,anon;
grant execute on function public.idea_lab_submit_my_education_individual_learning_plan(uuid,text) to authenticated;
grant execute on function public.idea_lab_list_teacher_individual_learning_plan_reports(uuid) to authenticated;
grant execute on function public.idea_lab_teacher_review_individual_learning_plan(uuid,text,text) to authenticated;
