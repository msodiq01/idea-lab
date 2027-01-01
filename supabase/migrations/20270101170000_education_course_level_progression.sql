begin;

alter table idea_app.education_course_levels
  add column if not exists assessment_instructions text not null default '',
  add column if not exists assessment_questions jsonb not null default '[]'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid='idea_app.education_course_levels'::regclass
      and conname='education_course_levels_assessment_questions_check'
  ) then
    alter table idea_app.education_course_levels
      add constraint education_course_levels_assessment_questions_check
      check (
        jsonb_typeof(assessment_questions)='array'
        and jsonb_array_length(assessment_questions) between 0 and 10
      );
  end if;
end;
$$;

create table if not exists idea_app.education_course_level_exam_attempts (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null,
  level_id uuid not null,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  teacher_user_id uuid not null references auth.users(id) on delete restrict,
  attempt_purpose text not null check (attempt_purpose in ('placement','completion')),
  attempt_no smallint not null check (attempt_no between 1 and 20),
  status text not null default 'in_progress'
    check (status in ('in_progress','completed','needs_revision')),
  question_set jsonb not null
    check (jsonb_typeof(question_set)='array' and jsonb_array_length(question_set) between 3 and 10),
  answers jsonb not null default '[]'::jsonb
    check (jsonb_typeof(answers)='array'),
  score numeric(5,2) check (score between 0 and 100),
  pass_score smallint not null check (pass_score between 40 and 100),
  feedback text not null default '' check (char_length(feedback)<=2000),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique(level_id,learner_user_id,attempt_purpose,attempt_no),
  foreign key(level_id,course_id)
    references idea_app.education_course_levels(id,course_id) on delete cascade
);

create table if not exists idea_app.education_course_level_progress (
  course_id uuid not null,
  level_id uuid not null,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('unlocked','in_progress','completed')),
  entry_method text not null check (entry_method in ('initial','placement','progression')),
  source_attempt_id uuid references idea_app.education_course_level_exam_attempts(id) on delete set null,
  best_score numeric(5,2) check (best_score between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(course_id,level_id,learner_user_id),
  foreign key(level_id,course_id)
    references idea_app.education_course_levels(id,course_id) on delete cascade
);

create index if not exists education_course_level_exam_attempts_learner_idx
  on idea_app.education_course_level_exam_attempts(learner_user_id,level_id,created_at desc);
create index if not exists education_course_level_progress_learner_idx
  on idea_app.education_course_level_progress(learner_user_id,course_id,status);

alter table idea_app.education_course_level_exam_attempts enable row level security;
alter table idea_app.education_course_level_exam_attempts force row level security;
alter table idea_app.education_course_level_progress enable row level security;
alter table idea_app.education_course_level_progress force row level security;

revoke all on table idea_app.education_course_level_exam_attempts,
  idea_app.education_course_level_progress from public,anon,authenticated;

create or replace function public.idea_lab_save_education_course_level_assessment(
  p_level_id uuid,
  p_pass_score integer,
  p_assessment_instructions text,
  p_assessment_questions jsonb
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_course_id uuid;
  v_count integer;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_user and p.role='teacher'
  ) then
    raise exception using errcode='42501',message='Teacher profile required';
  end if;
  if p_pass_score is null or p_pass_score not between 40 and 100
     or char_length(coalesce(p_assessment_instructions,''))>2000
     or jsonb_typeof(p_assessment_questions) is distinct from 'array' then
    raise exception using errcode='22023',message='Daraja imtihoni sozlamalari yoki savollar ro‘yxati noto‘g‘ri';
  end if;
  if jsonb_array_length(p_assessment_questions) not between 3 and 10 then
    raise exception using errcode='22023',message='Daraja imtihonida 3–10 ta savol bo‘lishi kerak';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assessment_questions) q(value)
    where jsonb_typeof(q.value) is distinct from 'object'
       or char_length(btrim(coalesce(q.value->>'id',''))) not between 1 and 60
       or char_length(btrim(coalesce(q.value->>'question',''))) not between 8 and 700
       or jsonb_typeof(q.value->'options') is distinct from 'array'
       or jsonb_array_length(case when jsonb_typeof(q.value->'options')='array'
          then q.value->'options' else '[]'::jsonb end)<>4
       or coalesce(q.value->>'correct_index','') !~ '^[0-3]$'
       or char_length(coalesce(q.value->>'explanation',''))>1200
  ) then
    raise exception using errcode='22023',message='Imtihon savoli, to‘rtta varianti yoki to‘g‘ri javobi noto‘g‘ri';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assessment_questions) q(value)
    cross join lateral jsonb_array_elements(q.value->'options') opt(value)
    where jsonb_typeof(opt.value) is distinct from 'string'
       or char_length(btrim(opt.value #>> '{}')) not between 1 and 300
  ) then
    raise exception using errcode='22023',message='Har bir imtihon savolida 4 ta to‘ldirilgan variant bo‘lishi kerak';
  end if;

  select count(*)::integer into v_count from jsonb_array_elements(p_assessment_questions);
  if v_count<>(select count(distinct value->>'id') from jsonb_array_elements(p_assessment_questions)) then
    raise exception using errcode='22023',message='Imtihon savollarining ID qiymatlari takrorlanmasligi kerak';
  end if;

  select l.course_id into v_course_id
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where l.id=p_level_id and c.teacher_user_id=v_user and c.status in ('draft','published')
  for update of l;
  if not found then
    raise exception using errcode='42501',message='Daraja topilmadi yoki sizga tegishli emas';
  end if;

  update idea_app.education_course_levels
  set pass_score=p_pass_score,
      assessment_instructions=coalesce(p_assessment_instructions,''),
      assessment_questions=p_assessment_questions
  where id=p_level_id and course_id=v_course_id;

  return jsonb_build_object('level_id',p_level_id,'question_count',v_count,'saved',true);
end;
$function$;

create or replace function public.idea_lab_list_my_education_course_level_assessments()
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_items jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'course_id',c.id,
      'level_id',l.id,
      'level_number',l.level_number,
      'title',l.title,
      'pass_score',l.pass_score,
      'assessment_instructions',l.assessment_instructions,
      'assessment_questions',l.assessment_questions
    ) order by c.updated_at desc,l.level_number
  ),'[]'::jsonb)
  into v_items
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where c.teacher_user_id=v_user;
  return jsonb_build_object('items',v_items);
