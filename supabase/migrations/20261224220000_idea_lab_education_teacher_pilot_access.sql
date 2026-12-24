-- IDEA LAB Education: limited teacher pilot access without legal identity verification.
-- The pilot flag is a trusted Supabase Auth app_metadata claim, never user_metadata.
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
begin
  -- Trusted server-side moderation may write with no end-user JWT.
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.teacher_id <> (select auth.uid()) then
      raise exception 'A teacher can create only their own session';
    end if;

    select p.display_name, p.teacher_verification_status
      into v_name, v_verification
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

  if new.status is distinct from old.status then
    if old.status <> 'draft' or new.status <> 'pending_review' then
      raise exception 'Teachers may submit a draft for review only';
    end if;

    select p.teacher_verification_status
      into v_verification
      from idea_app.education_profiles p
     where p.user_id = (select auth.uid())
       and p.role = 'teacher';

    if v_verification is distinct from 'verified' and not v_pilot then
      raise exception 'Teacher verification or trusted pilot access is required before submitting a session';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

-- Pilot sessions are visible only to signed-in Education users during this stage.
-- Enrolled learners still need teacher confirmation before they can join a live room.
drop policy if exists education_sessions_public_published on idea_app.education_sessions;
drop policy if exists education_sessions_authenticated_published on idea_app.education_sessions;
create policy education_sessions_authenticated_published
  on idea_app.education_sessions
  for select to authenticated
  using (status = 'published');

revoke select (
  id, teacher_id, teacher_display_name, title, subject, description,
  session_type, starts_at, duration_minutes, timezone, max_students,
  status, created_at, updated_at
) on idea_app.education_sessions from anon;

comment on function idea_app.guard_education_session() is
  'Allows draft submission by verified teachers or accounts with trusted app_metadata.education_teacher_pilot=true. Does not grant legal identity verification or public teacher-profile publication.';
comment on table idea_app.education_sessions is
  'Education sessions. During the pilot, published sessions are visible only to authenticated Education users; live-room entry requires a confirmed enrollment.';

commit;
