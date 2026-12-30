-- Teacher review and manual grading for submitted IDEA LAB assessments.
begin;
alter table idea_app.education_assessment_attempts
  add column if not exists teacher_score numeric(5,2) check (teacher_score between 0 and 100),
  add column if not exists teacher_feedback text not null default '',
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete restrict;
create or replace function public.idea_lab_list_teacher_education_assessment_results(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_kind text; v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then raise exception using errcode='42501',message='Teacher profile required'; end if;
 select 'group' into v_kind from idea_app.education_scheduled_lessons s where s.id=p_session_id and s.teacher_user_id=v_user
 union all select 'individual' from idea_app.education_lesson_sessions s where s.id=p_session_id and s.teacher_user_id=v_user limit 1;
 if v_kind is null then raise exception using errcode='42501',message='Bu dars sizga tegishli emas'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('attempt_id',a.id,'learner_user_id',a.learner_user_id,
 'learner_name',coalesce(ep.display_name,pr.display_name,'O‘quvchi'),'attempt_no',a.attempt_no,
 'assessment_type',a.assessment_type,'status',a.status,'question_set',a.question_set,'answers',a.answers,
 'score',a.score,'teacher_score',a.teacher_score,'feedback',a.feedback,'teacher_feedback',a.teacher_feedback,
 'reviewed_at',a.reviewed_at,'submitted_at',a.submitted_at,'created_at',a.created_at,'pass_score',pl.pass_score)
 order by a.created_at desc),'[]'::jsonb) into v_rows
 from idea_app.education_assessment_attempts a
 left join idea_app.education_profiles ep on ep.user_id=a.learner_user_id
 left join idea_app.profiles pr on pr.user_id=a.learner_user_id
 left join idea_app.education_session_plans pl on pl.session_id=a.session_id and pl.session_kind=a.session_kind
 where a.session_id=p_session_id and a.session_kind=v_kind and a.teacher_user_id=v_user and a.status<>'in_progress';
 return v_rows;
end;$function$;
create or replace function public.idea_lab_teacher_review_education_assessment(p_attempt_id uuid,p_teacher_score numeric,p_teacher_feedback text default '')
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_attempt idea_app.education_assessment_attempts%rowtype; v_pass integer; v_status text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_teacher_score is null or p_teacher_score<0 or p_teacher_score>100 or char_length(coalesce(p_teacher_feedback,''))>3000 then raise exception using errcode='22023',message='Baho yoki izoh noto‘g‘ri'; end if;
 select * into v_attempt from idea_app.education_assessment_attempts a where a.id=p_attempt_id and a.teacher_user_id=v_user and a.status<>'in_progress' for update;
 if not found then raise exception using errcode='42501',message='Natija topilmadi yoki sizga tegishli emas'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then raise exception using errcode='42501',message='Teacher profile required'; end if;
 select pass_score into v_pass from idea_app.education_session_plans p where p.session_id=v_attempt.session_id and p.session_kind=v_attempt.session_kind and p.teacher_user_id=v_user;
 if v_pass is null then raise exception using errcode='P0002',message='Dars imtihon rejasi topilmadi'; end if;
 v_status:=case when p_teacher_score>=v_pass then 'completed' else 'needs_revision' end;
 update idea_app.education_assessment_attempts set teacher_score=p_teacher_score,teacher_feedback=coalesce(p_teacher_feedback,''),reviewed_at=now(),reviewed_by=v_user,status=v_status where id=p_attempt_id;
 insert into idea_app.education_session_learning_progress(session_id,session_kind,learner_user_id,teacher_user_id,exam_status,best_score,last_attempt_id,completed_at)
 values(v_attempt.session_id,v_attempt.session_kind,v_attempt.learner_user_id,v_user,v_status,p_teacher_score,p_attempt_id,case when v_status='completed' then now() else null end)
 on conflict(session_kind,session_id,learner_user_id) do update set exam_status=excluded.exam_status,
 best_score=greatest(coalesce(idea_app.education_session_learning_progress.best_score,0),p_teacher_score),
 last_attempt_id=p_attempt_id,completed_at=case when v_status='completed' then now() else null end,updated_at=now();
 return jsonb_build_object('attempt_id',p_attempt_id,'teacher_score',p_teacher_score,'status',v_status,'reviewed_at',now());
end;$function$;
revoke all on function public.idea_lab_list_teacher_education_assessment_results(uuid) from public,anon;
grant execute on function public.idea_lab_list_teacher_education_assessment_results(uuid) to authenticated;
revoke all on function public.idea_lab_teacher_review_education_assessment(uuid,numeric,text) from public,anon;
grant execute on function public.idea_lab_teacher_review_education_assessment(uuid,numeric,text) to authenticated;
commit;