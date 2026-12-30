-- Teacher-authored assessment bank. AI tutoring remains separate from assessment authorship.
begin;

alter table idea_app.education_session_plans
  add column if not exists assessment_questions jsonb not null default '[]'::jsonb
  check (jsonb_typeof(assessment_questions) = 'array' and jsonb_array_length(assessment_questions) <= 15);

drop function if exists public.idea_lab_save_education_session_plan(uuid,text,text,text,text,text,text,integer);

create function public.idea_lab_save_education_session_plan(
  p_session_id uuid,
  p_session_kind text,
  p_topic text,
  p_lecture_material text default '',
  p_practical_tasks text default '',
  p_assessment_type text default 'test',
  p_assessment_instructions text default '',
  p_pass_score integer default 60,
  p_assessment_questions jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_lesson_id uuid;
  v_plan idea_app.education_session_plans%rowtype;
  v_q jsonb;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if p_session_id is null or p_session_kind not in ('individual','group')
     or char_length(btrim(coalesce(p_topic,''))) not between 3 and 200
     or char_length(coalesce(p_lecture_material,''))>12000
     or char_length(coalesce(p_practical_tasks,''))>8000
     or char_length(coalesce(p_assessment_instructions,''))>4000
     or p_assessment_type not in ('test','written','oral')
     or p_pass_score not between 40 and 100
     or jsonb_typeof(p_assessment_questions)<>'array'
     or jsonb_array_length(p_assessment_questions) not between 1 and 15 then
    raise exception using errcode='22023',message='Mavzu, savollar yoki imtihon sozlamalari noto‘g‘ri';
  end if;
  for v_q in select value from jsonb_array_elements(p_assessment_questions) loop
    if jsonb_typeof(v_q)<>'object'
       or coalesce(v_q->>'question','')=''
       or char_length(v_q->>'question')>1000 then
      raise exception using errcode='22023',message='Har bir imtihon savoli matnini kiriting';
    end if;
    if p_assessment_type='test' and
      (jsonb_typeof(v_q->'options')<>'array' or jsonb_array_length(v_q->'options')<>4
       or coalesce((v_q->>'correct_index')::integer,-1) not between 0 and 3
       or exists(select 1 from jsonb_array_elements(v_q->'options') o where jsonb_typeof(o)<>'string' or char_length(o#>>'{}')>500 or char_length(btrim(o#>>'{}'))=0)) then
      raise exception using errcode='22023',message='Test savolida 4 ta variant va to‘g‘ri javobni belgilang';
    end if;
    if p_assessment_type<>'test' and char_length(coalesce(v_q->>'expected_answer','')) not between 2 and 2000 then
      raise exception using errcode='22023',message='Har bir yozma yoki og‘zaki savol uchun javob mezonini kiriting';
    end if;
  end loop;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
    raise exception using errcode='42501',message='Teacher profile required';
  end if;
  if p_session_kind='group' then
    select s.lesson_id into v_lesson_id from idea_app.education_scheduled_lessons s
    where s.id=p_session_id and s.teacher_user_id=v_user and s.status='scheduled';
  else
    select s.lesson_id into v_lesson_id from idea_app.education_lesson_sessions s
    where s.id=p_session_id and s.teacher_user_id=v_user and s.status='scheduled';
  end if;
  if v_lesson_id is null then raise exception using errcode='42501',message='Bu dars sizga tegishli emas yoki bekor qilingan'; end if;

  insert into idea_app.education_session_plans(
    session_id,session_kind,lesson_id,teacher_user_id,topic,lecture_material,
    practical_tasks,assessment_type,assessment_instructions,pass_score,assessment_questions
  ) values (
    p_session_id,p_session_kind,v_lesson_id,v_user,btrim(p_topic),
    coalesce(p_lecture_material,''),coalesce(p_practical_tasks,''),
    p_assessment_type,coalesce(p_assessment_instructions,''),p_pass_score,p_assessment_questions
  )
  on conflict(session_kind,session_id) do update set
    topic=excluded.topic,lecture_material=excluded.lecture_material,
    practical_tasks=excluded.practical_tasks,assessment_type=excluded.assessment_type,
    assessment_instructions=excluded.assessment_instructions,pass_score=excluded.pass_score,
    assessment_questions=excluded.assessment_questions,updated_at=now()
  returning * into v_plan;
  return jsonb_build_object('session_id',v_plan.session_id,'session_kind',v_plan.session_kind,
    'topic',v_plan.topic,'assessment_type',v_plan.assessment_type,
    'question_count',jsonb_array_length(v_plan.assessment_questions),'pass_score',v_plan.pass_score,
    'updated_at',v_plan.updated_at);
end;
$function$;

create or replace function public.idea_lab_get_education_assessment_questions_for_service(p_session_id uuid)
returns jsonb
language sql
stable
security definer
set search_path=''
as $function$
  select jsonb_build_object(
    'session_id',p.session_id,'session_kind',p.session_kind,'teacher_user_id',p.teacher_user_id,
    'topic',p.topic,'assessment_type',p.assessment_type,'pass_score',p.pass_score,
    'assessment_instructions',p.assessment_instructions,'assessment_questions',p.assessment_questions
  )
  from idea_app.education_session_plans p
  where p.session_id=p_session_id;
$function$;

revoke all on function public.idea_lab_save_education_session_plan(uuid,text,text,text,text,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.idea_lab_save_education_session_plan(uuid,text,text,text,text,text,text,integer,jsonb) to authenticated;
revoke all on function public.idea_lab_get_education_assessment_questions_for_service(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_get_education_assessment_questions_for_service(uuid) to service_role;

commit;
