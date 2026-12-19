alter table idea_app.education_notifications
  drop constraint if exists education_notifications_notification_type_check;

alter table idea_app.education_notifications
  add constraint education_notifications_notification_type_check
  check (notification_type in (
    'session_cancelled',
    'enrollment_confirmed',
    'enrollment_rejected'
  ));

create or replace function idea_app.notify_student_when_enrollment_decided()
returns trigger
language plpgsql
security definer
set search_path to 'pg_catalog', 'idea_app'
as $function$
declare
  v_session_title text;
  v_notification_type text;
  v_title text;
  v_body text;
begin
  if old.status = 'pending' and new.status in ('confirmed', 'rejected') then
    select s.title
      into v_session_title
    from idea_app.education_sessions s
    where s.id = new.session_id;

    if new.status = 'confirmed' then
      v_notification_type := 'enrollment_confirmed';
      v_title := 'Darsga yozilishingiz tasdiqlandi';
      v_body := '“' || coalesce(v_session_title, 'Mashg‘ulot') ||
        '” darsiga yozilish so‘rovingiz ustoz tomonidan tasdiqlandi. Dars vaqti hamda tafsilotlarini kabinetdan ko‘rishingiz mumkin.';
    else
      v_notification_type := 'enrollment_rejected';
      v_title := 'Darsga yozilish so‘rovi rad etildi';
      v_body := '“' || coalesce(v_session_title, 'Mashg‘ulot') ||
        '” darsiga yozilish so‘rovingiz ustoz tomonidan rad etildi. Boshqa ochiq mashg‘ulotlarni ko‘rib chiqishingiz mumkin.';
    end if;

    insert into idea_app.education_notifications (
      recipient_user_id, session_id, notification_type, title, body
    )
    values (
      new.student_id, new.session_id, v_notification_type, v_title, v_body
    )
    on conflict (session_id, recipient_user_id, notification_type) do nothing;
  end if;

  return new;
end;
$function$;

revoke all on function idea_app.notify_student_when_enrollment_decided()
  from public, anon, authenticated;

drop trigger if exists education_enrollment_decision_notify_student
  on idea_app.education_session_enrollments;

create trigger education_enrollment_decision_notify_student
  after update of status on idea_app.education_session_enrollments
  for each row
  when (old.status = 'pending' and new.status in ('confirmed', 'rejected'))
  execute function idea_app.notify_student_when_enrollment_decided();