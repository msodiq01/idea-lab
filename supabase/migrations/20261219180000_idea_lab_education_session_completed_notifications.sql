alter table idea_app.education_notifications
  drop constraint if exists education_notifications_notification_type_check;

alter table idea_app.education_notifications
  add constraint education_notifications_notification_type_check
  check (notification_type in (
    'session_cancelled',
    'session_completed',
    'enrollment_confirmed',
    'enrollment_rejected'
  ));

create or replace function idea_app.notify_students_when_session_completed()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'idea_app'
as $function$
begin
  if old.status = 'published' and new.status = 'completed' then
    insert into idea_app.education_notifications (
      recipient_user_id, session_id, notification_type, title, body
    )
    select
      e.student_id,
      new.id,
      'session_completed',
      'Dars yakunlandi',
      '“' || new.title || '” mashg‘uloti yakunlandi. Dars tarixi va tegishli ma’lumotlarni kabinetdan ko‘rishingiz mumkin.'
    from idea_app.education_session_enrollments e
    where e.session_id = new.id
      and e.status = 'confirmed'
    on conflict (session_id, recipient_user_id, notification_type) do nothing;
  end if;
  return new;
end;
$function$;

revoke all on function idea_app.notify_students_when_session_completed()
  from public, anon, authenticated;

drop trigger if exists education_session_completed_notify_students
  on idea_app.education_sessions;

create trigger education_session_completed_notify_students
  after update of status on idea_app.education_sessions
  for each row
  when (old.status = 'published' and new.status = 'completed')
  execute function idea_app.notify_students_when_session_completed();