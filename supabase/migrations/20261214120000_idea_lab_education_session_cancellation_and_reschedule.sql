-- IDEA LAB Education: participant cancellation and preserved rescheduling history.
-- Repository-only migration. Do not apply to staging/production without separate explicit authorization.
begin;

-- Use wall-clock timestamps so successive versions created within one transaction
-- still have a deterministic chronology for participant history projections.
alter table idea_app.education_lesson_schedule_proposals
  alter column created_at set default pg_catalog.clock_timestamp();
alter table idea_app.education_lesson_sessions
  alter column created_at set default pg_catalog.clock_timestamp();

alter table idea_app.education_lesson_schedule_proposals
  drop constraint if exists education_lesson_schedule_proposals_request_id_key,
  drop constraint if exists education_lesson_schedule_proposals_state;
alter table idea_app.education_lesson_schedule_proposals
  add constraint education_lesson_schedule_proposals_state
  check (
    (status='pending' and selected_at is null) or
    (status='selected' and selected_at is not null) or
    (status='cancelled')
  );
alter table idea_app.education_lesson_schedule_proposals
  drop constraint if exists education_lesson_schedule_proposals_status_check;
alter table idea_app.education_lesson_schedule_proposals
  add constraint education_lesson_schedule_proposals_status_check
  check (status in ('pending','selected','cancelled'));
create unique index if not exists education_lesson_schedule_proposals_one_active_request_uidx
  on idea_app.education_lesson_schedule_proposals(request_id)
  where status in ('pending','selected');

alter table idea_app.education_lesson_sessions
  drop constraint if exists education_lesson_sessions_request_id_key,
  drop constraint if exists education_lesson_sessions_proposal_id_key,
  drop constraint if exists education_lesson_sessions_option_id_key,
  drop constraint if exists education_lesson_sessions_status_check;
alter table idea_app.education_lesson_sessions
  add constraint education_lesson_sessions_status_check
  check (status in ('scheduled','cancelled'));
alter table idea_app.education_lesson_sessions
  add column if not exists cancelled_at timestamptz,
  add column if not exists cancelled_by uuid references auth.users(id) on delete restrict,
  add column if not exists cancellation_reason text not null default '';
alter table idea_app.education_lesson_sessions
  add constraint education_lesson_sessions_cancellation_state
  check (
    (status='scheduled' and cancelled_at is null and cancelled_by is null and cancellation_reason='') or
    (status='cancelled' and cancelled_at is not null and cancelled_by is not null
      and char_length(cancellation_reason) between 3 and 500)
  );
create unique index if not exists education_lesson_sessions_one_active_request_uidx
  on idea_app.education_lesson_sessions(request_id) where status='scheduled';
create unique index if not exists education_lesson_sessions_one_active_proposal_uidx
  on idea_app.education_lesson_sessions(proposal_id) where status='scheduled';
create unique index if not exists education_lesson_sessions_one_active_option_uidx
  on idea_app.education_lesson_sessions(option_id) where status='scheduled';

create table if not exists idea_app.education_lesson_session_cancellation_events (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references idea_app.education_lesson_sessions(id) on delete restrict,
  request_id uuid not null references idea_app.education_lesson_requests(id) on delete restrict,
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  reason text not null check (char_length(reason) between 3 and 500),
  created_at timestamptz not null default clock_timestamp()
);
alter table idea_app.education_lesson_session_cancellation_events enable row level security;
alter table idea_app.education_lesson_session_cancellation_events force row level security;
revoke all on table idea_app.education_lesson_session_cancellation_events from public,anon,authenticated;

