-- IDEA LAB Education: individual and group live-session scheduling
-- Additive migration. Repository draft only; do not apply to production without review.
begin;

create table if not exists idea_app.education_sessions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  teacher_display_name text not null default '',
  title text not null,
  subject text not null,
  description text not null default '',
  session_type text not null,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60,
  timezone text not null default 'Asia/Tashkent',
  max_students integer not null default 1,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_sessions_title_length
    check (char_length(trim(title)) between 3 and 140),
  constraint education_sessions_subject_length
    check (char_length(trim(subject)) between 2 and 100),
  constraint education_sessions_description_length
    check (char_length(description) <= 1500),
  constraint education_sessions_type
    check (session_type in ('individual', 'group')),
  constraint education_sessions_duration
    check (duration_minutes between 20 and 240),
  constraint education_sessions_timezone
    check (char_length(trim(timezone)) between 1 and 64),
  constraint education_sessions_capacity
    check (max_students between 1 and 30),
  constraint education_sessions_individual_capacity
    check (session_type <> 'individual' or max_students = 1),
  constraint education_sessions_status
    check (status in ('draft', 'pending_review', 'published', 'rejected', 'cancelled', 'completed'))
);

create index if not exists education_sessions_public_schedule_idx
  on idea_app.education_sessions (starts_at)
  where status = 'published';
create index if not exists education_sessions_teacher_schedule_idx
  on idea_app.education_sessions (teacher_id, starts_at desc);

create or replace function idea_app.guard_education_session()
returns trigger
language plpgsql
set search_path = pg_catalog, idea_app
as $$
declare
  v_name text;
  v_verification text;
begin
  -- Trusted server-side moderation may write with no end-user JWT.
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.starts_at <= now() then
      raise exception 'A lesson must be scheduled for a future time';
    end if;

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

  -- Moderators are assigned only through trusted auth.users.app_metadata.
  -- user_metadata is intentionally not consulted because users can edit it.
  if coalesce(auth.jwt() -> 'app_metadata' ->> 'education_moderator', 'false') = 'true'
     and old.status = 'pending_review' then
    if new.status not in ('published', 'rejected') then
      raise exception 'Moderators may publish or reject sessions awaiting review only';
    end if;
    if new.title is distinct from old.title
       or new.subject is distinct from old.subject
       or new.description is distinct from old.description
       or new.session_type is distinct from old.session_type
       or new.starts_at is distinct from old.starts_at
       or new.duration_minutes is distinct from old.duration_minutes
       or new.timezone is distinct from old.timezone
       or new.max_students is distinct from old.max_students then
      raise exception 'Moderators may change moderation status only';
    end if;
    if new.status = 'published' and new.starts_at <= now() then
      raise exception 'A past session cannot be published';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if new.starts_at <= now() then
    raise exception 'A lesson must be scheduled for a future time';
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

    if v_verification is distinct from 'verified' then
      raise exception 'Teacher verification is required before submitting a session';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function idea_app.guard_education_session() from public, anon, authenticated;

drop trigger if exists education_sessions_guard on idea_app.education_sessions;
create trigger education_sessions_guard
before insert or update on idea_app.education_sessions
for each row execute function idea_app.guard_education_session();

alter table idea_app.education_sessions enable row level security;

drop policy if exists education_sessions_public_published on idea_app.education_sessions;
create policy education_sessions_public_published
  on idea_app.education_sessions
  for select to anon, authenticated
  using (status = 'published');

drop policy if exists education_sessions_moderator_queue on idea_app.education_sessions;
create policy education_sessions_moderator_queue
  on idea_app.education_sessions
  for select to authenticated
  using (
    status = 'pending_review'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'education_moderator', 'false') = 'true'
  );

drop policy if exists education_sessions_moderator_review on idea_app.education_sessions;
create policy education_sessions_moderator_review
  on idea_app.education_sessions
  for update to authenticated
  using (
    status = 'pending_review'
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'education_moderator', 'false') = 'true'
  )
  with check (
    status in ('published', 'rejected')
    and coalesce(auth.jwt() -> 'app_metadata' ->> 'education_moderator', 'false') = 'true'
  );

drop policy if exists education_sessions_teacher_select on idea_app.education_sessions;
create policy education_sessions_teacher_select
  on idea_app.education_sessions
  for select to authenticated
  using (teacher_id = (select auth.uid()));

