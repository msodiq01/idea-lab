-- IDEA LAB Education: date-specific free live trial scheduling.
-- Internal SECURITY DEFINER routines stay in the non-exposed idea_private schema;
-- public PostgREST wrappers are SECURITY INVOKER and expose narrow JSON projections.
begin;

create table if not exists idea_app.education_free_trial_slots (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null,
  teacher_role text not null default 'teacher' check (teacher_role='teacher'),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  status text not null default 'open'
    check (status in ('open','booked','cancelled','completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_free_trial_slots_teacher_fk
    foreign key (teacher_user_id,teacher_role)
    references idea_app.education_profiles(user_id,role) on delete cascade,
  constraint education_free_trial_slots_time_order
    check (ends_at > starts_at),
  constraint education_free_trial_slots_duration
    check (extract(epoch from (ends_at-starts_at))/60 in (15,20,30)),
  constraint education_free_trial_slots_timezone
    check (char_length(timezone) between 1 and 80),
  constraint education_free_trial_slots_id_teacher_unique
    unique (id,teacher_user_id)
);

create table if not exists idea_app.education_free_trial_bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null,
  teacher_user_id uuid not null,
  teacher_role text not null default 'teacher' check (teacher_role='teacher'),
  learner_user_id uuid not null,
  learner_role text not null default 'student' check (learner_role='student'),
  status text not null default 'booked'
    check (status in ('booked','cancelled','completed','no_show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  cancelled_at timestamptz,
  constraint education_free_trial_bookings_slot_teacher_fk
    foreign key (slot_id,teacher_user_id)
    references idea_app.education_free_trial_slots(id,teacher_user_id) on delete restrict,
  constraint education_free_trial_bookings_teacher_fk
    foreign key (teacher_user_id,teacher_role)
    references idea_app.education_profiles(user_id,role) on delete cascade,
  constraint education_free_trial_bookings_learner_fk
    foreign key (learner_user_id,learner_role)
    references idea_app.education_profiles(user_id,role) on delete cascade,
  constraint education_free_trial_bookings_distinct_people
    check (teacher_user_id <> learner_user_id),
  constraint education_free_trial_bookings_cancelled_state
    check ((status='cancelled' and cancelled_at is not null) or
           (status<>'cancelled' and cancelled_at is null))
);

create unique index if not exists education_free_trial_bookings_active_slot_uidx
  on idea_app.education_free_trial_bookings(slot_id)
  where status in ('booked','completed','no_show');
create unique index if not exists education_free_trial_bookings_active_pair_uidx
  on idea_app.education_free_trial_bookings(teacher_user_id,learner_user_id)
  where status='booked';
create index if not exists education_free_trial_slots_teacher_start_idx
  on idea_app.education_free_trial_slots(teacher_user_id,starts_at)
  where status in ('open','booked');
create index if not exists education_free_trial_bookings_learner_idx
  on idea_app.education_free_trial_bookings(learner_user_id,created_at desc);

alter table idea_app.education_free_trial_slots enable row level security;
alter table idea_app.education_free_trial_bookings enable row level security;

drop policy if exists education_free_trial_slots_owner_read
  on idea_app.education_free_trial_slots;
create policy education_free_trial_slots_owner_read
  on idea_app.education_free_trial_slots for select to authenticated
  using (teacher_user_id=(select auth.uid()));

drop policy if exists education_free_trial_bookings_participant_read
  on idea_app.education_free_trial_bookings;
create policy education_free_trial_bookings_participant_read
  on idea_app.education_free_trial_bookings for select to authenticated
  using (teacher_user_id=(select auth.uid()) or learner_user_id=(select auth.uid()));

revoke all on table idea_app.education_free_trial_slots
  from public,anon,authenticated;
revoke all on table idea_app.education_free_trial_bookings
  from public,anon,authenticated;

-- A public read-only projection. Never returns the teacher's internal Auth UUID.
create or replace function idea_private.list_public_education_free_trial_slots(
  p_teacher_public_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_limit integer
)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_from timestamptz:=coalesce(p_from,now());
  v_to timestamptz:=coalesce(p_to,coalesce(p_from,now())+interval '30 days');
  v_result jsonb;
begin
  if p_teacher_public_id is null then
    raise exception using errcode='22023',message='Teacher profile identifier is required';
  end if;
  if p_limit is null or p_limit not between 1 and 50 then
    raise exception using errcode='22023',message='Invalid slot list limit';
  end if;
  if v_from < now()-interval '1 minute'
     or v_to <= v_from
     or v_to > v_from+interval '60 days' then
    raise exception using errcode='22023',message='Invalid slot date range';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot_id',available.id,
    'starts_at',available.starts_at,
    'ends_at',available.ends_at,
    'timezone',available.timezone,
    'duration_minutes',available.duration_minutes
  ) order by available.starts_at),'[]'::jsonb)
  into v_result
  from (
    select s.id,s.starts_at,s.ends_at,s.timezone,
      extract(epoch from (s.ends_at-s.starts_at))/60 as duration_minutes
    from idea_app.education_free_trial_slots s
    join idea_app.education_teacher_public_profiles p
      on p.user_id=s.teacher_user_id
    where p.public_id=p_teacher_public_id
      and p.publication_state='published'
      and p.teacher_verified=true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
      and s.status='open'
      and s.starts_at>=greatest(v_from,now())
      and s.starts_at<v_to
      and exists (
        select 1 from idea_app.education_teacher_lessons l
        where l.teacher_user_id=s.teacher_user_id
          and l.status='published'
          and l.published_at is not null
      )
      and not exists (
        select 1 from idea_app.education_free_trial_bookings b
        where b.slot_id=s.id
          and b.status in ('booked','completed','no_show')
      )
    order by s.starts_at
    limit p_limit
  ) available;

  return v_result;