create or replace function public.idea_lab_cancel_education_lesson_session(
  p_session_id uuid,
  p_reason text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_session idea_app.education_lesson_sessions%rowtype;
  v_now timestamptz;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_session_id is null or char_length(trim(coalesce(p_reason,''))) not between 3 and 500 then
    raise exception using errcode='22023',message='Provide a cancellation reason between 3 and 500 characters';
  end if;

  select * into v_session
  from idea_app.education_lesson_sessions s
  where s.id=p_session_id and v_user in (s.teacher_user_id,s.learner_user_id)
  for update;
  if not found then
    raise exception using errcode='P0002',message='Scheduled lesson not found';
  end if;
  if v_session.status <> 'scheduled' then
    raise exception using errcode='55000',message='This lesson is no longer scheduled';
  end if;
  v_now:=pg_catalog.clock_timestamp();
  if v_session.starts_at <= v_now then
    raise exception using errcode='22023',message='A lesson cannot be cancelled after it has started';
  end if;

  -- Use the same deterministic participant lock order as scheduling.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_session.teacher_user_id::text,v_session.learner_user_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_session.teacher_user_id::text,v_session.learner_user_id::text),0));

  -- Recheck after waiting for locks; time may have crossed the start boundary.
  v_now:=pg_catalog.clock_timestamp();
  if v_session.starts_at <= v_now then
    raise exception using errcode='22023',message='A lesson cannot be cancelled after it has started';
  end if;

  update idea_app.education_lesson_sessions
  set status='cancelled',cancelled_at=v_now,cancelled_by=v_user,
      cancellation_reason=trim(p_reason)
  where id=v_session.id and status='scheduled';
  if not found then
    raise exception using errcode='55000',message='This lesson is no longer scheduled';
  end if;

  update idea_app.education_lesson_schedule_proposals
  set status='cancelled'
  where id=v_session.proposal_id and status='selected';

  insert into idea_app.education_lesson_session_cancellation_events(
    session_id,request_id,actor_user_id,reason,created_at
  ) values(v_session.id,v_session.request_id,v_user,trim(p_reason),v_now);

  return jsonb_build_object(
    'session_id',v_session.id,'request_id',v_session.request_id,
    'status','cancelled','cancelled_at',v_now,'cancelled_by',v_user
  );
end;
$function$;

revoke all on function public.idea_lab_cancel_education_lesson_session(uuid,text) from public,anon,authenticated;
grant execute on function public.idea_lab_cancel_education_lesson_session(uuid,text) to authenticated;

-- Allow a fresh proposal only when every previous proposal for the accepted
-- request has been cancelled. Historical proposals and sessions remain intact.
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
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if p_request_id is null or p_timezone is null or char_length(p_timezone)>100
     or p_options is null or jsonb_typeof(p_options) is distinct from 'array'
     or not exists(select 1 from pg_catalog.pg_timezone_names z where z.name=p_timezone)
     or jsonb_array_length(p_options) not between 2 and 5 then
    raise exception using errcode='22023',message='Provide a valid timezone and 2 to 5 time options';
  end if;
  select * into v_request from idea_app.education_lesson_requests r
  where r.id=p_request_id and r.teacher_user_id=v_user for update;
  if not found or v_request.status <> 'accepted' then
    raise exception using errcode='P0002',message='Accepted lesson request not found';
  end if;
  if exists(select 1 from idea_app.education_lesson_schedule_proposals p
    where p.request_id=v_request.id and p.status in ('pending','selected')) then
    raise exception using errcode='23505',message='An active time proposal already exists for this request';
  end if;
  if exists(select 1 from idea_app.education_lesson_sessions s
    where s.request_id=v_request.id and s.status='scheduled') then
    raise exception using errcode='23505',message='This request already has a scheduled lesson';
  end if;
  select l.duration_minutes into v_duration from idea_app.education_teacher_lessons l
  where l.id=v_request.lesson_id and l.status='published' and l.published_at is not null
    and idea_private.education_teacher_is_public(v_user);
  if v_duration is null or v_duration not between 5 and 240 then
    raise exception using errcode='P0002',message='Published lesson is unavailable';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_request.teacher_user_id::text,v_request.learner_user_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_request.teacher_user_id::text,v_request.learner_user_id::text),0));
  for v_option in select value from jsonb_array_elements(p_options) loop
    if jsonb_typeof(v_option)<>'object' or coalesce(v_option->>'starts_at','')='' then
      raise exception using errcode='22023',message='Each option must include starts_at';
    end if;
    begin v_start:=(v_option->>'starts_at')::timestamptz;
    exception when others then raise exception using errcode='22023',message='Invalid option start time'; end;
    v_end:=v_start+make_interval(mins=>v_duration);
    if v_start<pg_catalog.clock_timestamp()+interval '30 minutes'
       or v_start>pg_catalog.clock_timestamp()+interval '90 days' then
      raise exception using errcode='22023',message='Options must be between 30 minutes and 90 days from now';
    end if;
    if exists(select 1 from idea_app.education_lesson_sessions s
      where s.status='scheduled'
        and (s.teacher_user_id in (v_request.teacher_user_id,v_request.learner_user_id)
          or s.learner_user_id in (v_request.teacher_user_id,v_request.learner_user_id))
        and s.starts_at<v_end and s.ends_at>v_start) then
      raise exception using errcode='23P01',message='A proposed time conflicts with an existing scheduled lesson';
    end if;
    foreach v_existing_start in array v_starts loop
      if v_start<v_existing_start+make_interval(mins=>v_duration)
         and v_existing_start<v_end then
        raise exception using errcode='22023',message='Proposed options must not overlap';
      end if;
    end loop;
    v_starts:=array_append(v_starts,v_start); v_count:=v_count+1;
  end loop;
  if exists(select 1 from unnest(v_starts) as c(starts_at)
    where c.starts_at<pg_catalog.clock_timestamp()+interval '30 minutes'
       or c.starts_at>pg_catalog.clock_timestamp()+interval '90 days') then
    raise exception using errcode='22023',message='Options must be between 30 minutes and 90 days from now';
  end if;
  insert into idea_app.education_lesson_schedule_proposals(
    request_id,lesson_id,learner_user_id,teacher_user_id,timezone
  ) values(v_request.id,v_request.lesson_id,v_request.learner_user_id,v_request.teacher_user_id,p_timezone)
  returning id into v_proposal;
  for v_option in select value from jsonb_array_elements(p_options) loop
    v_start:=(v_option->>'starts_at')::timestamptz;
    insert into idea_app.education_lesson_schedule_options(proposal_id,starts_at,ends_at)
    values(v_proposal,v_start,v_start+make_interval(mins=>v_duration));
  end loop;
  select jsonb_build_object('proposal_id',v_proposal,'status','pending',
    'options',coalesce(jsonb_agg(jsonb_build_object(
      'option_id',o.id,'starts_at',o.starts_at,'ends_at',o.ends_at,'timezone',p_timezone
    ) order by o.starts_at),'[]'::jsonb))
  into v_result from idea_app.education_lesson_schedule_options o
  join idea_app.education_lesson_schedule_proposals p on p.id=o.proposal_id
  where p.id=v_proposal;
  return v_result;