end;
$function$;

create or replace function public.idea_lab_start_education_course_level_exam(p_level_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_level record;
  v_progress record;
  v_has_membership boolean:=false;
  v_has_progress boolean:=false;
  v_purpose text;
  v_attempt_no integer;
  v_attempt_id uuid;
  v_safe_questions jsonb;
  v_existing record;
  v_question_set jsonb;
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

  select l.id as level_id,l.course_id,l.level_number,l.title as level_title,
    l.pass_score,l.assessment_instructions,l.assessment_questions,
    c.title as course_title,c.teacher_user_id,c.status as course_status
  into v_level
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where l.id=p_level_id;
  if not found or v_level.course_status<>'published' then
    raise exception using errcode='P0002',message='E’lon qilingan kurs darajasi topilmadi';
  end if;
  if v_level.teacher_user_id=v_user then
    raise exception using errcode='42501',message='Ustoz o‘z kursining imtihonini topshira olmaydi';
  end if;
  if jsonb_typeof(v_level.assessment_questions) is distinct from 'array'
     or jsonb_array_length(v_level.assessment_questions) not between 3 and 10 then
    raise exception using errcode='P0001',message='Ustoz bu daraja uchun imtihon savollarini hali kiritmagan';
  end if;

  select p.status,p.entry_method into v_progress
  from idea_app.education_course_level_progress p
  where p.course_id=v_level.course_id and p.level_id=p_level_id
    and p.learner_user_id=v_user
  for update;
  v_has_progress:=found;

  if v_has_progress and v_progress.status='completed' then
    raise exception using errcode='P0001',message='Siz bu darajani muvaffaqiyatli yakunlagansiz';
  end if;

  select exists (
    select 1
    from idea_app.education_course_groups g
    join idea_app.education_course_group_members m on m.group_id=g.id
    where g.course_id=v_level.course_id and g.level_id=p_level_id
      and g.status='active' and m.learner_user_id=v_user and m.member_status='active'
  ) into v_has_membership;

  if v_has_progress and v_progress.status in ('unlocked','in_progress') then
    if v_has_membership then
      v_purpose:='completion';
    elsif v_progress.entry_method='placement' then
      raise exception using errcode='P0001',message='Darajangiz aniqlangan. Endi shu darajadagi ochiq guruhga ariza yuboring';
    else
      raise exception using errcode='P0001',message='Daraja yakuniy imtihoni guruh rasmiy boshlangach ochiladi';
    end if;
  else
    v_purpose:='placement';
  end if;

  -- Serialize attempts per learner and level, then resume an unfinished attempt if one exists.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text||':'||p_level_id::text,0));
  select a.id,a.attempt_no,a.attempt_purpose,a.question_set,a.pass_score
  into v_existing
  from idea_app.education_course_level_exam_attempts a
  where a.level_id=p_level_id and a.learner_user_id=v_user and a.status='in_progress'
  order by a.created_at desc
  limit 1
  for update;

  if found then
    v_attempt_id:=v_existing.id;
    v_attempt_no:=v_existing.attempt_no;
    v_purpose:=v_existing.attempt_purpose;
    v_question_set:=v_existing.question_set;
  else
    select coalesce(max(a.attempt_no),0)+1 into v_attempt_no
    from idea_app.education_course_level_exam_attempts a
    where a.level_id=p_level_id and a.learner_user_id=v_user and a.attempt_purpose=v_purpose;
    if v_attempt_no>20 then
      raise exception using errcode='P0001',message='Bu imtihon uchun urinishlar chegarasiga yetdingiz';
    end if;

    insert into idea_app.education_course_level_exam_attempts(
      course_id,level_id,learner_user_id,teacher_user_id,attempt_purpose,
      attempt_no,question_set,pass_score
    ) values (
      v_level.course_id,p_level_id,v_user,v_level.teacher_user_id,v_purpose,
      v_attempt_no,v_level.assessment_questions,v_level.pass_score
    ) returning id into v_attempt_id;
    v_question_set:=v_level.assessment_questions;
  end if;

  select coalesce(jsonb_agg(q.value-'correct_index'-'explanation' order by q.ordinality),'[]'::jsonb)
  into v_safe_questions
  from jsonb_array_elements(v_question_set) with ordinality q(value,ordinality);

  return jsonb_build_object(
    'attempt_id',v_attempt_id,
    'course_id',v_level.course_id,
    'course_title',v_level.course_title,
    'level_id',p_level_id,
    'level_number',v_level.level_number,
    'level_title',v_level.level_title,
    'pass_score',v_level.pass_score,
    'instructions',v_level.assessment_instructions,
    'attempt_no',v_attempt_no,
    'attempt_purpose',v_purpose,
    'questions',v_safe_questions
  );
