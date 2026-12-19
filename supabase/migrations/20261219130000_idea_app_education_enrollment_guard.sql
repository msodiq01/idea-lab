-- Enforce enrollment rules and capacity in the database, not only in the browser.
create or replace function idea_app.guard_education_session_enrollment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, idea_app
as $$
declare
  v_actor uuid := auth.uid();
  v_session idea_app.education_sessions%rowtype;
  v_confirmed_count integer;
begin
  if v_actor is null then
    raise exception 'Akkauntga kirish talab qilinadi.' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.student_id is distinct from v_actor then
      raise exception 'Faqat o‘z nomingizdan yozilishingiz mumkin.' using errcode = '42501';
    end if;
    if new.status <> 'pending' then
      raise exception 'Yangi yozilish so‘rovi kutilayotgan holatda bo‘lishi kerak.';
    end if;
    select * into v_session
      from idea_app.education_sessions
      where id = new.session_id
      for update;
    if not found then
      raise exception 'Mashg‘ulot topilmadi.';
    end if;
    if v_session.status <> 'published' or v_session.starts_at <= now() then
      raise exception 'Faqat e’lon qilingan va boshlanmagan darsga yozilish mumkin.';
    end if;
    if v_session.teacher_id = v_actor then
      raise exception 'O‘z mashg‘ulotingizga o‘quvchi sifatida yozila olmaysiz.';
    end if;
    if not exists (
      select 1 from idea_app.education_profiles p
      where p.user_id = v_actor and p.role = 'student'
    ) then
      raise exception 'O‘quvchi profili talab qilinadi.' using errcode = '42501';
    end if;
    new.updated_at := now();
    return new;
  end if;

  if new.id is distinct from old.id
     or new.session_id is distinct from old.session_id
     or new.student_id is distinct from old.student_id
     or new.student_display_name is distinct from old.student_display_name
     or new.note is distinct from old.note
     or new.created_at is distinct from old.created_at then
    raise exception 'Yozilishning asosiy ma’lumotlarini o‘zgartirib bo‘lmaydi.' using errcode = '42501';
  end if;

  if old.status <> 'pending' or new.status not in ('confirmed', 'rejected') then
    raise exception 'Faqat kutilayotgan yozilish so‘rovini tasdiqlash yoki rad etish mumkin.';
  end if;

  select * into v_session
    from idea_app.education_sessions
    where id = old.session_id
    for update;
  if not found or v_session.teacher_id is distinct from v_actor then
    raise exception 'Faqat mashg‘ulot egasi so‘rovni ko‘rib chiqishi mumkin.' using errcode = '42501';
  end if;

  if new.status = 'confirmed' then
    if v_session.status <> 'published' or v_session.starts_at <= now() then
      raise exception 'Boshlangan yoki yopilgan darsga yangi o‘quvchi tasdiqlanmaydi.';
    end if;
    select count(*)::integer into v_confirmed_count
      from idea_app.education_session_enrollments e
      where e.session_id = old.session_id
        and e.status = 'confirmed'
        and e.id <> old.id;
    if v_confirmed_count >= greatest(coalesce(v_session.max_students, 1), 1) then
      raise exception 'Bu mashg‘ulot uchun joylar to‘lgan.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists education_session_enrollment_guard
  on idea_app.education_session_enrollments;
create trigger education_session_enrollment_guard
before insert or update on idea_app.education_session_enrollments
for each row execute function idea_app.guard_education_session_enrollment();

revoke all on function idea_app.guard_education_session_enrollment() from public, anon, authenticated;
