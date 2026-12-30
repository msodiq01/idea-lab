-- Hide free-trial availability that the booking RPC will reject.
-- Booking requires at least 15 minutes between now and the slot start.
-- Also exclude malformed zero/negative-duration slots from learner discovery.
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
  v_min_start timestamptz:=greatest(coalesce(p_from,now()),now()+interval '15 minutes');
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
      and s.starts_at>=v_min_start
      and s.starts_at<v_to
      and s.ends_at>s.starts_at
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
