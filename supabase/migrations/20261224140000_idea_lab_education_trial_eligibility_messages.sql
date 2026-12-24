-- Split free-trial eligibility failures into actionable, truthful messages.
-- No eligibility gate is weakened; identity verification and public moderation remain required.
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
  ) then
    raise exception using errcode='42501',message='Teacher public profile has not been submitted';
  end if;
  if not exists (
    select 1 from idea_app.education_teacher_public_profiles p
    where p.user_id=v_teacher_id
      and p.teacher_verified=true
  ) then
    raise exception using errcode='42501',message='Teacher identity verification is required';
  end if;
  if not exists (
    select 1 from idea_app.education_teacher_public_profiles p
    where p.user_id=v_teacher_id
      and p.publication_state='published'
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
  ) then
    raise exception using errcode='42501',message='Teacher public profile is not approved and published';
  end if;
  if not exists (
    select 1 from idea_app.education_teacher_lessons l
    where l.teacher_user_id=v_teacher_id
      and l.status='published'
      and l.published_at is not null
  ) then
    raise exception using errcode='42501',message='A published lesson is required for free trial scheduling';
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