drop policy if exists education_sessions_teacher_insert on idea_app.education_sessions;
create policy education_sessions_teacher_insert
  on idea_app.education_sessions
  for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and status = 'draft'
    and exists (
      select 1 from idea_app.education_profiles p
       where p.user_id = (select auth.uid()) and p.role = 'teacher'
    )
  );

drop policy if exists education_sessions_teacher_update_draft on idea_app.education_sessions;
create policy education_sessions_teacher_update_draft
  on idea_app.education_sessions
  for update to authenticated
  using (teacher_id = (select auth.uid()) and status = 'draft')
  with check (teacher_id = (select auth.uid()) and status in ('draft', 'pending_review'));

drop policy if exists education_sessions_teacher_delete_draft on idea_app.education_sessions;
create policy education_sessions_teacher_delete_draft
  on idea_app.education_sessions
  for delete to authenticated
  using (teacher_id = (select auth.uid()) and status = 'draft');

create table if not exists idea_app.education_session_enrollments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null
    references idea_app.education_sessions(id) on delete cascade,
  student_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  student_display_name text not null default '',
  note text not null default '',
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_session_enrollments_note_length
    check (char_length(note) <= 500),
  constraint education_session_enrollments_status
    check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  constraint education_session_enrollments_unique
    unique (session_id, student_id)
);

create index if not exists education_session_enrollments_session_idx
  on idea_app.education_session_enrollments (session_id, status, created_at);
create index if not exists education_session_enrollments_student_idx
  on idea_app.education_session_enrollments (student_id, created_at desc);

-- The trigger uses a fixed search_path and exposes no callable RPC.
-- It serializes seat allocation so simultaneous requests cannot overbook a session.
create or replace function idea_app.guard_education_session_enrollment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, idea_app
as $$
declare
  v_teacher_id uuid;
  v_capacity integer;
  v_session_status text;
  v_starts_at timestamptz;
  v_name text;
  v_occupied integer;
begin
  if (select auth.uid()) is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.student_id <> (select auth.uid()) then
      raise exception 'Students may enroll only themselves';
    end if;

    select s.teacher_id, s.max_students, s.status, s.starts_at
      into v_teacher_id, v_capacity, v_session_status, v_starts_at
      from idea_app.education_sessions s
     where s.id = new.session_id
     for update;

    if not found or v_session_status <> 'published' then
      raise exception 'This session is not open for enrollment';
    end if;
    if v_starts_at <= now() then
      raise exception 'Enrollment is closed because this lesson has started';
    end if;
    if v_teacher_id = new.student_id then
      raise exception 'A teacher cannot enroll in their own session';
    end if;

    select p.display_name
      into v_name
      from idea_app.education_profiles p
     where p.user_id = new.student_id and p.role = 'student';
    if not found then
      raise exception 'A learner profile is required to enroll';
    end if;

    select count(*)::integer
      into v_occupied
      from idea_app.education_session_enrollments e
     where e.session_id = new.session_id
       and e.status in ('pending', 'confirmed');

    if v_occupied >= v_capacity then
      raise exception 'This session has no remaining places';
    end if;

    new.student_display_name := v_name;
    new.status := 'pending';
    return new;
  end if;

  if new.session_id <> old.session_id
     or new.student_id <> old.student_id
     or new.student_display_name <> old.student_display_name
     or new.note <> old.note then
    raise exception 'Enrollment identity and request details cannot be changed';
  end if;

  select s.teacher_id, s.max_students
    into v_teacher_id, v_capacity
    from idea_app.education_sessions s
   where s.id = old.session_id
   for update;

  if v_teacher_id <> (select auth.uid())
     or old.status <> 'pending'
     or new.status not in ('confirmed', 'rejected') then
    raise exception 'Only the session teacher may review a pending enrollment';
  end if;

  if new.status = 'confirmed' then
    select count(*)::integer
      into v_occupied
      from idea_app.education_session_enrollments e
     where e.session_id = old.session_id
       and e.id <> old.id
       and e.status in ('pending', 'confirmed');
    if v_occupied >= v_capacity then
      raise exception 'This session has no remaining places';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

revoke all on function idea_app.guard_education_session_enrollment() from public, anon, authenticated;