end;
$function$;

-- Create a date-specific slot for the authenticated, publicly approved teacher.
create or replace function idea_private.create_my_education_free_trial_slot(
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_timezone text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_ends_at timestamptz;
  v_slot jsonb;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles ep
    where ep.user_id=v_teacher_id and ep.role='teacher'
  ) then
    raise exception using errcode='P0002',message='Teacher profile required';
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
    raise exception using errcode='42501',message='Teacher must have an approved public profile and published lesson';
  end if;
  if p_starts_at is null
     or p_starts_at<now()+interval '30 minutes'
     or p_starts_at>now()+interval '90 days'
     or extract(second from p_starts_at)<>0 then
    raise exception using errcode='22023',message='Trial slot must start at least 30 minutes from now and within 90 days, on a whole minute';
  end if;
  if p_duration_minutes is null or p_duration_minutes not in (15,20,30) then
    raise exception using errcode='22023',message='Trial duration must be 15, 20 or 30 minutes';
  end if;
  if p_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names z where z.name=p_timezone
  ) then
    raise exception using errcode='22023',message='A valid IANA time zone is required';
  end if;

  v_ends_at:=p_starts_at+make_interval(mins=>p_duration_minutes);
  perform pg_advisory_xact_lock(hashtextextended(v_teacher_id::text,0));

  if exists (
    select 1 from idea_app.education_free_trial_slots s
    where s.teacher_user_id=v_teacher_id
      and s.status in ('open','booked')
      and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(p_starts_at,v_ends_at,'[)')
  ) then
    raise exception using errcode='23P01',message='This time overlaps another teacher slot';
  end if;

  insert into idea_app.education_free_trial_slots(
    teacher_user_id,teacher_role,starts_at,ends_at,timezone,status
  ) values (
    v_teacher_id,'teacher',p_starts_at,v_ends_at,p_timezone,'open'
  )
  returning jsonb_build_object(
    'slot_id',id,'starts_at',starts_at,'ends_at',ends_at,
    'timezone',timezone,'status',status
  ) into v_slot;

  return v_slot;
end;
$function$;

create or replace function idea_private.get_my_education_free_trial_slots()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_result jsonb;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher_id and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot_id',s.id,'starts_at',s.starts_at,'ends_at',s.ends_at,
    'timezone',s.timezone,'status',s.status,
    'booking_status',b.status
  ) order by s.starts_at),'[]'::jsonb)
  into v_result
  from idea_app.education_free_trial_slots s
  left join lateral (
    select x.status from idea_app.education_free_trial_bookings x
    where x.slot_id=s.id
    order by x.created_at desc limit 1
  ) b on true
  where s.teacher_user_id=v_teacher_id
    and s.starts_at>=now()-interval '7 days'
    and s.starts_at<=now()+interval '90 days';

  return v_result;
end;
$function$;

create or replace function idea_private.cancel_my_education_free_trial_slot(
  p_slot_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_count integer;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_teacher_id::text,0));
  update idea_app.education_free_trial_slots
  set status='cancelled',updated_at=now()
  where id=p_slot_id
    and teacher_user_id=v_teacher_id
    and status='open'
    and starts_at>now();
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Open trial slot not found';
  end if;
  return true;