end;
$function$;

create or replace function public.idea_lab_submit_education_course_level_exam(
  p_attempt_id uuid,
  p_answers jsonb
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_attempt idea_app.education_course_level_exam_attempts%rowtype;
  v_question jsonb;
  v_answer jsonb;
  v_answer_index integer;
  v_question_count integer;
  v_correct_count integer:=0;
  v_score numeric(5,2);
  v_status text;
  v_next_level_id uuid;
  v_next_level_title text;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers)>10 then
    raise exception using errcode='22023',message='Javoblar ro‘yxati noto‘g‘ri';
  end if;

  select * into v_attempt
  from idea_app.education_course_level_exam_attempts a
  where a.id=p_attempt_id and a.learner_user_id=v_user
  for update;
  if not found or v_attempt.status<>'in_progress' then
    raise exception using errcode='42501',message='Imtihon urinishini topib bo‘lmadi yoki u allaqachon topshirilgan';
  end if;

  v_question_count:=jsonb_array_length(v_attempt.question_set);
  if jsonb_array_length(p_answers)<>v_question_count then
    raise exception using errcode='22023',message='Barcha savollarga javob bering';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) a(value)
    where jsonb_typeof(a.value) is distinct from 'object'
       or char_length(coalesce(a.value->>'question_id','')) not between 1 and 60
       or coalesce(a.value->>'answer_index','') !~ '^[0-3]$'
  ) then
    raise exception using errcode='22023',message='Javob formati noto‘g‘ri';
  end if;
  if jsonb_array_length(p_answers)<>(
    select count(distinct value->>'question_id') from jsonb_array_elements(p_answers)
  ) then
    raise exception using errcode='22023',message='Bir savolga ikki marta javob berib bo‘lmaydi';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) a(value)
    where not exists (
      select 1 from jsonb_array_elements(v_attempt.question_set) q(value)
      where q.value->>'id'=a.value->>'question_id'
    )
  ) then
    raise exception using errcode='22023',message='Imtihonda mavjud bo‘lmagan savolga javob yuborildi';
  end if;

  for v_question in select value from jsonb_array_elements(v_attempt.question_set) loop
    select value into v_answer
    from jsonb_array_elements(p_answers)
    where value->>'question_id'=v_question->>'id';
    v_answer_index:=(v_answer->>'answer_index')::integer;
    if v_answer_index=(v_question->>'correct_index')::integer then
      v_correct_count:=v_correct_count+1;
    end if;
  end loop;

  v_score:=round((v_correct_count::numeric*100)/v_question_count,2);
  v_status:=case when v_score>=v_attempt.pass_score then 'completed' else 'needs_revision' end;

  update idea_app.education_course_level_exam_attempts
  set answers=p_answers,score=v_score,status=v_status,submitted_at=now(),
      feedback=case when v_status='completed'
        then 'Imtihon muvaffaqiyatli topshirildi.'
        else 'O‘tish bali yetarli emas. Mavzularni takrorlab, qayta urinib ko‘ring.' end
  where id=p_attempt_id;

  if v_status='completed' and v_attempt.attempt_purpose='placement' then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method,source_attempt_id,best_score
    ) values (
      v_attempt.course_id,v_attempt.level_id,v_user,'in_progress','placement',p_attempt_id,v_score
    )
    on conflict(course_id,level_id,learner_user_id) do update set
      status=case when idea_app.education_course_level_progress.status='completed'
        then 'completed' else 'in_progress' end,
      entry_method=case when idea_app.education_course_level_progress.status='completed'
        then idea_app.education_course_level_progress.entry_method else 'placement' end,
      source_attempt_id=excluded.source_attempt_id,
      best_score=greatest(coalesce(idea_app.education_course_level_progress.best_score,0),excluded.best_score),
      updated_at=now();
  elsif v_status='completed' then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method,source_attempt_id,best_score,completed_at
    ) values (
      v_attempt.course_id,v_attempt.level_id,v_user,'completed','initial',p_attempt_id,v_score,now()
    )
    on conflict(course_id,level_id,learner_user_id) do update set
      status='completed',
      source_attempt_id=excluded.source_attempt_id,
      best_score=greatest(coalesce(idea_app.education_course_level_progress.best_score,0),excluded.best_score),
      completed_at=now(),
      updated_at=now();

    select l.id,l.title into v_next_level_id,v_next_level_title
    from idea_app.education_course_levels l
    where l.course_id=v_attempt.course_id
      and l.level_number=(select current_level.level_number+1
        from idea_app.education_course_levels current_level where current_level.id=v_attempt.level_id)
    limit 1;

    if v_next_level_id is not null then
      insert into idea_app.education_course_level_progress(
        course_id,level_id,learner_user_id,status,entry_method,source_attempt_id
      ) values (
        v_attempt.course_id,v_next_level_id,v_user,'unlocked','progression',p_attempt_id
      )
      on conflict(course_id,level_id,learner_user_id) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'attempt_id',p_attempt_id,'status',v_status,'score',v_score,
    'pass_score',v_attempt.pass_score,'correct_count',v_correct_count,
    'question_count',v_question_count,'attempt_purpose',v_attempt.attempt_purpose,
    'next_level_id',v_next_level_id,'next_level_title',v_next_level_title
  );