drop trigger if exists education_session_enrollments_guard
  on idea_app.education_session_enrollments;
create trigger education_session_enrollments_guard
before insert or update on idea_app.education_session_enrollments
for each row execute function idea_app.guard_education_session_enrollment();

alter table idea_app.education_session_enrollments enable row level security;

-- Let a learner continue reading only the session they enrolled in, even if
-- the session later moves from published to completed/cancelled. This returns
-- a boolean only and reveals no enrollment or profile data.
create or replace function idea_app.is_education_session_enrolled(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, idea_app
as $$
  select exists (
    select 1
      from idea_app.education_session_enrollments e
     where e.session_id = p_session_id
       and e.student_id = (select auth.uid())
  );
$$;
revoke all on function idea_app.is_education_session_enrolled(uuid) from public;
grant execute on function idea_app.is_education_session_enrolled(uuid) to anon, authenticated;

drop policy if exists education_sessions_enrolled_student_select on idea_app.education_sessions;
create policy education_sessions_enrolled_student_select
  on idea_app.education_sessions
  for select to authenticated
  using ((select idea_app.is_education_session_enrolled(id)));

drop policy if exists education_session_enrollments_participant_select
  on idea_app.education_session_enrollments;
create policy education_session_enrollments_participant_select
  on idea_app.education_session_enrollments
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or exists (
      select 1 from idea_app.education_sessions s
       where s.id = session_id and s.teacher_id = (select auth.uid())
    )
  );

drop policy if exists education_session_enrollments_student_insert
  on idea_app.education_session_enrollments;
create policy education_session_enrollments_student_insert
  on idea_app.education_session_enrollments
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1 from idea_app.education_profiles p
       where p.user_id = (select auth.uid()) and p.role = 'student'
    )
  );

drop policy if exists education_session_enrollments_teacher_review
  on idea_app.education_session_enrollments;
create policy education_session_enrollments_teacher_review
  on idea_app.education_session_enrollments
  for update to authenticated
  using (
    status = 'pending'
    and exists (
      select 1 from idea_app.education_sessions s
       where s.id = session_id and s.teacher_id = (select auth.uid())
    )
  )
  with check (
    status in ('confirmed', 'rejected')
    and exists (
      select 1 from idea_app.education_sessions s
       where s.id = session_id and s.teacher_id = (select auth.uid())
    )
  );

drop policy if exists education_session_enrollments_student_cancel
  on idea_app.education_session_enrollments;
create policy education_session_enrollments_student_cancel
  on idea_app.education_session_enrollments
  for delete to authenticated
  using (student_id = (select auth.uid()) and status = 'pending');

revoke all on table idea_app.education_sessions from public, anon, authenticated;
revoke all on table idea_app.education_session_enrollments from public, anon, authenticated;

grant usage on schema idea_app to anon, authenticated;

grant select (
  id, teacher_id, teacher_display_name, title, subject, description,
  session_type, starts_at, duration_minutes, timezone, max_students,
  status, created_at, updated_at
) on idea_app.education_sessions to anon, authenticated;
grant insert (
  title, subject, description, session_type, starts_at,
  duration_minutes, timezone, max_students
) on idea_app.education_sessions to authenticated;
grant update (
  title, subject, description, session_type, starts_at,
  duration_minutes, timezone, max_students, status
) on idea_app.education_sessions to authenticated;
grant delete on idea_app.education_sessions to authenticated;
-- Status updates are granted at column level; RLS + the trigger restrict
-- them to verified teachers submitting drafts and trusted moderators reviewing.


grant select (
  id, session_id, student_id, student_display_name, note, status, created_at, updated_at
) on idea_app.education_session_enrollments to authenticated;
grant insert (session_id, note)
  on idea_app.education_session_enrollments to authenticated;
grant update (status)
  on idea_app.education_session_enrollments to authenticated;
grant delete on idea_app.education_session_enrollments to authenticated;

comment on table idea_app.education_sessions is
  'Individual and group education sessions. Verified teachers submit drafts for review; only trusted education moderators may publish or reject pending sessions. Moderator claim: auth.users.app_metadata.education_moderator=true.';
comment on table idea_app.education_session_enrollments is
  'Private enrollment requests. Only the student and the session owner can read each enrollment; no contact details are stored or exposed.';

commit;