end;
$function$;

-- Booking is transactional and serialized per slot; the unique index is a second race-condition guard.
create or replace function idea_private.book_education_free_trial(
  p_slot_id uuid
)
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
  if not exists(select 1 from idea_app.education_profiles p
    where p.user_id=v_learner_id and p.role='student') then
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

  if not found or v_status<>'open' or v_starts_at<=now()+interval '15 minutes' then
    raise exception using errcode='P0002',message='This free trial slot is no longer available';
  end if;

  -- Serialize booking against slot creation for this teacher. Both operations
  -- must hold the same teacher lock so a newly booked slot cannot overlap a
  -- concurrently-created availability window.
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
  if exists (
    select 1 from idea_app.education_free_trial_bookings b
    where b.teacher_user_id=v_teacher_id
      and b.learner_user_id=v_learner_id
      and b.status='booked'
  ) then
    raise exception using errcode='23505',message='You already have an active free trial with this teacher';
  end if;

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

create or replace function idea_private.cancel_my_education_free_trial_booking(
  p_booking_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_actor uuid:=auth.uid();
  v_teacher_id uuid;
  v_learner_id uuid;
  v_slot_id uuid;
  v_starts_at timestamptz;
  v_booking_status text;
begin
  if v_actor is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  select b.teacher_user_id,b.learner_user_id,b.slot_id,s.starts_at,b.status
  into v_teacher_id,v_learner_id,v_slot_id,v_starts_at,v_booking_status
  from idea_app.education_free_trial_bookings b
  join idea_app.education_free_trial_slots s on s.id=b.slot_id
  where b.id=p_booking_id
  for update of b,s;

  if not found or v_actor not in (v_teacher_id,v_learner_id) then
    raise exception using errcode='P0002',message='Trial booking not found';
  end if;
  if v_booking_status<>'booked' or v_starts_at<=now() then
    raise exception using errcode='22023',message='This trial booking can no longer be cancelled';
  end if;

  update idea_app.education_free_trial_bookings
  set status='cancelled',cancelled_at=now(),updated_at=now()
  where id=p_booking_id and status='booked';

  update idea_app.education_free_trial_slots
  set status=case when v_starts_at>now()+interval '30 minutes'
                  then 'open' else 'cancelled' end,
      updated_at=now()
  where id=v_slot_id and status='booked';

  return true;
end;
$function$;

create or replace function idea_private.get_my_education_free_trial_bookings()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_learner_id uuid:=auth.uid();
  v_result jsonb;
begin
  if v_learner_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_learner_id and p.role='student'
  ) then
    raise exception using errcode='42501',message='Student profile required';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'booking_id',b.id,
    'teacher_name',coalesce(p.display_name,'O‘qituvchi'),
    'starts_at',s.starts_at,
    'ends_at',s.ends_at,
    'timezone',s.timezone,
    'duration_minutes',extract(epoch from (s.ends_at-s.starts_at))/60,
    'status',b.status,
    'created_at',b.created_at
  ) order by s.starts_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_free_trial_bookings b
  join idea_app.education_free_trial_slots s on s.id=b.slot_id
  left join idea_app.education_teacher_public_profiles p
    on p.user_id=b.teacher_user_id
    and p.publication_state='published'
    and p.teacher_verified=true
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and p.published_at is not null
  where b.learner_user_id=v_learner_id
    and s.starts_at>=now()-interval '30 days'
    and s.starts_at<=now()+interval '180 days';

  return v_result;
end;
$function$;

-- Internal functions are callable only through the narrow public wrappers below.
revoke all on function idea_private.list_public_education_free_trial_slots(uuid,timestamptz,timestamptz,integer)
  from public,anon,authenticated;
revoke all on function idea_private.create_my_education_free_trial_slot(timestamptz,integer,text)
  from public,anon,authenticated;
revoke all on function idea_private.get_my_education_free_trial_slots()
  from public,anon,authenticated;
revoke all on function idea_private.cancel_my_education_free_trial_slot(uuid)
  from public,anon,authenticated;
revoke all on function idea_private.book_education_free_trial(uuid)
  from public,anon,authenticated;
revoke all on function idea_private.cancel_my_education_free_trial_booking(uuid)
  from public,anon,authenticated;
revoke all on function idea_private.get_my_education_free_trial_bookings()
  from public,anon,authenticated;