end;
$function$;

create or replace function public.idea_lab_apply_to_education_course_group(
  p_group_id uuid,p_message text default ''
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_application_id uuid;
  v_status text;
  v_course_id uuid;
  v_level_id uuid;
  v_level_number smallint;
  v_progress_status text;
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
  if char_length(coalesce(p_message,''))>800 then
    raise exception using errcode='22023',message='Izoh juda uzun';
  end if;

  perform 1
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  where g.id=p_group_id
    and g.status in ('collecting','trial')
    and c.status='published'
    and g.teacher_user_id<>v_user
  for update of g;
  if not found then
    raise exception using errcode='42501',message='Guruhga qabul hozir ochiq emas';
  end if;

  select g.course_id,g.level_id,l.level_number
  into v_course_id,v_level_id,v_level_number
  from idea_app.education_course_groups g
  join idea_app.education_course_levels l on l.id=g.level_id
  where g.id=p_group_id;

  select p.status into v_progress_status
  from idea_app.education_course_level_progress p
  where p.course_id=v_course_id and p.level_id=v_level_id and p.learner_user_id=v_user
  for update;

  if v_level_number=1 and v_progress_status is null then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method
    ) values(v_course_id,v_level_id,v_user,'in_progress','initial');
  elsif v_progress_status is null or v_progress_status not in ('unlocked','in_progress','completed') then
    raise exception using errcode='P0001',
      message='Bu darajaga kirish uchun avval darajani aniqlash imtihonidan muvaffaqiyatli o‘ting';
  elsif v_progress_status='unlocked' then
    update idea_app.education_course_level_progress
    set status='in_progress',updated_at=now()
    where course_id=v_course_id and level_id=v_level_id and learner_user_id=v_user;
  end if;

  insert into idea_app.education_course_group_applications(group_id,learner_user_id,message)
  values(p_group_id,v_user,coalesce(p_message,''))
  on conflict(group_id,learner_user_id) do update
  set message=excluded.message,status='pending',decided_at=null
  where idea_app.education_course_group_applications.status in ('rejected','withdrawn')
  returning id,status into v_application_id,v_status;

  if v_application_id is null then
    select id,status into v_application_id,v_status
    from idea_app.education_course_group_applications
    where group_id=p_group_id and learner_user_id=v_user;
  end if;

  return jsonb_build_object('application_id',v_application_id,'status',v_status);
end;
$function$;

