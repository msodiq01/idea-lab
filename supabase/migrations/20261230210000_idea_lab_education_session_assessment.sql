-- IDEA LAB Education: session-specific lesson plans, AI assessments and learner progress.
begin;

create table if not exists idea_app.education_session_plans (
  session_id uuid not null,
  session_kind text not null check (session_kind in ('individual','group')),
  lesson_id uuid not null,
  teacher_user_id uuid not null references auth.users(id) on delete restrict,
  topic text not null check (char_length(btrim(topic)) between 3 and 200),
  lecture_material text not null default '' check (char_length(lecture_material) <= 12000),
  practical_tasks text not null default '' check (char_length(practical_tasks) <= 8000),
  assessment_type text not null check (assessment_type in ('test','written','oral')),
  assessment_instructions text not null default '' check (char_length(assessment_instructions) <= 4000),
  pass_score smallint not null default 60 check (pass_score between 40 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(session_kind,session_id)
);

create table if not exists idea_app.education_assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  session_kind text not null check (session_kind in ('individual','group')),
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  teacher_user_id uuid not null references auth.users(id) on delete restrict,
  assessment_type text not null check (assessment_type in ('test','written','oral')),
  attempt_no integer not null check (attempt_no between 1 and 20),
  status text not null default 'in_progress' check (status in ('in_progress','completed','needs_revision','needs_review')),
  question_set jsonb not null check (jsonb_typeof(question_set)='array' and jsonb_array_length(question_set) between 1 and 15),
  answers jsonb not null default '[]'::jsonb check (jsonb_typeof(answers)='array'),
  score numeric(5,2),
  max_score numeric(5,2) not null default 100 check (max_score=100),
  feedback text not null default '',
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique(session_kind,session_id,learner_user_id,attempt_no)
);

create index if not exists education_assessment_attempts_learner_idx
  on idea_app.education_assessment_attempts(learner_user_id,created_at desc);
create index if not exists education_assessment_attempts_session_idx
  on idea_app.education_assessment_attempts(session_kind,session_id,learner_user_id,attempt_no desc);

create table if not exists idea_app.education_session_learning_progress (
  session_id uuid not null,
  session_kind text not null check (session_kind in ('individual','group')),
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  teacher_user_id uuid not null references auth.users(id) on delete restrict,
  attendance_status text not null default 'pending' check (attendance_status in ('pending','present','absent','excused')),
  reinforcement_status text not null default 'pending' check (reinforcement_status in ('pending','completed')),
  exam_status text not null default 'pending' check (exam_status in ('pending','in_progress','completed','needs_revision','needs_review')),
  best_score numeric(5,2),
  last_attempt_id uuid references idea_app.education_assessment_attempts(id) on delete set null,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(session_kind,session_id,learner_user_id)
);

alter table idea_app.education_session_plans enable row level security;
alter table idea_app.education_session_plans force row level security;
alter table idea_app.education_assessment_attempts enable row level security;
alter table idea_app.education_assessment_attempts force row level security;
alter table idea_app.education_session_learning_progress enable row level security;
alter table idea_app.education_session_learning_progress force row level security;

revoke all on table idea_app.education_session_plans from public,anon,authenticated;
revoke all on table idea_app.education_assessment_attempts from public,anon,authenticated;
revoke all on table idea_app.education_session_learning_progress from public,anon,authenticated;
grant usage on schema idea_app to authenticated,service_role;