grant usage on schema idea_private to anon,authenticated;
grant execute on function idea_private.list_public_education_free_trial_slots(uuid,timestamptz,timestamptz,integer)
  to anon,authenticated;
grant execute on function idea_private.create_my_education_free_trial_slot(timestamptz,integer,text)
  to authenticated;
grant execute on function idea_private.get_my_education_free_trial_slots()
  to authenticated;
grant execute on function idea_private.cancel_my_education_free_trial_slot(uuid)
  to authenticated;
grant execute on function idea_private.book_education_free_trial(uuid)
  to authenticated;
grant execute on function idea_private.cancel_my_education_free_trial_booking(uuid)
  to authenticated;
grant execute on function idea_private.get_my_education_free_trial_bookings()
  to authenticated;

create or replace function public.idea_lab_list_public_education_free_trial_slots(
  p_teacher_public_id uuid,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 20
)
returns jsonb
language sql
stable
security invoker
set search_path=''
as $function$
  select idea_private.list_public_education_free_trial_slots($1,$2,$3,$4);
$function$;

create or replace function public.idea_lab_create_my_education_free_trial_slot(
  p_starts_at timestamptz,
  p_duration_minutes integer,
  p_timezone text
)
returns jsonb
language sql
volatile
security invoker
set search_path=''
as $function$
  select idea_private.create_my_education_free_trial_slot($1,$2,$3);
$function$;

create or replace function public.idea_lab_get_my_education_free_trial_slots()
returns jsonb
language sql
stable
security invoker
set search_path=''
as $function$
  select idea_private.get_my_education_free_trial_slots();
$function$;

create or replace function public.idea_lab_cancel_my_education_free_trial_slot(p_slot_id uuid)
returns boolean
language sql
volatile
security invoker
set search_path=''
as $function$
  select idea_private.cancel_my_education_free_trial_slot($1);
$function$;

create or replace function public.idea_lab_book_education_free_trial(p_slot_id uuid)
returns jsonb
language sql
volatile
security invoker
set search_path=''
as $function$
  select idea_private.book_education_free_trial($1);
$function$;

create or replace function public.idea_lab_cancel_my_education_free_trial_booking(p_booking_id uuid)
returns boolean
language sql
volatile
security invoker
set search_path=''
as $function$
  select idea_private.cancel_my_education_free_trial_booking($1);
$function$;

create or replace function public.idea_lab_get_my_education_free_trial_bookings()
returns jsonb
language sql
stable
security invoker
set search_path=''
as $function$
  select idea_private.get_my_education_free_trial_bookings();
$function$;

revoke all on function public.idea_lab_list_public_education_free_trial_slots(uuid,timestamptz,timestamptz,integer)
  from public,anon,authenticated;
revoke all on function public.idea_lab_create_my_education_free_trial_slot(timestamptz,integer,text)
  from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_free_trial_slots()
  from public,anon,authenticated;
revoke all on function public.idea_lab_cancel_my_education_free_trial_slot(uuid)
  from public,anon,authenticated;
revoke all on function public.idea_lab_book_education_free_trial(uuid)
  from public,anon,authenticated;
revoke all on function public.idea_lab_cancel_my_education_free_trial_booking(uuid)
  from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_free_trial_bookings()
  from public,anon,authenticated;

grant execute on function public.idea_lab_list_public_education_free_trial_slots(uuid,timestamptz,timestamptz,integer)
  to anon,authenticated;
grant execute on function public.idea_lab_create_my_education_free_trial_slot(timestamptz,integer,text)
  to authenticated;
grant execute on function public.idea_lab_get_my_education_free_trial_slots()
  to authenticated;
grant execute on function public.idea_lab_cancel_my_education_free_trial_slot(uuid)
  to authenticated;
grant execute on function public.idea_lab_book_education_free_trial(uuid)
  to authenticated;
grant execute on function public.idea_lab_cancel_my_education_free_trial_booking(uuid)
  to authenticated;
grant execute on function public.idea_lab_get_my_education_free_trial_bookings()
  to authenticated;

comment on table idea_app.education_free_trial_slots is
  'Teacher-created date-specific free live trial slots. Public access is through a verified-profile projection only.';
comment on table idea_app.education_free_trial_bookings is
  'Private booking records for free live trials; participant identities remain private and no payment is involved.';
comment on function public.idea_lab_book_education_free_trial(uuid) is
  'Books one open slot atomically for the authenticated student; no direct contact or payment data is exposed.';

commit;