create or replace function public.idea_lab_list_public_education_course_groups(
  p_search text default null,p_limit integer default 24,p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_rows jsonb;
  v_total integer;
  v_search text:=nullif(btrim(coalesce(p_search,'')),'');
begin
  if p_limit not between 1 and 48 or p_offset not between 0 and 10000
     or char_length(coalesce(p_search,''))>100 then
    raise exception using errcode='22023',message='Qidiruv parametrlari noto‘g‘ri';
  end if;

  select count(*)::integer into v_total
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  where c.status='published' and g.status in ('collecting','trial')
    and exists (
      select 1 from idea_app.education_teacher_public_profiles tp
      where tp.user_id=g.teacher_user_id and tp.publication_state='published'
        and tp.teacher_verified=true and tp.moderator_approved_at is not null
        and tp.teacher_consent_at is not null and tp.published_at is not null
    )
    and (v_search is null or position(lower(v_search) in lower(c.title))>0
      or position(lower(v_search) in lower(c.subject_label))>0
      or position(lower(v_search) in lower(c.grade_label))>0
      or position(lower(v_search) in lower(g.title))>0);

  select coalesce(jsonb_agg(row_data),'[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'group_id',g.id,'course_id',c.id,'course_title',c.title,
      'subject_label',c.subject_label,'grade_label',c.grade_label,
      'course_description',c.description,'group_title',g.title,
      'level_id',l.id,'level_number',l.level_number,'level_title',l.title,
      'assessment_ready',(jsonb_array_length(l.assessment_questions) between 3 and 10),
      'capacity',g.capacity,
      'member_count',(select count(*) from idea_app.education_course_group_members m
        where m.group_id=g.id and m.member_status in ('trial','active')),
      'teacher_display_name',tp.display_name,'teacher_avatar_url',tp.avatar_public_url,
      'schedule_rules',(select coalesce(jsonb_agg(jsonb_build_object(
        'session_type',sr.session_type,'weekday',sr.weekday,
        'starts_at',to_char(sr.starts_at_local,'HH24:MI'),'duration_minutes',sr.duration_minutes
      ) order by sr.weekday,sr.starts_at_local),'[]'::jsonb)
      from idea_app.education_course_group_schedule_rules sr where sr.group_id=g.id)
    ) as row_data,g.created_at
    from idea_app.education_course_groups g
    join idea_app.education_courses c on c.id=g.course_id
    join idea_app.education_course_levels l on l.id=g.level_id
    join idea_app.education_teacher_public_profiles tp on tp.user_id=g.teacher_user_id
      and tp.publication_state='published' and tp.teacher_verified=true
      and tp.moderator_approved_at is not null and tp.teacher_consent_at is not null
      and tp.published_at is not null
    where c.status='published' and g.status in ('collecting','trial')
      and (v_search is null or position(lower(v_search) in lower(c.title))>0
        or position(lower(v_search) in lower(c.subject_label))>0
        or position(lower(v_search) in lower(c.grade_label))>0
        or position(lower(v_search) in lower(g.title))>0)
    order by g.created_at desc limit p_limit offset p_offset
  ) page_rows;

  return jsonb_build_object('items',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$function$;

revoke all on function public.idea_lab_save_education_course_level_assessment(uuid,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_course_level_assessments() from public,anon,authenticated;
revoke all on function public.idea_lab_start_education_course_level_exam(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_submit_education_course_level_exam(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_apply_to_education_course_group(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_list_public_education_course_groups(text,integer,integer) from public,anon,authenticated;

grant execute on function public.idea_lab_save_education_course_level_assessment(uuid,integer,text,jsonb) to authenticated;
grant execute on function public.idea_lab_list_my_education_course_level_assessments() to authenticated;
grant execute on function public.idea_lab_start_education_course_level_exam(uuid) to authenticated;
grant execute on function public.idea_lab_submit_education_course_level_exam(uuid,jsonb) to authenticated;
grant execute on function public.idea_lab_apply_to_education_course_group(uuid,text) to authenticated;
grant execute on function public.idea_lab_list_public_education_course_groups(text,integer,integer) to anon,authenticated;

commit;
       or char_length(coalesce(q.value->>'explanation',''))>1200
  ) then
    raise exception using errcode='22023',message='Imtihon savoli, to‘rtta varianti yoki to‘g‘ri javobi noto‘g‘ri';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_assessment_questions) q(value)
    cross join lateral jsonb_array_elements(q.value->'options') opt(value)
    where jsonb_typeof(opt.value) is distinct from 'string'
       or char_length(btrim(opt.value #>> '{}')) not between 1 and 300
  ) then
    raise exception using errcode='22023',message='Har bir imtihon savolida 4 ta to‘ldirilgan variant bo‘lishi kerak';
  end if;

  select count(*)::integer into v_count from jsonb_array_elements(p_assessment_questions);
  if v_count<>(select count(distinct value->>'id') from jsonb_array_elements(p_assessment_questions)) then
    raise exception using errcode='22023',message='Imtihon savollarining ID qiymatlari takrorlanmasligi kerak';
  end if;

  select l.course_id into v_course_id
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where l.id=p_level_id and c.teacher_user_id=v_user and c.status in ('draft','published')
  for update of l;
  if not found then
    raise exception using errcode='42501',message='Daraja topilmadi yoki sizga tegishli emas';
  end if;

  update idea_app.education_course_levels
  set pass_score=p_pass_score,
      assessment_instructions=coalesce(p_assessment_instructions,''),
      assessment_questions=p_assessment_questions
  where id=p_level_id and course_id=v_course_id;

  return jsonb_build_object('level_id',p_level_id,'question_count',v_count,'saved',true);
end;
$function$;

create or replace function public.idea_lab_list_my_education_course_level_assessments()
returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_items jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'course_id',c.id,
      'level_id',l.id,
      'level_number',l.level_number,
      'title',l.title,
      'pass_score',l.pass_score,
      'assessment_instructions',l.assessment_instructions,
      'assessment_questions',l.assessment_questions
    ) order by c.updated_at desc,l.level_number
  ),'[]'::jsonb)
  into v_items
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where c.teacher_user_id=v_user;
  return jsonb_build_object('items',v_items);
end;
$function$;

create or replace function public.idea_lab_start_education_course_level_exam(p_level_id uuid)
returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_level record;
  v_progress record;
  v_has_membership boolean:=false;
  v_has_progress boolean:=false;
  v_purpose text;
  v_attempt_no integer;
  v_attempt_id uuid;
  v_safe_questions jsonb;
  v_existing record;
  v_question_set jsonb;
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

  select l.id as level_id,l.course_id,l.level_number,l.title as level_title,
    l.pass_score,l.assessment_instructions,l.assessment_questions,
    c.title as course_title,c.teacher_user_id,c.status as course_status
  into v_level
  from idea_app.education_course_levels l
  join idea_app.education_courses c on c.id=l.course_id
  where l.id=p_level_id;
  if not found or v_level.course_status<>'published' then
    raise exception using errcode='P0002',message='E’lon qilingan kurs darajasi topilmadi';
  end if;
  if v_level.teacher_user_id=v_user then
    raise exception using errcode='42501',message='Ustoz o‘z kursining imtihonini topshira olmaydi';
  end if;
  if jsonb_typeof(v_level.assessment_questions) is distinct from 'array'
     or jsonb_array_length(v_level.assessment_questions) not between 3 and 10 then
    raise exception using errcode='P0001',message='Ustoz bu daraja uchun imtihon savollarini hali kiritmagan';
  end if;

  select p.status,p.entry_method into v_progress
  from idea_app.education_course_level_progress p
  where p.course_id=v_level.course_id and p.level_id=p_level_id
    and p.learner_user_id=v_user
  for update;
  v_has_progress:=found;

  if v_has_progress and v_progress.status='completed' then
    raise exception using errcode='P0001',message='Siz bu darajani muvaffaqiyatli yakunlagansiz';
  end if;

  select exists (
    select 1
    from idea_app.education_course_groups g
    join idea_app.education_course_group_members m on m.group_id=g.id
    where g.course_id=v_level.course_id and g.level_id=p_level_id
      and g.status='active' and m.learner_user_id=v_user and m.member_status='active'
  ) into v_has_membership;

  if v_has_progress and v_progress.status in ('unlocked','in_progress') then
    if v_has_membership then
      v_purpose:='completion';
    elsif v_progress.entry_method='placement' then
      raise exception using errcode='P0001',message='Darajangiz aniqlangan. Endi shu darajadagi ochiq guruhga ariza yuboring';
    else
      raise exception using errcode='P0001',message='Daraja yakuniy imtihoni guruh rasmiy boshlangach ochiladi';
    end if;
  else
    v_purpose:='placement';
  end if;

  -- Serialize attempts per learner and level, then resume an unfinished attempt if one exists.
  perform pg_advisory_xact_lock(hashtextextended(v_user::text||':'||p_level_id::text,0));
  select a.id,a.attempt_no,a.attempt_purpose,a.question_set,a.pass_score
  into v_existing
  from idea_app.education_course_level_exam_attempts a
  where a.level_id=p_level_id and a.learner_user_id=v_user and a.status='in_progress'
  order by a.created_at desc
  limit 1
  for update;

  if found then
    v_attempt_id:=v_existing.id;
    v_attempt_no:=v_existing.attempt_no;
    v_purpose:=v_existing.attempt_purpose;
    v_question_set:=v_existing.question_set;
  else
    select coalesce(max(a.attempt_no),0)+1 into v_attempt_no
    from idea_app.education_course_level_exam_attempts a
    where a.level_id=p_level_id and a.learner_user_id=v_user and a.attempt_purpose=v_purpose;
    if v_attempt_no>20 then
      raise exception using errcode='P0001',message='Bu imtihon uchun urinishlar chegarasiga yetdingiz';
    end if;

    insert into idea_app.education_course_level_exam_attempts(
      course_id,level_id,learner_user_id,teacher_user_id,attempt_purpose,
      attempt_no,question_set,pass_score
    ) values (
      v_level.course_id,p_level_id,v_user,v_level.teacher_user_id,v_purpose,
      v_attempt_no,v_level.assessment_questions,v_level.pass_score
    ) returning id into v_attempt_id;
    v_question_set:=v_level.assessment_questions;
  end if;

  select coalesce(jsonb_agg(q.value-'correct_index'-'explanation' order by q.ordinality),'[]'::jsonb)
  into v_safe_questions
  from jsonb_array_elements(v_question_set) with ordinality q(value,ordinality);

  return jsonb_build_object(
    'attempt_id',v_attempt_id,
    'course_id',v_level.course_id,
    'course_title',v_level.course_title,
    'level_id',p_level_id,
    'level_number',v_level.level_number,
    'level_title',v_level.level_title,
    'pass_score',v_level.pass_score,
    'instructions',v_level.assessment_instructions,
    'attempt_no',v_attempt_no,
    'attempt_purpose',v_purpose,
    'questions',v_safe_questions
  );
end;
$function$;

create or replace function public.idea_lab_submit_education_course_level_exam(
  p_attempt_id uuid,
  p_answers jsonb
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_attempt idea_app.education_course_level_exam_attempts%rowtype;
  v_question jsonb;
  v_answer jsonb;
  v_answer_index integer;
  v_question_count integer;
  v_correct_count integer:=0;
  v_score numeric(5,2);
  v_status text;
  v_next_level_id uuid;
  v_next_level_title text;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if jsonb_typeof(p_answers) is distinct from 'array'
     or jsonb_array_length(p_answers)>10 then
    raise exception using errcode='22023',message='Javoblar ro‘yxati noto‘g‘ri';
  end if;

  select * into v_attempt
  from idea_app.education_course_level_exam_attempts a
  where a.id=p_attempt_id and a.learner_user_id=v_user
  for update;
  if not found or v_attempt.status<>'in_progress' then
    raise exception using errcode='42501',message='Imtihon urinishini topib bo‘lmadi yoki u allaqachon topshirilgan';
  end if;

  v_question_count:=jsonb_array_length(v_attempt.question_set);
  if jsonb_array_length(p_answers)<>v_question_count then
    raise exception using errcode='22023',message='Barcha savollarga javob bering';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) a(value)
    where jsonb_typeof(a.value) is distinct from 'object'
       or char_length(coalesce(a.value->>'question_id','')) not between 1 and 60
       or coalesce(a.value->>'answer_index','') !~ '^[0-3]$'
  ) then
    raise exception using errcode='22023',message='Javob formati noto‘g‘ri';
  end if;
  if jsonb_array_length(p_answers)<>(
    select count(distinct value->>'question_id') from jsonb_array_elements(p_answers)
  ) then
    raise exception using errcode='22023',message='Bir savolga ikki marta javob berib bo‘lmaydi';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_answers) a(value)
    where not exists (
      select 1 from jsonb_array_elements(v_attempt.question_set) q(value)
      where q.value->>'id'=a.value->>'question_id'
    )
  ) then
    raise exception using errcode='22023',message='Imtihonda mavjud bo‘lmagan savolga javob yuborildi';
  end if;

  for v_question in select value from jsonb_array_elements(v_attempt.question_set) loop
    select value into v_answer
    from jsonb_array_elements(p_answers)
    where value->>'question_id'=v_question->>'id';
    v_answer_index:=(v_answer->>'answer_index')::integer;
    if v_answer_index=(v_question->>'correct_index')::integer then
      v_correct_count:=v_correct_count+1;
    end if;
  end loop;

  v_score:=round((v_correct_count::numeric*100)/v_question_count,2);
  v_status:=case when v_score>=v_attempt.pass_score then 'completed' else 'needs_revision' end;

  update idea_app.education_course_level_exam_attempts
  set answers=p_answers,score=v_score,status=v_status,submitted_at=now(),
      feedback=case when v_status='completed'
        then 'Imtihon muvaffaqiyatli topshirildi.'
        else 'O‘tish bali yetarli emas. Mavzularni takrorlab, qayta urinib ko‘ring.' end
  where id=p_attempt_id;

  if v_status='completed' and v_attempt.attempt_purpose='placement' then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method,source_attempt_id,best_score
    ) values (
      v_attempt.course_id,v_attempt.level_id,v_user,'in_progress','placement',p_attempt_id,v_score
    )
    on conflict(course_id,level_id,learner_user_id) do update set
      status=case when idea_app.education_course_level_progress.status='completed'
        then 'completed' else 'in_progress' end,
      entry_method=case when idea_app.education_course_level_progress.status='completed'
        then idea_app.education_course_level_progress.entry_method else 'placement' end,
      source_attempt_id=excluded.source_attempt_id,
      best_score=greatest(coalesce(idea_app.education_course_level_progress.best_score,0),excluded.best_score),
      updated_at=now();
  elsif v_status='completed' then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method,source_attempt_id,best_score,completed_at
    ) values (
      v_attempt.course_id,v_attempt.level_id,v_user,'completed','initial',p_attempt_id,v_score,now()
    )
    on conflict(course_id,level_id,learner_user_id) do update set
      status='completed',
      source_attempt_id=excluded.source_attempt_id,
      best_score=greatest(coalesce(idea_app.education_course_level_progress.best_score,0),excluded.best_score),
      completed_at=now(),
      updated_at=now();

    select l.id,l.title into v_next_level_id,v_next_level_title
    from idea_app.education_course_levels l
    where l.course_id=v_attempt.course_id
      and l.level_number=(select current_level.level_number+1
        from idea_app.education_course_levels current_level where current_level.id=v_attempt.level_id)
    limit 1;

    if v_next_level_id is not null then
      insert into idea_app.education_course_level_progress(
        course_id,level_id,learner_user_id,status,entry_method,source_attempt_id
      ) values (
        v_attempt.course_id,v_next_level_id,v_user,'unlocked','progression',p_attempt_id
      )
      on conflict(course_id,level_id,learner_user_id) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'attempt_id',p_attempt_id,'status',v_status,'score',v_score,
    'pass_score',v_attempt.pass_score,'correct_count',v_correct_count,
    'question_count',v_question_count,'attempt_purpose',v_attempt.attempt_purpose,
    'next_level_id',v_next_level_id,'next_level_title',v_next_level_title
  );