create or replace function public.idea_lab_save_education_session_plan(
  p_session_id uuid,
  p_session_kind text,
  p_topic text,
  p_lecture_material text default '',
  p_practical_tasks text default '',
  p_assessment_type text default 'test',
  p_assessment_instructions text default '',
  p_pass_score integer default 60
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
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if p_session_id is null or p_session_kind not in ('individual','group')
     or char_length(btrim(coalesce(p_topic,''))) not between 3 and 200
     or char_length(coalesce(p_lecture_material,''))>12000
     or char_length(coalesce(p_practical_tasks,''))>8000
     or char_length(coalesce(p_assessment_instructions,''))>4000
     or p_assessment_type not in ('test','written','oral')
     or p_pass_score not between 40 and 100 then
    raise exception using errcode='22023',message='Dars rejasi yoki imtihon sozlamalari noto‘g‘ri';
  end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
    raise exception using errcode='42501',message='Teacher profile required';
  end if;

  if p_session_kind='group' then
    select s.lesson_id into v_lesson_id
    from idea_app.education_scheduled_lessons s
    where s.id=p_session_id and s.teacher_user_id=v_user and s.status='scheduled';
  else
    select s.lesson_id into v_lesson_id
    from idea_app.education_lesson_sessions s
    where s.id=p_session_id and s.teacher_user_id=v_user and s.status='scheduled';
  end if;
  if v_lesson_id is null then
    raise exception using errcode='42501',message='Bu jadvaldagi dars sizga tegishli emas yoki bekor qilingan';
  end if;

  insert into idea_app.education_session_plans(
    session_id,session_kind,lesson_id,teacher_user_id,topic,lecture_material,
    practical_tasks,assessment_type,assessment_instructions,pass_score
  ) values (
    p_session_id,p_session_kind,v_lesson_id,v_user,btrim(p_topic),
    coalesce(p_lecture_material,''),coalesce(p_practical_tasks,''),
    p_assessment_type,coalesce(p_assessment_instructions,''),p_pass_score
  )
  on conflict(session_kind,session_id) do update set
    topic=excluded.topic,lecture_material=excluded.lecture_material,
    practical_tasks=excluded.practical_tasks,assessment_type=excluded.assessment_type,
    assessment_instructions=excluded.assessment_instructions,pass_score=excluded.pass_score,
    updated_at=now()
  returning * into v_plan;

  return jsonb_build_object(
    'session_id',v_plan.session_id,'session_kind',v_plan.session_kind,
    'topic',v_plan.topic,'lecture_material',v_plan.lecture_material,
    'practical_tasks',v_plan.practical_tasks,'assessment_type',v_plan.assessment_type,
    'assessment_instructions',v_plan.assessment_instructions,'pass_score',v_plan.pass_score,
    'updated_at',v_plan.updated_at
  );
end;
$function$;

create or replace function public.idea_lab_get_my_education_session_plan(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_plan idea_app.education_session_plans%rowtype;
  v_allowed boolean:=false;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if p_session_id is null then raise exception using errcode='22023',message='Session identifier required'; end if;

  select * into v_plan from idea_app.education_session_plans p where p.session_id=p_session_id
  order by p.updated_at desc limit 1;
  if not found then return null; end if;

  if v_plan.session_kind='group' then
    select exists(
      select 1 from idea_app.education_scheduled_lessons s
      where s.id=p_session_id and s.teacher_user_id=v_user and s.status='scheduled'
      union all
      select 1 from idea_app.education_scheduled_lesson_participants p
      where p.session_id=p_session_id and p.learner_user_id=v_user and p.status='scheduled'
    ) into v_allowed;
  else
    select exists(
      select 1 from idea_app.education_lesson_sessions s
      where s.id=p_session_id and s.status='scheduled'
        and (s.teacher_user_id=v_user or s.learner_user_id=v_user)
    ) into v_allowed;
  end if;
  if not v_allowed then raise exception using errcode='42501',message='Bu dars rejasini ko‘rish huquqi yo‘q'; end if;

  return jsonb_build_object(
    'session_id',v_plan.session_id,'session_kind',v_plan.session_kind,
    'lesson_id',v_plan.lesson_id,'teacher_user_id',v_plan.teacher_user_id,
    'topic',v_plan.topic,'lecture_material',v_plan.lecture_material,
    'practical_tasks',v_plan.practical_tasks,'assessment_type',v_plan.assessment_type,
    'assessment_instructions',v_plan.assessment_instructions,'pass_score',v_plan.pass_score,
    'updated_at',v_plan.updated_at
  );
end;
$function$;

create or replace function public.idea_lab_mark_education_reinforcement_completed(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_plan idea_app.education_session_plans%rowtype;
  v_allowed boolean:=false;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  select * into v_plan from idea_app.education_session_plans p where p.session_id=p_session_id;
  if not found then raise exception using errcode='P0002',message='Dars rejasi topilmadi'; end if;
  if v_plan.session_kind='group' then
    select exists(select 1 from idea_app.education_scheduled_lesson_participants p
      where p.session_id=p_session_id and p.learner_user_id=v_user and p.status='scheduled') into v_allowed;
  else
    select exists(select 1 from idea_app.education_lesson_sessions s
      where s.id=p_session_id and s.learner_user_id=v_user and s.status='scheduled') into v_allowed;
  end if;
  if not v_allowed then raise exception using errcode='42501',message='Faqat shu dars o‘quvchisi mustahkamlashni yakunlay oladi'; end if;

  insert into idea_app.education_session_learning_progress(
    session_id,session_kind,learner_user_id,teacher_user_id,attendance_status,reinforcement_status,exam_status
  ) values (
    p_session_id,v_plan.session_kind,v_user,v_plan.teacher_user_id,'present','completed','pending'
  )
  on conflict(session_kind,session_id,learner_user_id) do update set
    attendance_status='present',reinforcement_status='completed',
    updated_at=now();
  return jsonb_build_object('reinforcement_status','completed','exam_status','pending');
end;
$function$;

create or replace function public.idea_lab_create_education_assessment_attempt(
  p_session_id uuid,
  p_learner_user_id uuid,
  p_questions jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_plan idea_app.education_session_plans%rowtype;
  v_allowed boolean:=false;
  v_attempt_no integer;
  v_attempt_id uuid;
begin
  if p_session_id is null or p_learner_user_id is null or jsonb_typeof(p_questions)<>'array'
     or jsonb_array_length(p_questions) not between 1 and 15 then
    raise exception using errcode='22023',message='Invalid assessment attempt';
  end if;
  select * into v_plan from idea_app.education_session_plans p where p.session_id=p_session_id;
  if not found then raise exception using errcode='P0002',message='Assessment plan not found'; end if;

  if v_plan.session_kind='group' then
    select exists(select 1 from idea_app.education_scheduled_lesson_participants p
      where p.session_id=p_session_id and p.learner_user_id=p_learner_user_id and p.status='scheduled') into v_allowed;
  else
    select exists(select 1 from idea_app.education_lesson_sessions s
      where s.id=p_session_id and s.learner_user_id=p_learner_user_id and s.status='scheduled') into v_allowed;
  end if;
  if not v_allowed then raise exception using errcode='42501',message='Learner is not enrolled in this session'; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_session_id::text||p_learner_user_id::text,0));
  select coalesce(max(a.attempt_no),0)+1 into v_attempt_no
  from idea_app.education_assessment_attempts a
  where a.session_id=p_session_id and a.session_kind=v_plan.session_kind
    and a.learner_user_id=p_learner_user_id;
  if v_attempt_no>20 then raise exception using errcode='54000',message='Retry limit reached'; end if;

  insert into idea_app.education_assessment_attempts(
    session_id,session_kind,learner_user_id,teacher_user_id,assessment_type,attempt_no,question_set
  ) values (
    p_session_id,v_plan.session_kind,p_learner_user_id,v_plan.teacher_user_id,
    v_plan.assessment_type,v_attempt_no,p_questions
  ) returning id into v_attempt_id;

  insert into idea_app.education_session_learning_progress(
    session_id,session_kind,learner_user_id,teacher_user_id,attendance_status,reinforcement_status,exam_status,last_attempt_id
  ) values (
    p_session_id,v_plan.session_kind,p_learner_user_id,v_plan.teacher_user_id,'present','pending','in_progress',v_attempt_id
  )
  on conflict(session_kind,session_id,learner_user_id) do update set
    attendance_status='present',exam_status='in_progress',last_attempt_id=v_attempt_id,updated_at=now();

  return jsonb_build_object('attempt_id',v_attempt_id,'attempt_no',v_attempt_no,'assessment_type',v_plan.assessment_type);
end;
$function$;

create or replace function public.idea_lab_get_education_assessment_attempt_for_service(
  p_attempt_id uuid,
  p_learner_user_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path=''
as $function$
  select jsonb_build_object(
    'id',a.id,'session_id',a.session_id,'session_kind',a.session_kind,
    'learner_user_id',a.learner_user_id,'teacher_user_id',a.teacher_user_id,
    'assessment_type',a.assessment_type,'attempt_no',a.attempt_no,
    'status',a.status,'question_set',a.question_set,
    'pass_score',p.pass_score,'assessment_instructions',p.assessment_instructions,
    'topic',p.topic,'lecture_material',p.lecture_material,'practical_tasks',p.practical_tasks
  )
  from idea_app.education_assessment_attempts a
  join idea_app.education_session_plans p
    on p.session_id=a.session_id and p.session_kind=a.session_kind
  where a.id=p_attempt_id and a.learner_user_id=p_learner_user_id and a.status='in_progress';
$function$;

create or replace function public.idea_lab_finalize_education_assessment_attempt(
  p_attempt_id uuid,
  p_learner_user_id uuid,
  p_answers jsonb,
  p_score numeric,
  p_feedback text,
  p_needs_review boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_attempt idea_app.education_assessment_attempts%rowtype;
  v_plan idea_app.education_session_plans%rowtype;
  v_status text;
begin
  if p_attempt_id is null or p_learner_user_id is null
     or jsonb_typeof(p_answers)<>'array' or jsonb_array_length(p_answers)>15
     or p_score is null or p_score<0 or p_score>100
     or char_length(coalesce(p_feedback,''))>4000 then
    raise exception using errcode='22023',message='Invalid assessment result';
  end if;
  select * into v_attempt from idea_app.education_assessment_attempts a
  where a.id=p_attempt_id and a.learner_user_id=p_learner_user_id
  for update;
  if not found or v_attempt.status<>'in_progress' then
    raise exception using errcode='P0002',message='Assessment attempt is not active';
  end if;
  select * into v_plan from idea_app.education_session_plans p
  where p.session_id=v_attempt.session_id and p.session_kind=v_attempt.session_kind;
  v_status:=case when p_needs_review then 'needs_review'
                 when p_score>=v_plan.pass_score then 'completed'
                 else 'needs_revision' end;

  update idea_app.education_assessment_attempts
  set answers=p_answers,score=round(p_score,2),feedback=coalesce(p_feedback,''),
      status=v_status,submitted_at=now()
  where id=p_attempt_id returning * into v_attempt;

  insert into idea_app.education_session_learning_progress(
    session_id,session_kind,learner_user_id,teacher_user_id,attendance_status,
    reinforcement_status,exam_status,best_score,last_attempt_id,completed_at
  ) values (
    v_attempt.session_id,v_attempt.session_kind,p_learner_user_id,v_attempt.teacher_user_id,
    'present','completed',v_status,v_attempt.score,v_attempt.id,
    case when v_status='completed' then now() else null end
  )
  on conflict(session_kind,session_id,learner_user_id) do update set
    attendance_status='present',
    reinforcement_status='completed',
    exam_status=excluded.exam_status,
    best_score=greatest(coalesce(idea_app.education_session_learning_progress.best_score,0),excluded.best_score),
    last_attempt_id=excluded.last_attempt_id,
    completed_at=case when excluded.exam_status='completed' then now() else null end,
    updated_at=now();

  return jsonb_build_object('attempt_id',v_attempt.id,'status',v_status,'score',v_attempt.score,
    'pass_score',v_plan.pass_score,'feedback',v_attempt.feedback,'attempt_no',v_attempt.attempt_no);
end;
$function$;

create or replace function public.idea_lab_get_my_education_assessment_history(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_plan idea_app.education_session_plans%rowtype;
  v_result jsonb;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  select * into v_plan from idea_app.education_session_plans p where p.session_id=p_session_id;
  if not found then return '[]'::jsonb; end if;
  if v_plan.session_kind='group' then
    if not exists(select 1 from idea_app.education_scheduled_lesson_participants p
      where p.session_id=p_session_id and p.learner_user_id=v_user and p.status='scheduled') then
      raise exception using errcode='42501',message='Learner is not enrolled in this session';
    end if;
  else
    if not exists(select 1 from idea_app.education_lesson_sessions s
      where s.id=p_session_id and s.learner_user_id=v_user and s.status='scheduled') then
      raise exception using errcode='42501',message='Learner is not enrolled in this session';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'attempt_id',a.id,'attempt_no',a.attempt_no,'assessment_type',a.assessment_type,
    'status',a.status,'score',a.score,'feedback',a.feedback,'created_at',a.created_at,
    'submitted_at',a.submitted_at
  ) order by a.attempt_no desc),'[]'::jsonb)
  into v_result
  from idea_app.education_assessment_attempts a
  where a.session_id=p_session_id and a.session_kind=v_plan.session_kind and a.learner_user_id=v_user;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_save_education_session_plan(uuid,text,text,text,text,text,text,integer) from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_session_plan(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_mark_education_reinforcement_completed(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_create_education_assessment_attempt(uuid,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_get_education_assessment_attempt_for_service(uuid,uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_finalize_education_assessment_attempt(uuid,uuid,jsonb,numeric,text,boolean) from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_assessment_history(uuid) from public,anon,authenticated;

grant execute on function public.idea_lab_save_education_session_plan(uuid,text,text,text,text,text,text,integer) to authenticated;
grant execute on function public.idea_lab_get_my_education_session_plan(uuid) to authenticated;
grant execute on function public.idea_lab_mark_education_reinforcement_completed(uuid) to authenticated;
grant execute on function public.idea_lab_get_my_education_assessment_history(uuid) to authenticated;
grant execute on function public.idea_lab_create_education_assessment_attempt(uuid,uuid,jsonb) to service_role;
grant execute on function public.idea_lab_get_education_assessment_attempt_for_service(uuid,uuid) to service_role;
grant execute on function public.idea_lab_finalize_education_assessment_attempt(uuid,uuid,jsonb,numeric,text,boolean) to service_role;

comment on table idea_app.education_session_plans is
  'Teacher-authored content and required assessment settings for one scheduled education session.';
comment on table idea_app.education_assessment_attempts is
  'Private per-learner assessment attempts; correct answers and scores are never exposed by learner history RPC.';
comment on table idea_app.education_session_learning_progress is
  'Per-learner attendance, AI reinforcement, assessment and completion state for each scheduled session.';

commit;