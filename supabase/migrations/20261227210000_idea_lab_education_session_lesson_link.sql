-- IDEA LAB Education: link a scheduled live session to an existing published teacher lesson.
-- This migration is repository-only until the full PR dependency stack is approved and deployed.
begin;

alter table idea_app.education_sessions
  add column if not exists lesson_id uuid;

-- PostgreSQL requires a unique key matching the complete composite FK target.
create unique index if not exists education_teacher_lessons_id_teacher_uidx
  on idea_app.education_teacher_lessons (id, teacher_user_id);

create index if not exists education_sessions_lesson_id_idx
  on idea_app.education_sessions (lesson_id)
  where lesson_id is not null;

do $migration$
begin
  if not exists (
    select 1
      from pg_catalog.pg_constraint
     where conname = 'education_sessions_lesson_teacher_fk'
       and conrelid = 'idea_app.education_sessions'::regclass
  ) then
    alter table idea_app.education_sessions
      add constraint education_sessions_lesson_teacher_fk
      foreign key (lesson_id, teacher_id)
      references idea_app.education_teacher_lessons (id, teacher_user_id)
      on delete restrict;
  end if;
end;
$migration$;

create or replace function idea_app.guard_education_session_lesson_link()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_lesson record;
begin
  if new.lesson_id is null then
    return new;
  end if;

  select l.lesson_format, l.duration_minutes, l.capacity, l.status, l.published_at
    into v_lesson
    from idea_app.education_teacher_lessons l
   where l.id = new.lesson_id
     and l.teacher_user_id = new.teacher_id;

  if not found then
    raise exception 'Selected lesson does not belong to this teacher';
  end if;
  if v_lesson.status <> 'published' or v_lesson.published_at is null then
    raise exception 'Only a published teacher lesson can be linked to a live session';
  end if;
  if new.duration_minutes <> v_lesson.duration_minutes then
    raise exception 'Live session duration must match the linked lesson duration';
  end if;

  if v_lesson.lesson_format = 'individual' then
    if new.session_type <> 'individual' or new.max_students <> 1 then
      raise exception 'An individual lesson must create a one-to-one live session';
    end if;
  elsif v_lesson.lesson_format = 'group' then
    if new.session_type <> 'group'
       or new.max_students < 2
       or new.max_students > v_lesson.capacity then
      raise exception 'Group session capacity must fit the linked lesson capacity';
    end if;
  else
    raise exception 'Open lessons cannot be linked to a scheduled live session';
  end if;

  return new;
end;
$function$;

revoke all on function idea_app.guard_education_session_lesson_link() from public, anon, authenticated;
drop trigger if exists education_sessions_lesson_link_guard on idea_app.education_sessions;
create trigger education_sessions_lesson_link_guard
before insert or update on idea_app.education_sessions
for each row execute function idea_app.guard_education_session_lesson_link();

grant select (lesson_id) on idea_app.education_sessions to authenticated;
grant insert (lesson_id) on idea_app.education_sessions to authenticated;
grant update (lesson_id) on idea_app.education_sessions to authenticated;

comment on column idea_app.education_sessions.lesson_id is
  'Optional reference to the same teacher’s published individual/group lesson. Session content remains a schedule snapshot.';

commit;
