-- IDEA LAB Education: private live-session chat.
begin;

create table if not exists idea_app.education_session_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references idea_app.education_sessions(id) on delete cascade,
  sender_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  sender_display_name text not null default '',
  body text not null,
  created_at timestamptz not null default now(),
  constraint education_session_messages_body_length
    check (char_length(trim(body)) between 1 and 2000)
);

create index if not exists education_session_messages_session_created_idx
  on idea_app.education_session_messages (session_id, created_at);

create or replace function idea_app.guard_education_session_message()
returns trigger
language plpgsql
set search_path = pg_catalog, idea_app
as $$
declare
  v_teacher_id uuid;
  v_status text;
  v_name text;
  v_role text;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication is required to send a chat message';
  end if;
  if new.sender_id <> (select auth.uid()) then
    raise exception 'A user may send messages only as themselves';
  end if;

  select s.teacher_id, s.status into v_teacher_id, v_status
    from idea_app.education_sessions s
   where s.id = new.session_id;
  if not found or v_status <> 'published' then
    raise exception 'This classroom chat is not open';
  end if;

  if v_teacher_id = (select auth.uid()) then
    v_role := 'teacher';
  else
    v_role := 'student';
    if not exists (
      select 1 from idea_app.education_session_enrollments e
       where e.session_id = new.session_id
         and e.student_id = (select auth.uid())
         and e.status = 'confirmed'
    ) then
      raise exception 'Only confirmed learners may send classroom messages';
    end if;
  end if;

  select p.display_name into v_name
    from idea_app.education_profiles p
   where p.user_id = (select auth.uid()) and p.role = v_role;
  if not found then
    raise exception 'Education profile is required to chat';
  end if;

  new.sender_display_name := v_name;
  return new;
end;
$$;

revoke all on function idea_app.guard_education_session_message() from public, anon, authenticated;
drop trigger if exists education_session_messages_guard on idea_app.education_session_messages;
create trigger education_session_messages_guard
before insert on idea_app.education_session_messages
for each row execute function idea_app.guard_education_session_message();

alter table idea_app.education_session_messages enable row level security;
revoke all on table idea_app.education_session_messages from public, anon, authenticated;

grant usage on schema idea_app to authenticated;
grant select (id, session_id, sender_id, sender_display_name, body, created_at)
  on idea_app.education_session_messages to authenticated;
grant insert (session_id, body)
  on idea_app.education_session_messages to authenticated;

drop policy if exists education_session_messages_participant_select
  on idea_app.education_session_messages;
create policy education_session_messages_participant_select
  on idea_app.education_session_messages
  for select to authenticated
  using (
    exists (
      select 1 from idea_app.education_sessions s
       where s.id = session_id
         and s.status = 'published'
         and (
           s.teacher_id = (select auth.uid())
           or exists (
             select 1 from idea_app.education_session_enrollments e
              where e.session_id = s.id
                and e.student_id = (select auth.uid())
                and e.status = 'confirmed'
           )
         )
    )
  );

drop policy if exists education_session_messages_participant_insert
  on idea_app.education_session_messages;
create policy education_session_messages_participant_insert
  on idea_app.education_session_messages
  for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1 from idea_app.education_sessions s
       where s.id = session_id
         and s.status = 'published'
         and (
           s.teacher_id = (select auth.uid())
           or exists (
             select 1 from idea_app.education_session_enrollments e
              where e.session_id = s.id
                and e.student_id = (select auth.uid())
                and e.status = 'confirmed'
           )
         )
    )
  );

comment on table idea_app.education_session_messages is
  'Private live classroom messages. Only the session teacher and confirmed learners may read or send messages; messages cannot be edited or deleted by clients.';

commit;