end;
$function$;

-- Project only the newest proposal and newest session per request. Old cancelled
-- rows remain queryable to privileged operators and are never deleted.
create or replace function public.idea_lab_list_my_education_lesson_requests()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,'lesson_id',r.lesson_id,'lesson_title',l.title,
    'teacher_display_name',r.teacher_display_name_snapshot,'status',r.status,
    'learner_message',r.learner_message,'teacher_response',r.teacher_response,
    'created_at',r.created_at,'decided_at',r.decided_at,'withdrawn_at',r.withdrawn_at,
    'schedule_proposal',case when sp.id is null then null else jsonb_build_object(
      'proposal_id',sp.id,'status',sp.status,'timezone',sp.timezone,
      'options',coalesce((select jsonb_agg(jsonb_build_object(
        'option_id',o.id,'starts_at',o.starts_at,'ends_at',o.ends_at,'status',o.status
      ) order by o.starts_at) from idea_app.education_lesson_schedule_options o where o.proposal_id=sp.id),'[]'::jsonb)
    ) end,
    'scheduled_session',case when ss.id is null then null else jsonb_build_object(
      'session_id',ss.id,'starts_at',ss.starts_at,'ends_at',ss.ends_at,'timezone',ss.timezone,
      'status',ss.status,'cancelled_at',ss.cancelled_at,'cancelled_by',ss.cancelled_by,
      'cancellation_reason',ss.cancellation_reason
    ) end
  ) order by r.created_at desc),'[]'::jsonb) into v_result
  from idea_app.education_lesson_requests r
  join idea_app.education_teacher_lessons l on l.id=r.lesson_id
  left join lateral (select p.* from idea_app.education_lesson_schedule_proposals p
    where p.request_id=r.id order by p.created_at desc,p.id desc limit 1) sp on true
  left join lateral (select s.* from idea_app.education_lesson_sessions s
    where s.request_id=r.id order by s.created_at desc,s.id desc limit 1) ss on true
  where r.learner_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_list_teacher_education_lesson_requests()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,'lesson_id',r.lesson_id,'lesson_title',l.title,
    'learner_display_name',s.display_name,'status',r.status,
    'learner_message',r.learner_message,'teacher_response',r.teacher_response,
    'created_at',r.created_at,'decided_at',r.decided_at,
    'schedule_proposal',case when sp.id is null then null else jsonb_build_object(
      'proposal_id',sp.id,'status',sp.status,'timezone',sp.timezone,
      'options',coalesce((select jsonb_agg(jsonb_build_object(
        'option_id',o.id,'starts_at',o.starts_at,'ends_at',o.ends_at,'status',o.status
      ) order by o.starts_at) from idea_app.education_lesson_schedule_options o where o.proposal_id=sp.id),'[]'::jsonb)
    ) end,
    'scheduled_session',case when ss.id is null then null else jsonb_build_object(
      'session_id',ss.id,'starts_at',ss.starts_at,'ends_at',ss.ends_at,'timezone',ss.timezone,
      'status',ss.status,'cancelled_at',ss.cancelled_at,'cancelled_by',ss.cancelled_by,
      'cancellation_reason',ss.cancellation_reason
    ) end
  ) order by r.created_at desc),'[]'::jsonb) into v_result
  from idea_app.education_lesson_requests r
  join idea_app.education_teacher_lessons l on l.id=r.lesson_id
  join idea_app.education_profiles s on s.user_id=r.learner_user_id and s.role='student'
  left join lateral (select p.* from idea_app.education_lesson_schedule_proposals p
    where p.request_id=r.id order by p.created_at desc,p.id desc limit 1) sp on true
  left join lateral (select ss.* from idea_app.education_lesson_sessions ss
    where ss.request_id=r.id order by ss.created_at desc,ss.id desc limit 1) ss on true
  where r.teacher_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_choose_education_lesson_time(p_option_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_proposal idea_app.education_lesson_schedule_proposals%rowtype;
  v_option idea_app.education_lesson_schedule_options%rowtype;
  v_session idea_app.education_lesson_sessions%rowtype;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_option_id is null then
    raise exception using errcode='22023',message='A time option is required';
  end if;

  select p.* into v_proposal
  from idea_app.education_lesson_schedule_proposals p
  join idea_app.education_lesson_requests r on r.id=p.request_id
  where r.learner_user_id=v_user and p.status='pending'
    and exists(select 1 from idea_app.education_lesson_schedule_options o
      where o.id=p_option_id and o.proposal_id=p.id and o.status='offered')
  for update of p;
  if not found then
    raise exception using errcode='P0002',message='Pending time proposal not found';
  end if;

  select * into v_option
  from idea_app.education_lesson_schedule_options o
  where o.id=p_option_id and o.proposal_id=v_proposal.id and o.status='offered'
  for update;
  if not found then
    raise exception using errcode='P0002',message='Offered time option not found';
  end if;

  -- A proposal can remain pending after its offered start time. Never create
  -- a newly scheduled session for a time that has already begun or passed.
  if v_option.starts_at <= pg_catalog.clock_timestamp() then
    raise exception using errcode='22023',message='This time option has already started or passed';
  end if;

  -- Same participant-scoped lock order as proposal creation.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(least(v_proposal.teacher_user_id::text,v_proposal.learner_user_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(greatest(v_proposal.teacher_user_id::text,v_proposal.learner_user_id::text),0));

  -- Locks can wait. Re-check against wall-clock time after acquiring them,
  -- because now() is fixed at transaction start and may be stale here.
  if v_option.starts_at <= pg_catalog.clock_timestamp() then
    raise exception using errcode='22023',message='This time option has already started or passed';
  end if;

  if exists (
    select 1 from idea_app.education_lesson_sessions s
    where s.status='scheduled'
      and (s.teacher_user_id in (v_proposal.teacher_user_id,v_proposal.learner_user_id)
        or s.learner_user_id in (v_proposal.teacher_user_id,v_proposal.learner_user_id))
      and s.starts_at < v_option.ends_at and s.ends_at > v_option.starts_at
  ) then
    raise exception using errcode='23P01',message='This time is no longer available because of a schedule conflict';
  end if;

  insert into idea_app.education_lesson_sessions(
    request_id,proposal_id,option_id,lesson_id,learner_user_id,teacher_user_id,
    starts_at,ends_at,timezone
  ) values (
    v_proposal.request_id,v_proposal.id,v_option.id,v_proposal.lesson_id,
    v_proposal.learner_user_id,v_proposal.teacher_user_id,
    v_option.starts_at,v_option.ends_at,v_proposal.timezone
  ) returning * into v_session;

  update idea_app.education_lesson_schedule_options
  set status=case when id=v_option.id then 'selected' else 'not_selected' end,
      selected_at=case when id=v_option.id then pg_catalog.now() else null end
  where proposal_id=v_proposal.id;
  update idea_app.education_lesson_schedule_proposals
  set status='selected',selected_at=pg_catalog.now()
  where id=v_proposal.id;

  return jsonb_build_object(
    'session_id',v_session.id,'status',v_session.status,
    'starts_at',v_session.starts_at,'ends_at',v_session.ends_at,'timezone',v_session.timezone
  );
end;
$function$;


revoke all on function public.idea_lab_teacher_propose_education_lesson_times(uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_choose_education_lesson_time(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_lesson_requests() from public,anon,authenticated;
revoke all on function public.idea_lab_list_teacher_education_lesson_requests() from public,anon,authenticated;
grant execute on function public.idea_lab_teacher_propose_education_lesson_times(uuid,text,jsonb) to authenticated;
grant execute on function public.idea_lab_choose_education_lesson_time(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_lesson_requests() to authenticated;
grant execute on function public.idea_lab_list_teacher_education_lesson_requests() to authenticated;

commit;
