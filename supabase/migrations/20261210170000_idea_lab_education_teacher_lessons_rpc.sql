-- IDEA LAB Education: teacher-owned lesson drafts.
-- Additive, authenticated-only lesson management; publication/enrolment are separate stages.
begin;

create table if not exists idea_app.education_teacher_lessons (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null,
  teacher_role text not null default 'teacher' check (teacher_role='teacher'),
  title text not null,
  subject_slug text not null,
  summary text not null,
  description text not null,
  level text not null default 'all',
  lesson_format text not null,
  delivery text not null,
  duration_minutes integer not null,
  capacity integer,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_teacher_lessons_teacher_fk
    foreign key (teacher_user_id, teacher_role) references idea_app.education_profiles(user_id, role) on delete cascade,
  constraint education_teacher_lessons_title check (char_length(trim(title)) between 5 and 120),
  constraint education_teacher_lessons_summary check (char_length(trim(summary)) between 10 and 240),
  constraint education_teacher_lessons_description check (char_length(trim(description)) between 30 and 4000),
  constraint education_teacher_lessons_level check (level in ('all','beginner','intermediate','advanced')),
  constraint education_teacher_lessons_format check (lesson_format in ('individual','group','open')),
  constraint education_teacher_lessons_delivery check (delivery in ('online','offline','hybrid')),
  constraint education_teacher_lessons_duration check (
    (lesson_format='individual' and duration_minutes in (30,45,60,90)) or
    (lesson_format='group' and duration_minutes in (45,60,90,120)) or
    (lesson_format='open' and duration_minutes in (30,45,60,90,120))
  ),
  constraint education_teacher_lessons_capacity check (
    (lesson_format='individual' and capacity is null) or
    (lesson_format='group' and capacity between 2 and 30) or
    (lesson_format='open' and capacity between 5 and 100)
  ),
  constraint education_teacher_lessons_status check (status in ('draft','archived'))
);

create index if not exists education_teacher_lessons_owner_updated_idx
  on idea_app.education_teacher_lessons (teacher_user_id, updated_at desc);

alter table idea_app.education_teacher_lessons enable row level security;
drop policy if exists education_teacher_lessons_owner_read on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_owner_read
  on idea_app.education_teacher_lessons for select to authenticated
  using (teacher_user_id=auth.uid());
drop policy if exists education_teacher_lessons_owner_insert on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_owner_insert
  on idea_app.education_teacher_lessons for insert to authenticated
  with check (
    teacher_user_id=auth.uid() and exists (
      select 1 from idea_app.education_profiles p
      where p.user_id=auth.uid() and p.role='teacher' and subject_slug=any(p.subjects)
    ) and exists (
      select 1 from idea_app.education_subjects s
      join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
      where s.slug=subject_slug and s.is_active=true
    )
  );
drop policy if exists education_teacher_lessons_owner_update on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_owner_update
  on idea_app.education_teacher_lessons for update to authenticated
  using (teacher_user_id=auth.uid())
  with check (
    teacher_user_id=auth.uid() and exists (
      select 1 from idea_app.education_profiles p
      where p.user_id=auth.uid() and p.role='teacher' and subject_slug=any(p.subjects)
    ) and exists (
      select 1 from idea_app.education_subjects s
      join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
      where s.slug=subject_slug and s.is_active=true
    )
  );

revoke all on table idea_app.education_teacher_lessons from public, anon, authenticated;
grant usage on schema idea_app to authenticated;
grant select on idea_app.education_teacher_lessons to authenticated;
grant insert (teacher_user_id,teacher_role,title,subject_slug,summary,description,level,lesson_format,delivery,duration_minutes,capacity,status)
  on idea_app.education_teacher_lessons to authenticated;
grant update (title,subject_slug,summary,description,level,lesson_format,delivery,duration_minutes,capacity,status,updated_at)
  on idea_app.education_teacher_lessons to authenticated;

create or replace function public.idea_lab_get_my_education_teacher_lessons()
returns jsonb
language plpgsql stable security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_lessons jsonb;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',l.id,'title',l.title,'subject_slug',l.subject_slug,'summary',l.summary,
   'description',l.description,'level',l.level,'format',l.lesson_format,
   'delivery',l.delivery,'duration_minutes',l.duration_minutes,'capacity',l.capacity,
   'status',l.status,'created_at',l.created_at,'updated_at',l.updated_at
 ) order by l.updated_at desc),'[]'::jsonb)
 into v_lessons
 from idea_app.education_teacher_lessons l
 where l.teacher_user_id=v_user_id;
 return v_lessons;
