-- IDEA LAB Education: teacher lesson review workflow.
-- Reuses the platform's trusted public.user_roles admin/moderator assignments.
-- If the isolated staging project has no role table yet, create a locked-down compatible baseline.
begin;

do $$
begin
  if to_regclass('public.user_roles') is null then
    create table public.user_roles (
      user_id uuid not null references auth.users(id) on delete cascade,
      role text not null,
      created_at timestamptz not null default now(),
      primary key (user_id, role)
    );
    alter table public.user_roles enable row level security;
    create policy user_roles_select_own
      on public.user_roles for select to authenticated
      using (user_id = (select auth.uid()));
    revoke all on table public.user_roles from public, anon, authenticated;
    grant select on table public.user_roles to authenticated;
  end if;
end $$;

alter table idea_app.education_teacher_lessons
  add column if not exists submitted_at timestamptz,
  add column if not exists reviewed_at timestamptz,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists published_at timestamptz,
  add column if not exists moderation_note text not null default '';

alter table idea_app.education_teacher_lessons
  drop constraint if exists education_teacher_lessons_status;
alter table idea_app.education_teacher_lessons
  add constraint education_teacher_lessons_status
  check (status in ('draft','submitted','needs_changes','published','archived'));

alter table idea_app.education_teacher_lessons
  drop constraint if exists education_teacher_lessons_review_state;
alter table idea_app.education_teacher_lessons
  add constraint education_teacher_lessons_review_state check (
    (status <> 'submitted' or (submitted_at is not null and reviewed_at is null and reviewed_by is null and published_at is null))
    and (status <> 'needs_changes' or (reviewed_at is not null and reviewed_by is not null and char_length(trim(moderation_note)) between 5 and 1000))
    and (status <> 'published' or (submitted_at is not null and reviewed_at is not null and reviewed_by is not null and published_at is not null))
    and char_length(moderation_note) <= 1000
  );

drop policy if exists education_teacher_lessons_owner_update on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_owner_update
  on idea_app.education_teacher_lessons for update to authenticated
  using (teacher_user_id=(select auth.uid()) and status in ('draft','needs_changes'))
  with check (
    teacher_user_id=(select auth.uid())
    and status in ('draft','needs_changes','submitted','archived')
    and exists (
      select 1 from idea_app.education_profiles p
      where p.user_id=(select auth.uid()) and p.role='teacher' and subject_slug=any(p.subjects)
    )
    and exists (
      select 1 from idea_app.education_subjects s
      join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
      where s.slug=subject_slug and s.is_active=true
    )
  );

drop policy if exists education_teacher_lessons_moderator_read on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_moderator_read
  on idea_app.education_teacher_lessons for select to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ));

drop policy if exists education_teacher_lessons_moderator_update on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_moderator_update
  on idea_app.education_teacher_lessons for update to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ))
  with check (exists (
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ));

-- A teacher may submit or archive their own editable lesson, but cannot approve or publish it.
create or replace function idea_private.guard_education_teacher_lesson_review_state()
returns trigger
language plpgsql
security invoker
set search_path=''
as $function$
declare v_actor uuid:=auth.uid(); v_is_moderator boolean;
begin
  if new.status is not distinct from old.status then
    if new.submitted_at is distinct from old.submitted_at
      or new.reviewed_at is distinct from old.reviewed_at
      or new.reviewed_by is distinct from old.reviewed_by
      or new.published_at is distinct from old.published_at
      or new.moderation_note is distinct from old.moderation_note then
      raise exception using errcode='42501',message='Moderation fields are server-managed';
    end if;
    return new;
  end if;
  if current_user in ('postgres','supabase_admin','service_role') then return new; end if;
  if v_actor is null then raise exception using errcode='42501',message='Authentication required'; end if;

  select exists(
    select 1 from public.user_roles ur
    where ur.user_id=v_actor and ur.role in ('admin','moderator')
  ) into v_is_moderator;

  if v_is_moderator then
    if old.status <> 'submitted' or new.status not in ('published','needs_changes')
      or new.reviewed_by is distinct from v_actor or new.reviewed_at is null then
      raise exception using errcode='42501',message='Invalid moderator lesson transition';
    end if;
    if new.status='published' and new.published_at is null then
      raise exception using errcode='22023',message='Published lesson requires publication timestamp';
    end if;
    if new.status='needs_changes' and char_length(trim(new.moderation_note)) not between 5 and 1000 then
      raise exception using errcode='22023',message='Moderator feedback is required';
    end if;
    return new;
  end if;

  if old.teacher_user_id <> v_actor or old.status not in ('draft','needs_changes')
    or new.status not in ('draft','submitted','archived') then
    raise exception using errcode='42501',message='Teacher cannot make this lesson status transition';
  end if;
  if new.status='submitted' then
    if new.submitted_at is null or new.reviewed_at is not null
      or new.reviewed_by is not null or new.published_at is not null
      or new.moderation_note <> '' then
      raise exception using errcode='22023',message='Invalid lesson submission state';
    end if;
  elsif new.submitted_at is distinct from old.submitted_at
    or new.reviewed_at is distinct from old.reviewed_at
    or new.reviewed_by is distinct from old.reviewed_by
    or new.published_at is distinct from old.published_at
    or new.moderation_note is distinct from old.moderation_note then
    raise exception using errcode='42501',message='Teacher cannot change moderation fields';
  end if;
  return new;
end;
$function$;

revoke all on function idea_private.guard_education_teacher_lesson_review_state() from public,anon,authenticated;
drop trigger if exists guard_education_teacher_lesson_review_state on idea_app.education_teacher_lessons;
create trigger guard_education_teacher_lesson_review_state
before update on idea_app.education_teacher_lessons
for each row execute function idea_private.guard_education_teacher_lesson_review_state();

