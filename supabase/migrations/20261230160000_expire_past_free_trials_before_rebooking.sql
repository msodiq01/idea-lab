begin;

-- Past trial bookings must stop holding the teacher/learner unique pair.
-- "expired" is distinct from completed: elapsed time does not prove attendance.
alter table idea_app.education_free_trial_bookings
  drop constraint if exists education_free_trial_bookings_status_check;
alter table idea_app.education_free_trial_bookings
  add constraint education_free_trial_bookings_status_check
  check (status = any (array['booked','cancelled','completed','no_show','expired']::text[]));

-- Repair historical rows that already passed before this fix was deployed.
update idea_app.education_free_trial_bookings b
set status='expired', updated_at=now()
from idea_app.education_free_trial_slots s
where s.id=b.slot_id
  and b.status='booked'
  and s.ends_at<=now();

update idea_app.education_free_trial_slots s
set status='completed', updated_at=now()
where s.status='booked'
  and s.ends_at<=now()
  and exists (
    select 1
    from idea_app.education_free_trial_bookings b
    where b.slot_id=s.id and b.status='expired'
  );

create or replace function idea_private.book_education_free_trial(p_slot_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_learner_id uuid:=auth.uid();
  v_teacher_id uuid;
  v_starts_at timestamptz;
  v_ends_at timestamptz;
  v_timezone text;
  v_status text;
  v_booking_id uuid;
  v_teacher_name text;
begin
  if v_learner_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_learner_id and p.role='student'
  ) then
    raise exception using errcode='42501',message='Student profile required to book a free trial';
  end if;
  if p_slot_id is null then
    raise exception using errcode='22023',message='Trial slot identifier is required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_slot_id::text,0));
  select s.teacher_user_id,s.starts_at,s.ends_at,s.timezone,s.status
  into v_teacher_id,v_starts_at,v_ends_at,v_timezone,v_status
  from idea_app.education_free_trial_slots s
  where s.id=p_slot_id
  for update;

  if not found or v_status<>'open' or v_starts_at<=now()+interval '15 minutes'
     or v_ends_at<=v_starts_at then
    raise exception using errcode='P0002',message='This free trial slot is no longer available';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_teacher_id::text,0));

  if v_teacher_id=v_learner_id then
    raise exception using errcode='42501',message='Teacher cannot book their own trial slot';
  end if;
  if not exists (
    select 1 from idea_app.education_teacher_public_profiles p
    where p.user_id=v_teacher_id
      and p.publication_state='published'
      and p.teacher_verified=true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
  ) or not exists (
    select 1 from idea_app.education_teacher_lessons l
    where l.teacher_user_id=v_teacher_id
      and l.status='published'
      and l.published_at is not null
  ) then
    raise exception using errcode='42501',message='Teacher is not currently available for public trial booking';
  end if;

  -- A trial remains active through its end time, including while the lesson is running.
  if exists (
    select 1
    from idea_app.education_free_trial_bookings b
    join idea_app.education_free_trial_slots existing_slot on existing_slot.id=b.slot_id
    where b.teacher_user_id=v_teacher_id
      and b.learner_user_id=v_learner_id
      and b.status='booked'
      and existing_slot.ends_at>now()
  ) then
    raise exception using errcode='23505',message='You already have an active free trial with this teacher';
  end if;

  -- Release this learner/teacher pair only after every previous booked trial has ended.
  update idea_app.education_free_trial_bookings b
  set status='expired',updated_at=now()
  from idea_app.education_free_trial_slots existing_slot
  where existing_slot.id=b.slot_id
    and b.teacher_user_id=v_teacher_id
    and b.learner_user_id=v_learner_id
    and b.status='booked'
    and existing_slot.ends_at<=now();

  update idea_app.education_free_trial_slots s
  set status='completed',updated_at=now()
  where s.teacher_user_id=v_teacher_id
    and s.status='booked'
    and s.ends_at<=now()
    and exists (
      select 1
      from idea_app.education_free_trial_bookings b
      where b.slot_id=s.id
        and b.teacher_user_id=v_teacher_id
        and b.learner_user_id=v_learner_id
        and b.status='expired'
    );

  insert into idea_app.education_free_trial_bookings(
    slot_id,teacher_user_id,teacher_role,learner_user_id,learner_role,status
  ) values (
    p_slot_id,v_teacher_id,'teacher',v_learner_id,'student','booked'
  ) returning id into v_booking_id;

  update idea_app.education_free_trial_slots
  set status='booked',updated_at=now()
  where id=p_slot_id and status='open';

  select p.display_name into v_teacher_name
  from idea_app.education_teacher_public_profiles p
  where p.user_id=v_teacher_id
    and p.publication_state='published'
    and p.teacher_verified=true
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and p.published_at is not null;

  return jsonb_build_object(
    'booking_id',v_booking_id,
    'teacher_name',v_teacher_name,
    'starts_at',v_starts_at,
    'ends_at',v_ends_at,
    'timezone',v_timezone,
    'status','booked'
  );
end;
$function$;

commit;