end;
$function$;

create or replace function public.idea_lab_save_my_education_teacher_lesson(
 p_lesson_id uuid,
 p_title text,
 p_subject_slug text,
 p_summary text,
 p_description text,
 p_level text,
 p_format text,
 p_delivery text,
 p_duration_minutes integer,
 p_capacity integer
)
returns jsonb
language plpgsql volatile security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_lesson jsonb; v_rows integer;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user_id and p.role='teacher') then
   raise exception using errcode='P0002',message='Teacher profile required';
 end if;
 if p_title is null or char_length(trim(p_title)) not between 5 and 120
   or p_summary is null or char_length(trim(p_summary)) not between 10 and 240
   or p_description is null or char_length(trim(p_description)) not between 30 and 4000
   or p_level not in ('all','beginner','intermediate','advanced')
   or p_format not in ('individual','group','open')
   or p_delivery not in ('online','offline','hybrid') then
   raise exception using errcode='22023',message='Invalid lesson content';
 end if;
 if not exists(
   select 1 from idea_app.education_profiles p
   join idea_app.education_subjects s on s.slug=p_subject_slug and s.is_active=true
   join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
   where p.user_id=v_user_id and p.role='teacher' and p_subject_slug=any(p.subjects)
 ) then raise exception using errcode='22023',message='Lesson subject must be selected in teacher profile'; end if;
 if not (
   (p_format='individual' and p_duration_minutes in (30,45,60,90) and p_capacity is null) or
   (p_format='group' and p_duration_minutes in (45,60,90,120) and p_capacity between 2 and 30) or
   (p_format='open' and p_duration_minutes in (30,45,60,90,120) and p_capacity between 5 and 100)
 ) then raise exception using errcode='22023',message='Invalid lesson duration or capacity'; end if;

 if p_lesson_id is null then
   insert into idea_app.education_teacher_lessons(
    teacher_user_id,title,subject_slug,summary,description,level,lesson_format,delivery,duration_minutes,capacity
   ) values (
    v_user_id,trim(p_title),p_subject_slug,trim(p_summary),trim(p_description),p_level,p_format,p_delivery,p_duration_minutes,p_capacity
   ) returning jsonb_build_object(
    'id',id,'title',title,'subject_slug',subject_slug,'summary',summary,'description',description,
    'level',level,'format',lesson_format,'delivery',delivery,'duration_minutes',duration_minutes,
    'capacity',capacity,'status',status,'created_at',created_at,'updated_at',updated_at
   ) into v_lesson;
 else
   update idea_app.education_teacher_lessons set
    title=trim(p_title),subject_slug=p_subject_slug,summary=trim(p_summary),description=trim(p_description),
    level=p_level,lesson_format=p_format,delivery=p_delivery,duration_minutes=p_duration_minutes,
    capacity=p_capacity,updated_at=now()
   where id=p_lesson_id and teacher_user_id=v_user_id
   returning jsonb_build_object(
    'id',id,'title',title,'subject_slug',subject_slug,'summary',summary,'description',description,
    'level',level,'format',lesson_format,'delivery',delivery,'duration_minutes',duration_minutes,
    'capacity',capacity,'status',status,'created_at',created_at,'updated_at',updated_at
   ) into v_lesson;
   if v_lesson is null then raise exception using errcode='P0002',message='Lesson not found'; end if;
 end if;
 return v_lesson;
end;
$function$;

create or replace function public.idea_lab_archive_my_education_teacher_lesson(p_lesson_id uuid)
returns boolean
language plpgsql volatile security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_count integer;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 update idea_app.education_teacher_lessons set status='archived',updated_at=now()
 where id=p_lesson_id and teacher_user_id=v_user_id and status='draft';
 get diagnostics v_count=row_count;
 if v_count=0 then raise exception using errcode='P0002',message='Draft lesson not found'; end if;
 return true;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_lessons() from public,anon,authenticated;
revoke all on function public.idea_lab_save_my_education_teacher_lesson(uuid,text,text,text,text,text,text,text,integer,integer) from public,anon,authenticated;
revoke all on function public.idea_lab_archive_my_education_teacher_lesson(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_lessons() to authenticated;
grant execute on function public.idea_lab_save_my_education_teacher_lesson(uuid,text,text,text,text,text,text,text,integer,integer) to authenticated;
grant execute on function public.idea_lab_archive_my_education_teacher_lesson(uuid) to authenticated;

comment on table idea_app.education_teacher_lessons is
 'Private teacher-owned lesson drafts. Public publishing and student enrolment are intentionally separate workflows.';
commit;
