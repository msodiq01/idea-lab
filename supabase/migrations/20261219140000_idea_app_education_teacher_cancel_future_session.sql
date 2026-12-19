create policy education_sessions_teacher_cancel_future_published
on idea_app.education_sessions
for update
to authenticated
using (
  teacher_id = (select auth.uid())
  and status = 'published'
  and starts_at > now()
)
with check (
  teacher_id = (select auth.uid())
  and status = 'cancelled'
);

create or replace function idea_app.guard_education_session()
returns trigger
language plpgsql
set search_path to 'pg_catalog', 'idea_app'
as $function$
declare
  v_name text;
  v_verification text;
begin
  if (select auth.uid()) is null then return new; end if;

  if tg_op = 'INSERT' then
    if new.starts_at <= now() then raise exception 'A lesson must be scheduled for a future time'; end if;
    if new.teacher_id <> (select auth.uid()) then raise exception 'A teacher can create only their own session'; end if;
    select p.display_name, p.teacher_verification_status into v_name, v_verification
      from idea_app.education_profiles p where p.user_id = (select auth.uid()) and p.role = 'teacher';
    if not found then raise exception 'An education teacher profile is required'; end if;
    new.teacher_display_name := v_name; new.status := 'draft'; return new;
  end if;

  if new.id is distinct from old.id
     or new.created_at is distinct from old.created_at
     or new.teacher_id is distinct from old.teacher_id
     or new.teacher_display_name is distinct from old.teacher_display_name then
    raise exception 'Session identity and ownership fields cannot be changed';
  end if;

  if coalesce(auth.jwt() -> 'app_metadata' ->> 'education_moderator', 'false') = 'true'
     and old.status = 'pending_review' then
    if new.status not in ('published', 'rejected') then raise exception 'Moderators may publish or reject sessions awaiting review only'; end if;
    if new.title is distinct from old.title or new.subject is distinct from old.subject
       or new.description is distinct from old.description or new.session_type is distinct from old.session_type
       or new.starts_at is distinct from old.starts_at or new.duration_minutes is distinct from old.duration_minutes
       or new.timezone is distinct from old.timezone or new.max_students is distinct from old.max_students then
      raise exception 'Moderators may change moderation status only';
    end if;
    if new.status = 'published' and new.starts_at <= now() then raise exception 'A past session cannot be published'; end if;
    new.updated_at := now(); return new;
  end if;

  if old.status = 'published' and new.status = 'cancelled' and old.teacher_id = (select auth.uid()) then
    if old.starts_at <= now() then raise exception 'Only a future session can be cancelled'; end if;
    if new.title is distinct from old.title or new.subject is distinct from old.subject
       or new.description is distinct from old.description or new.session_type is distinct from old.session_type
       or new.starts_at is distinct from old.starts_at or new.duration_minutes is distinct from old.duration_minutes
       or new.timezone is distinct from old.timezone or new.max_students is distinct from old.max_students then
      raise exception 'Teachers may only cancel a session, not alter its details';
    end if;
    new.updated_at := now(); return new;
  end if;

  if old.status = 'published' and new.status = 'completed' and old.teacher_id = (select auth.uid()) then
    if new.title is distinct from old.title or new.subject is distinct from old.subject
       or new.description is distinct from old.description or new.session_type is distinct from old.session_type
       or new.starts_at is distinct from old.starts_at or new.duration_minutes is distinct from old.duration_minutes
       or new.timezone is distinct from old.timezone or new.max_students is distinct from old.max_students then
      raise exception 'Teachers may only finish a session, not alter its details';
    end if;
    new.updated_at := now(); return new;
  end if;

  if new.starts_at <= now() then raise exception 'A lesson must be scheduled for a future time'; end if;
  if new.status is distinct from old.status then
    if old.status <> 'draft' or new.status <> 'pending_review' then raise exception 'Teachers may submit a draft for review only'; end if;
    select p.teacher_verification_status into v_verification
      from idea_app.education_profiles p where p.user_id = (select auth.uid()) and p.role = 'teacher';
    if v_verification is distinct from 'verified' then raise exception 'Teacher verification is required before submitting a session'; end if;
  end if;
  new.updated_at := now(); return new;
end;
$function$;