end;
$function$;

create or replace function public.idea_lab_apply_to_education_course_group(
  p_group_id uuid,p_message text default ''
) returns jsonb
language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_application_id uuid;
  v_status text;
  v_course_id uuid;
  v_level_id uuid;
  v_level_number smallint;
  v_progress_status text;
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
  if char_length(coalesce(p_message,''))>800 then
    raise exception using errcode='22023',message='Izoh juda uzun';
  end if;

  perform 1
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  where g.id=p_group_id
    and g.status in ('collecting','trial')
    and c.status='published'
    and g.teacher_user_id<>v_user
  for update of g;
  if not found then
    raise exception using errcode='42501',message='Guruhga qabul hozir ochiq emas';
  end if;

  select g.course_id,g.level_id,l.level_number
  into v_course_id,v_level_id,v_level_number
  from idea_app.education_course_groups g
  join idea_app.education_course_levels l on l.id=g.level_id
  where g.id=p_group_id;

  select p.status into v_progress_status
  from idea_app.education_course_level_progress p
  where p.course_id=v_course_id and p.level_id=v_level_id and p.learner_user_id=v_user
  for update;

  if v_level_number=1 and v_progress_status is null then
    insert into idea_app.education_course_level_progress(
      course_id,level_id,learner_user_id,status,entry_method
    ) values(v_course_id,v_level_id,v_user,'in_progress','initial');
  elsif v_progress_status is null or v_progress_status not in ('unlocked','in_progress','completed') then
    raise exception using errcode='P0001',
      message='Bu darajaga kirish uchun avval darajani aniqlash imtihonidan muvaffaqiyatli o‘ting';
  elsif v_progress_status='unlocked' then
    update idea_app.education_course_level_progress
    set status='in_progress',updated_at=now()
    where course_id=v_course_id and level_id=v_level_id and learner_user_id=v_user;
  end if;

  insert into idea_app.education_course_group_applications(group_id,learner_user_id,message)
  values(p_group_id,v_user,coalesce(p_message,''))
  on conflict(group_id,learner_user_id) do update
  set message=excluded.message,status='pending',decided_at=null
  where idea_app.education_course_group_applications.status in ('rejected','withdrawn')
  returning id,status into v_application_id,v_status;

  if v_application_id is null then
    select id,status into v_application_id,v_status
    from idea_app.education_course_group_applications
    where group_id=p_group_id and learner_user_id=v_user;
  end if;

  return jsonb_build_object('application_id',v_application_id,'status',v_status);
