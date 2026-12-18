-- IDEA LAB Education: revalidate proposed lesson times after participant locks.
-- Additive follow-up; the original scheduling migration remains immutable.
-- Repository-only migration. Staging/production application requires separate explicit authorization.
begin;

create or replace function public.idea_lab_teacher_propose_education_lesson_times(
  p_request_id uuid,
  p_timezone text,
  p_options jsonb
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_request idea_app.education_lesson_requests%rowtype;
  v_proposal uuid;
  v_option jsonb;
  v_start timestamptz;
  v_end timestamptz;
  v_existing_start timestamptz;
  v_starts timestamptz[]:=array[]::timestamptz[];
  v_duration integer;
  v_count integer:=0;
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_request_id is null or p_timezone is null or char_length(p_timezone)>100
     or p_options is null or jsonb_typeof(p_options) is distinct from 'array'
     or not exists(select 1 from pg_catalog.pg_timezone_names z where z.name=p_timezone) then
    raise exception using errcode='22023',message='Provide a valid timezone and 2 to 5 time options';
  end if;
  if jsonb_array_length(p_options) not between 2 and 5 then
    raise exception using errcode='22023',message='Provide a valid timezone and 2 to 5 time options';
  end if;

  select * into v_request
  from idea_app.education_lesson_requests r
  where r.id=p_request_id and r.teacher_user_id=v_user
  for update;
  if not found or v_request.status <> 'accepted' then
    raise exception using errcode='P0002',message='Accepted lesson request not found';
  end if;
  if exists(select 1 from idea_app.education_lesson_schedule_proposals p where p.request_id=v_request.id) then
    raise exception using errcode='23505',message='Time options have already been proposed for this request';
  end if;

  select l.duration_minutes into v_duration
  from idea_app.education_teacher_lessons l
  where l.id=v_request.lesson_id and l.status='published' and l.published_at is not null
    and idea_private.education_teacher_is_public(v_user);
  if v_duration is null or v_duration not between 5 and 240 then
    raise exception using errcode='P0002',message='Published lesson is unavailable';
  end if;

  -- Lock each participant identity, not the participant pair. This serializes
  -- overlapping bookings even when one teacher has different learners.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_request.teacher_user_id::text,v_request.learner_user_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_request.teacher_user_id::text,v_request.learner_user_id::text),0));

  for v_option in select value from jsonb_array_elements(p_options)
  loop
    if jsonb_typeof(v_option) <> 'object' or coalesce(v_option->>'starts_at','') = '' then
      raise exception using errcode='22023',message='Each option must include starts_at';
    end if;
    begin
      v_start := (v_option->>'starts_at')::timestamptz;
    exception when others then
      raise exception using errcode='22023',message='Invalid option start time';
    end;
    v_end := v_start + make_interval(mins=>v_duration);
    if v_start < pg_catalog.clock_timestamp()+interval '30 minutes'
       or v_start > pg_catalog.clock_timestamp()+interval '90 days' then
      raise exception using errcode='22023',message='Options must be between 30 minutes and 90 days from now';
    end if;
    if exists (
      select 1 from idea_app.education_lesson_sessions s
      where (s.teacher_user_id in (v_request.teacher_user_id,v_request.learner_user_id)
        or s.learner_user_id in (v_request.teacher_user_id,v_request.learner_user_id))
        and s.starts_at < v_end and s.ends_at > v_start
    ) then
      raise exception using errcode='23P01',message='A proposed time conflicts with an existing scheduled lesson';
    end if;
    -- Compare only with values already parsed and validated in this loop.
    -- This prevents malformed later JSON items from leaking raw cast errors.
    foreach v_existing_start in array v_starts
    loop
      if v_start < v_existing_start + make_interval(mins=>v_duration)
         and v_existing_start < v_end then
        raise exception using errcode='22023',message='Proposed options must not overlap';
      end if;
    end loop;
    v_starts:=array_append(v_starts,v_start);
    v_count:=v_count+1;
  end loop;

  -- Revalidate the complete set after parsing and immediately before persistence.
  -- The participant locks above may have waited long enough for a proposed time
  -- to enter the 30-minute cutoff window.
  if exists (
    select 1 from unnest(v_starts) as candidate(starts_at)
    where candidate.starts_at < pg_catalog.clock_timestamp()+interval '30 minutes'
       or candidate.starts_at > pg_catalog.clock_timestamp()+interval '90 days'
  ) then
    raise exception using errcode='22023',message='Options must be between 30 minutes and 90 days from now';
  end if;
  insert into idea_app.education_lesson_schedule_proposals(
    request_id,lesson_id,learner_user_id,teacher_user_id,timezone
  ) values (
    v_request.id,v_request.lesson_id,v_request.learner_user_id,v_request.teacher_user_id,p_timezone
  ) returning id into v_proposal;

  for v_option in select value from jsonb_array_elements(p_options)
  loop
    v_start := (v_option->>'starts_at')::timestamptz;
    insert into idea_app.education_lesson_schedule_options(proposal_id,starts_at,ends_at)
    values(v_proposal,v_start,v_start+make_interval(mins=>v_duration));
  end loop;

  select jsonb_build_object(
    'proposal_id',v_proposal,'status','pending',
    'options',coalesce(jsonb_agg(jsonb_build_object(
      'option_id',o.id,'starts_at',o.starts_at,'ends_at',o.ends_at,'timezone',p_timezone
    ) order by o.starts_at),'[]'::jsonb)
  ) into v_result
  from idea_app.education_lesson_schedule_options o
  join idea_app.education_lesson_schedule_proposals p on p.id=o.proposal_id
  where p.id=v_proposal;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_teacher_propose_education_lesson_times(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.idea_lab_teacher_propose_education_lesson_times(uuid,text,jsonb) to authenticated;

commit;