-- SECURITY INVOKER RPCs preserve table grants and RLS.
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
   'status',l.status,'moderation_note',l.moderation_note,
   'submitted_at',l.submitted_at,'reviewed_at',l.reviewed_at,'published_at',l.published_at,
   'created_at',l.created_at,'updated_at',l.updated_at
 ) order by l.updated_at desc),'[]'::jsonb)
 into v_lessons from idea_app.education_teacher_lessons l
 where l.teacher_user_id=v_user_id;
 return v_lessons;
end;
$function$;

create or replace function public.idea_lab_save_my_education_teacher_lesson(
 p_lesson_id uuid,p_title text,p_subject_slug text,p_summary text,p_description text,
 p_level text,p_format text,p_delivery text,p_duration_minutes integer,p_capacity integer
)
returns jsonb
language plpgsql volatile security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_lesson jsonb;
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
    'capacity',capacity,'status',status,'moderation_note',moderation_note
   ) into v_lesson;
 else
   update idea_app.education_teacher_lessons set
    title=trim(p_title),subject_slug=p_subject_slug,summary=trim(p_summary),description=trim(p_description),
    level=p_level,lesson_format=p_format,delivery=p_delivery,duration_minutes=p_duration_minutes,
    capacity=p_capacity,status='draft',updated_at=now()
   where id=p_lesson_id and teacher_user_id=v_user_id and status in ('draft','needs_changes')
   returning jsonb_build_object(
    'id',id,'title',title,'subject_slug',subject_slug,'summary',summary,'description',description,
    'level',level,'format',lesson_format,'delivery',delivery,'duration_minutes',duration_minutes,
    'capacity',capacity,'status',status,'moderation_note',moderation_note
   ) into v_lesson;
   if v_lesson is null then raise exception using errcode='P0002',message='Lesson not found or not editable'; end if;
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
 where id=p_lesson_id and teacher_user_id=v_user_id and status in ('draft','needs_changes');
 get diagnostics v_count=row_count;
 if v_count=0 then raise exception using errcode='P0002',message='Editable lesson not found'; end if;
 return true;
end;
$function$;

create or replace function public.idea_lab_submit_my_education_teacher_lesson(p_lesson_id uuid)
returns boolean
language plpgsql volatile security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_count integer;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 update idea_app.education_teacher_lessons
 set status='submitted',submitted_at=now(),reviewed_at=null,reviewed_by=null,
     published_at=null,moderation_note='',updated_at=now()
 where id=p_lesson_id and teacher_user_id=v_user_id and status in ('draft','needs_changes');
 get diagnostics v_count=row_count;
 if v_count=0 then raise exception using errcode='P0002',message='Editable lesson not found'; end if;
 return true;
end;
$function$;

create or replace function public.idea_lab_is_education_moderator()
returns boolean
language sql stable security invoker set search_path=''
as $function$
 select exists(select 1 from public.user_roles ur
  where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator'));
$function$;

create or replace function public.idea_lab_list_pending_education_teacher_lessons()
returns table(
 lesson_id uuid,teacher_user_id uuid,title text,subject_slug text,summary text,
 description text,level text,lesson_format text,delivery text,duration_minutes integer,
 capacity integer,submitted_at timestamptz
)
language sql stable security invoker set search_path=''
as $function$
 select l.id,l.teacher_user_id,l.title,l.subject_slug,l.summary,l.description,l.level,
  l.lesson_format,l.delivery,l.duration_minutes,l.capacity,l.submitted_at
 from idea_app.education_teacher_lessons l
 where l.status='submitted'
   and exists(select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator'))
 order by l.submitted_at asc limit 100;
$function$;

create or replace function public.idea_lab_review_education_teacher_lesson(
 p_lesson_id uuid,p_approve boolean,p_note text default ''
)
returns boolean
language plpgsql volatile security invoker set search_path=''
as $function$
declare v_count integer; v_note text:=trim(coalesce(p_note,''));
begin
 if auth.uid() is null or not exists(
  select 1 from public.user_roles ur
  where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
 ) then raise exception using errcode='42501',message='Moderator access required'; end if;
 if p_approve is null then raise exception using errcode='22023',message='Review decision required'; end if;
 if not p_approve and char_length(v_note) not between 5 and 1000 then
  raise exception using errcode='22023',message='Rejection feedback must be 5 to 1000 characters';
 end if;
 update idea_app.education_teacher_lessons
 set status=case when p_approve then 'published' else 'needs_changes' end,
     reviewed_at=now(),reviewed_by=(select auth.uid()),
     published_at=case when p_approve then now() else null end,
     moderation_note=case when p_approve then '' else v_note end,
     updated_at=now()
 where id=p_lesson_id and status='submitted';
 get diagnostics v_count=row_count;
 return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_lesson(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_is_education_moderator() from public,anon,authenticated;
revoke all on function public.idea_lab_list_pending_education_teacher_lessons() from public,anon,authenticated;
revoke all on function public.idea_lab_review_education_teacher_lesson(uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_lesson(uuid) to authenticated;
grant execute on function public.idea_lab_is_education_moderator() to authenticated;
grant execute on function public.idea_lab_list_pending_education_teacher_lessons() to authenticated;
grant execute on function public.idea_lab_review_education_teacher_lesson(uuid,boolean,text) to authenticated;

grant update (submitted_at,reviewed_at,reviewed_by,published_at,moderation_note)
 on idea_app.education_teacher_lessons to authenticated;
revoke insert (status) on idea_app.education_teacher_lessons from authenticated;

comment on table idea_app.education_teacher_lessons is
 'Teacher-owned lesson records. Drafts remain private; submitted lessons require admin/moderator review before publication.';

commit;
