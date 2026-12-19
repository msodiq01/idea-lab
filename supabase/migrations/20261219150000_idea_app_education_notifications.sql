create table if not exists idea_app.education_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid references idea_app.education_sessions(id) on delete cascade,
  notification_type text not null check (notification_type in ('session_cancelled')),
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique (session_id, recipient_user_id, notification_type)
);

create index if not exists education_notifications_recipient_created_idx
  on idea_app.education_notifications (recipient_user_id, created_at desc);

alter table idea_app.education_notifications enable row level security;

drop policy if exists education_notifications_recipient_select on idea_app.education_notifications;
create policy education_notifications_recipient_select
  on idea_app.education_notifications
  for select to authenticated
  using (recipient_user_id = (select auth.uid()));

drop policy if exists education_notifications_recipient_mark_read on idea_app.education_notifications;
create policy education_notifications_recipient_mark_read
  on idea_app.education_notifications
  for update to authenticated
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

revoke all on idea_app.education_notifications from anon, authenticated;
grant usage on schema idea_app to authenticated;
grant select on idea_app.education_notifications to authenticated;
grant update (read_at) on idea_app.education_notifications to authenticated;

create or replace function idea_app.notify_students_when_session_cancelled()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'idea_app'
as $function$
begin
  if old.status = 'published' and new.status = 'cancelled' then
    insert into idea_app.education_notifications (
      recipient_user_id, session_id, notification_type, title, body
    )
    select
      e.student_id,
      new.id,
      'session_cancelled',
      'Dars bekor qilindi',
      '“' || new.title || '” mashg‘uloti ustoz tomonidan bekor qilindi. Darslar ro‘yxatida uning yangi holatini ko‘rishingiz mumkin.'
    from idea_app.education_session_enrollments e
    where e.session_id = new.id
      and e.status in ('pending', 'confirmed')
    on conflict (session_id, recipient_user_id, notification_type) do nothing;
  end if;
  return new;
end;
$function$;

revoke all on function idea_app.notify_students_when_session_cancelled() from public, anon, authenticated;

drop trigger if exists education_session_cancelled_notify_students on idea_app.education_sessions;
create trigger education_session_cancelled_notify_students
  after update of status on idea_app.education_sessions
  for each row
  when (old.status = 'published' and new.status = 'cancelled')
  execute function idea_app.notify_students_when_session_cancelled();