end;
$function$;

create or replace function public.idea_lab_list_public_education_course_groups(
  p_search text default null,p_limit integer default 24,p_offset integer default 0
) returns jsonb
language plpgsql stable security definer set search_path=''
as $function$
declare
  v_rows jsonb;
  v_total integer;
  v_search text:=nullif(btrim(coalesce(p_search,'')),'');
begin
  if p_limit not between 1 and 48 or p_offset not between 0 and 10000
     or char_length(coalesce(p_search,''))>100 then
    raise exception using errcode='22023',message='Qidiruv parametrlari noto‘g‘ri';
  end if;

  select count(*)::integer into v_total
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  where c.status='published' and g.status in ('collecting','trial')
    and exists (
      select 1 from idea_app.education_teacher_public_profiles tp
      where tp.user_id=g.teacher_user_id and tp.publication_state='published'
        and tp.teacher_verified=true and tp.moderator_approved_at is not null
        and tp.teacher_consent_at is not null and tp.published_at is not null
    )
    and (v_search is null or position(lower(v_search) in lower(c.title))>0
      or position(lower(v_search) in lower(c.subject_label))>0
      or position(lower(v_search) in lower(c.grade_label))>0
      or position(lower(v_search) in lower(g.title))>0);

  select coalesce(jsonb_agg(row_data),'[]'::jsonb) into v_rows
  from (
    select jsonb_build_object(
      'group_id',g.id,'course_id',c.id,'course_title',c.title,
      'subject_label',c.subject_label,'grade_label',c.grade_label,
      'course_description',c.description,'group_title',g.title,
      'level_id',l.id,'level_number',l.level_number,'level_title',l.title,
      'assessment_ready',(jsonb_array_length(l.assessment_questions) between 3 and 10),
      'capacity',g.capacity,
      'member_count',(select count(*) from idea_app.education_course_group_members m
        where m.group_id=g.id and m.member_status in ('trial','active')),
      'teacher_display_name',tp.display_name,'teacher_avatar_url',tp.avatar_public_url,
      'schedule_rules',(select coalesce(jsonb_agg(jsonb_build_object(
        'session_type',sr.session_type,'weekday',sr.weekday,
        'starts_at',to_char(sr.starts_at_local,'HH24:MI'),'duration_minutes',sr.duration_minutes
      ) order by sr.weekday,sr.starts_at_local),'[]'::jsonb)
      from idea_app.education_course_group_schedule_rules sr where sr.group_id=g.id)
    ) as row_data,g.created_at
    from idea_app.education_course_groups g
    join idea_app.education_courses c on c.id=g.course_id
    join idea_app.education_course_levels l on l.id=g.level_id
    join idea_app.education_teacher_public_profiles tp on tp.user_id=g.teacher_user_id
      and tp.publication_state='published' and tp.teacher_verified=true
      and tp.moderator_approved_at is not null and tp.teacher_consent_at is not null
      and tp.published_at is not null
    where c.status='published' and g.status in ('collecting','trial')
      and (v_search is null or position(lower(v_search) in lower(c.title))>0
        or position(lower(v_search) in lower(c.subject_label))>0
        or position(lower(v_search) in lower(c.grade_label))>0
        or position(lower(v_search) in lower(g.title))>0)
    order by g.created_at desc limit p_limit offset p_offset
  ) page_rows;

  return jsonb_build_object('items',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$function$;

revoke all on function public.idea_lab_save_education_course_level_assessment(uuid,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_course_level_assessments() from public,anon,authenticated;
revoke all on function public.idea_lab_start_education_course_level_exam(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_submit_education_course_level_exam(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_apply_to_education_course_group(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_list_public_education_course_groups(text,integer,integer) from public,anon,authenticated;

grant execute on function public.idea_lab_save_education_course_level_assessment(uuid,integer,text,jsonb) to authenticated;
grant execute on function public.idea_lab_list_my_education_course_level_assessments() to authenticated;
grant execute on function public.idea_lab_start_education_course_level_exam(uuid) to authenticated;
grant execute on function public.idea_lab_submit_education_course_level_exam(uuid,jsonb) to authenticated;
grant execute on function public.idea_lab_apply_to_education_course_group(uuid,text) to authenticated;
grant execute on function public.idea_lab_list_public_education_course_groups(text,integer,integer) to anon,authenticated;

commit;