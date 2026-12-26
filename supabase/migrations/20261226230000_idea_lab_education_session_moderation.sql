-- IDEA LAB Education: moderator review for scheduled live sessions.
-- Moderators use the same trusted public.user_roles source as lesson moderation.
begin;

create or replace function idea_app.guard_education_session()
returns trigger
language plpgsql
set search_path = pg_catalog, idea_app
as $$
declare
  v_name text;
  v_verification text;
  v_pilot boolean := coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'education_teacher_pilot') = 'true',
    false
  );
  v_is_moderator boolean := false;
begin
  -- Trusted server-side operations may write without an end-user JWT.
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.teacher_id <> (select auth.uid()) then
      raise exception 'A teacher can create only their own session';
    end if;

    select p.display_name
      into v_name
      from idea_app.education_profiles p
     where p.user_id = (select auth.uid())
       and p.role = 'teacher';

    if not found then
      raise exception 'An education teacher profile is required';
    end if;

    new.teacher_display_name := v_name;
    new.status := 'draft';
    return new;
  end if;

  if new.teacher_id <> old.teacher_id
     or new.teacher_display_name <> old.teacher_display_name then
    raise exception 'Session ownership and teacher identity cannot be changed';
  end if;

  -- The owner may continue editing their own draft without changing its state.
  if new.status is not distinct from old.status and old.status = 'draft'
     and old.teacher_id = (select auth.uid()) then
    new.updated_at := now();
    return new;
  end if;

  -- Teacher submission: draft -> pending_review only.
  if old.status = 'draft' and new.status = 'pending_review' then
    if old.teacher_id <> (select auth.uid()) then
      raise exception 'Teachers may submit only their own sessions';
    end if;

    select p.teacher_verification_status
      into v_verification
      from idea_app.education_profiles p
     where p.user_id = (select auth.uid())
       and p.role = 'teacher';

    if v_verification is distinct from 'verified' and not v_pilot then
      raise exception 'Teacher verification or trusted pilot access is required before submitting a session';
    end if;

    new.updated_at := now();
    return new;
  end if;

  -- Moderator review: pending_review -> published/rejected only.
  if old.status = 'pending_review' and new.status in ('published', 'rejected') then
    select exists (
      select 1
        from public.user_roles ur
       where ur.user_id = (select auth.uid())
         and ur.role in ('admin', 'moderator')
    ) into v_is_moderator;

    if not v_is_moderator or old.teacher_id = (select auth.uid()) then
      raise exception 'Trusted moderator access is required to review another teacher session';
    end if;

    if new.title is distinct from old.title
       or new.subject is distinct from old.subject
       or new.description is distinct from old.description
       or new.session_type is distinct from old.session_type
       or new.starts_at is distinct from old.starts_at
       or new.duration_minutes is distinct from old.duration_minutes
       or new.timezone is distinct from old.timezone
       or new.max_students is distinct from old.max_students then
      raise exception 'Moderators may change session status only';
    end if;

    new.updated_at := now();
    return new;
  end if;

  raise exception 'Invalid education session status transition';
end;
$$;

drop policy if exists education_sessions_moderator_review_select on idea_app.education_sessions;
create policy education_sessions_moderator_review_select
  on idea_app.education_sessions
  for select to authenticated
  using (
    status = 'pending_review'
    and teacher_id <> (select auth.uid())
    and exists (
      select 1 from public.user_roles ur
       where ur.user_id = (select auth.uid())
         and ur.role in ('admin', 'moderator')
    )
  );

drop policy if exists education_sessions_moderator_review_update on idea_app.education_sessions;
create policy education_sessions_moderator_review_update
  on idea_app.education_sessions
  for update to authenticated
  using (
    status = 'pending_review'
    and teacher_id <> (select auth.uid())
    and exists (
      select 1 from public.user_roles ur
       where ur.user_id = (select auth.uid())
         and ur.role in ('admin', 'moderator')
    )
  )
  with check (
    status in ('published', 'rejected')
    and exists (
      select 1 from public.user_roles ur
       where ur.user_id = (select auth.uid())
         and ur.role in ('admin', 'moderator')
    )
  );

create or replace function public.idea_lab_is_education_session_moderator()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $function$
  select exists (
    select 1 from public.user_roles ur
     where ur.user_id = (select auth.uid())
       and ur.role in ('admin', 'moderator')
  );
$function$;

revoke all on function public.idea_lab_is_education_session_moderator() from public, anon, authenticated;
grant execute on function public.idea_lab_is_education_session_moderator() to authenticated;

comment on function idea_app.guard_education_session() is
  'Teachers submit only their own draft sessions; verified teachers or trusted pilot accounts may submit. Trusted admin/moderator roles may publish or reject another teacher pending session without changing its content.';
comment on table idea_app.education_sessions is
  'Individual and group Education sessions. Teacher drafts require moderator review; only trusted moderators can publish or reject another teacher session.';

commit;
