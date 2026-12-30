-- Teacher-approved individual reinforcement plans for a specific learner.
create table if not exists idea_app.education_individual_learning_plans (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null references auth.users(id) on delete cascade,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  source_session_id uuid not null,
  source_session_kind text not null check (source_session_kind in ('group','individual')),
  title text not null check (char_length(btrim(title)) between 3 and 160),
  topic text not null check (char_length(btrim(topic)) between 2 and 180),
  instructions text not null check (char_length(btrim(instructions)) between 10 and 3000),
  status text not null default 'assigned' check (status in ('assigned','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists education_individual_learning_plans_learner_idx
  on idea_app.education_individual_learning_plans(learner_user_id,status,created_at desc);
create index if not exists education_individual_learning_plans_teacher_idx
  on idea_app.education_individual_learning_plans(teacher_user_id,learner_user_id,created_at desc);
alter table idea_app.education_individual_learning_plans enable row level security;
revoke all on table idea_app.education_individual_learning_plans from public,anon,authenticated;

create or replace function public.idea_lab_teacher_assign_individual_learning_plan(
  p_learner_user_id uuid,p_source_session_id uuid,p_source_session_kind text,
  p_title text,p_topic text,p_instructions text
) returns jsonb language plpgsql security definer set search_path=''
as $function$
declare v_teacher uuid:=auth.uid(); v_id uuid;
begin
 if v_teacher is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_teacher and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 if p_learner_user_id is null or p_source_session_id is null or p_source_session_kind not in ('group','individual') then
  raise exception using errcode='22023',message='Learner and source lesson are required';
 end if;
 if char_length(btrim(coalesce(p_title,''))) not between 3 and 160
  or char_length(btrim(coalesce(p_topic,''))) not between 2 and 180
  or char_length(btrim(coalesce(p_instructions,''))) not between 10 and 3000 then
  raise exception using errcode='22023',message='Reja maydonlarini to‘g‘ri to‘ldiring';
 end if;
 if p_source_session_kind='group' then
  if not exists(select 1 from idea_app.education_scheduled_lessons s
   join idea_app.education_scheduled_lesson_participants p on p.session_id=s.id and p.teacher_user_id=s.teacher_user_id
   where s.id=p_source_session_id and s.teacher_user_id=v_teacher
   and p.learner_user_id=p_learner_user_id and p.status='scheduled') then
   raise exception using errcode='42501',message='Bu guruh darsi va o‘quvchi sizga tegishli emas';
  end if;
 else
  if not exists(select 1 from idea_app.education_lesson_sessions s
   where s.id=p_source_session_id and s.teacher_user_id=v_teacher and s.learner_user_id=p_learner_user_id) then
   raise exception using errcode='42501',message='Bu individual dars sizga tegishli emas';
  end if;
 end if;
 insert into idea_app.education_individual_learning_plans(
  teacher_user_id,learner_user_id,source_session_id,source_session_kind,title,topic,instructions,status
 ) values(v_teacher,p_learner_user_id,p_source_session_id,p_source_session_kind,btrim(p_title),btrim(p_topic),btrim(p_instructions),'assigned')
 returning id into v_id;
 return jsonb_build_object('id',v_id,'status','assigned');
end;
$function$;

create or replace function public.idea_lab_list_my_education_individual_learning_plans()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'title',p.title,'topic',p.topic,'instructions',p.instructions,
  'status',p.status,'created_at',p.created_at,'completed_at',p.completed_at,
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
declare v_user uuid:=auth.uid(); v_updated uuid;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 update idea_app.education_individual_learning_plans set status='completed',completed_at=now(),updated_at=now()
 where id=p_plan_id and learner_user_id=v_user and status='assigned' returning id into v_updated;
 if v_updated is null then raise exception using errcode='42501',message='Reja topilmadi yoki allaqachon yakunlangan'; end if;
 return jsonb_build_object('id',v_updated,'status','completed');
end;
$function$;
revoke all on function public.idea_lab_teacher_assign_individual_learning_plan(uuid,uuid,text,text,text,text) from public,anon;
revoke all on function public.idea_lab_list_my_education_individual_learning_plans() from public,anon;
revoke all on function public.idea_lab_complete_my_education_individual_learning_plan(uuid) from public,anon;
grant execute on function public.idea_lab_teacher_assign_individual_learning_plan(uuid,uuid,text,text,text,text) to authenticated;
grant execute on function public.idea_lab_list_my_education_individual_learning_plans() to authenticated;
grant execute on function public.idea_lab_complete_my_education_individual_learning_plan(uuid) to authenticated;
