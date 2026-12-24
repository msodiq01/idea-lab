-- IDEA LAB Education: automatically publish validated teacher lessons.
-- Human moderation remains available for legacy submitted records and exceptional cases.
begin;

alter table idea_app.education_teacher_lessons
  drop constraint if exists education_teacher_lessons_review_state;

alter table idea_app.education_teacher_lessons
  add constraint education_teacher_lessons_review_state check (
    (status <> 'submitted' or (
      submitted_at is not null and reviewed_at is null and reviewed_by is null and published_at is null
    ))
    and (status <> 'needs_changes' or (
      reviewed_at is not null and reviewed_by is not null
      and char_length(trim(moderation_note)) between 5 and 1000
    ))
    and (status <> 'published' or (
      submitted_at is not null and published_at is not null
      and (
        (reviewed_at is null and reviewed_by is null)
        or (reviewed_at is not null and reviewed_by is not null)
      )
    ))
    and char_length(moderation_note) <= 1000
  );

-- The existing BEFORE UPDATE guard remains SECURITY INVOKER. A transaction-local
-- capability is set only inside this authenticated RPC, then checked by that guard.
create or replace function idea_private.guard_education_teacher_lesson_review_state()
returns trigger
language plpgsql
security invoker
set search_path=''
as $function$
declare
  v_actor uuid:=auth.uid();
  v_is_moderator boolean;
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

  if old.teacher_user_id=v_actor
    and old.status in ('draft','needs_changes')
    and new.status='published'
    and current_setting('idea_lab.auto_publish',true)='on' then
    if new.submitted_at is null or new.published_at is null
      or new.reviewed_at is not null or new.reviewed_by is not null
      or new.moderation_note<>'' then
      raise exception using errcode='22023',message='Invalid automatic publication state';
    end if;
    return new;
  end if;

  if old.teacher_user_id=v_actor and old.status='submitted' and new.status='draft' then
    if new.submitted_at is not null or new.reviewed_at is not null
      or new.reviewed_by is not null or new.published_at is not null
      or new.moderation_note<>'' then
      raise exception using errcode='22023',message='Invalid withdrawn lesson state';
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

create or replace function public.idea_lab_submit_my_education_teacher_lesson(p_lesson_id uuid)
returns boolean
language plpgsql
volatile
security invoker
set search_path=''
as $function$
declare
  v_user_id uuid:=auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;

  -- This capability exists only for this transaction and this RPC call.
  perform set_config('idea_lab.auto_publish','on',true);

  update idea_app.education_teacher_lessons
  set status='published',
      submitted_at=now(),
      reviewed_at=null,
      reviewed_by=null,
      published_at=now(),
      moderation_note='',
      updated_at=now()
  where id=p_lesson_id
    and teacher_user_id=v_user_id
    and status in ('draft','needs_changes');

  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Editable lesson not found';
  end if;
  return true;
end;
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_lesson(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_lesson(uuid) to authenticated;

-- Permit the automatic publication transition at the RLS boundary. The trigger
-- still requires the transaction-local RPC capability and validates ownership.
alter policy education_teacher_lessons_owner_update
  on idea_app.education_teacher_lessons
  using (
    teacher_user_id=(select auth.uid())
    and status in ('draft','needs_changes','submitted')
  )
  with check (
    teacher_user_id=(select auth.uid())
    and status in ('draft','needs_changes','submitted','published','archived')
    and exists (
      select 1 from idea_app.education_profiles p
      where p.user_id=(select auth.uid())
        and p.role='teacher'
        and idea_app.education_teacher_lessons.subject_slug=any(p.subjects)
    )
    and exists (
      select 1
      from idea_app.education_subjects s
      join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
      where s.slug=idea_app.education_teacher_lessons.subject_slug and s.is_active=true
    )
  );

-- SECURITY INVOKER RPCs need narrowly scoped table privileges. RLS remains the
-- row-level boundary; the trigger protects all server-managed moderation fields.
grant insert (
  teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
  delivery,duration_minutes,capacity
) on idea_app.education_teacher_lessons to authenticated;
grant update (
  title,subject_slug,summary,description,level,lesson_format,delivery,
  duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,
  published_at,moderation_note,updated_at
) on idea_app.education_teacher_lessons to authenticated;

comment on function public.idea_lab_submit_my_education_teacher_lesson(uuid) is
  'Validates ownership and automatically publishes the caller own editable lesson; no human moderator is required for normal publication.';

commit;
