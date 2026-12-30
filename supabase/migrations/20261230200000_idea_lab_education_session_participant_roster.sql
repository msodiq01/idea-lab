-- IDEA LAB Education: teacher-proposed times and confirmed lesson schedules.
-- Feature-branch migration. Staging/production application requires separate explicit authorization.
begin;

create unique index if not exists education_lesson_requests_id_scope_uidx
  on idea_app.education_lesson_requests(id,lesson_id,teacher_user_id,learner_user_id);

create unique index if not exists education_lesson_requests_id_learner_uidx
  on idea_app.education_lesson_requests(id,learner_user_id);

create table if not exists idea_app.education_scheduled_lessons (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null,
  teacher_user_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  lesson_format text not null check (lesson_format in ('individual','group','open')),
  capacity integer not null check (capacity between 1 and 100),
  status text not null default 'scheduled' check (status='scheduled'),
  created_at timestamptz not null default now(),
  constraint education_scheduled_lessons_time_order check (ends_at>starts_at),
  constraint education_scheduled_lessons_timezone check (char_length(timezone) between 1 and 80),
  constraint education_scheduled_lessons_lesson_fk
    foreign key (lesson_id,teacher_user_id)
    references idea_app.education_teacher_lessons(id,teacher_user_id) on delete restrict,
  constraint education_scheduled_lessons_id_teacher_unique unique(id,teacher_user_id)
);

create unique index if not exists education_scheduled_lessons_exact_lesson_time_uidx
  on idea_app.education_scheduled_lessons(lesson_id,starts_at,ends_at)
  where status='scheduled';
create index if not exists education_scheduled_lessons_teacher_start_idx
  on idea_app.education_scheduled_lessons(teacher_user_id,starts_at)
  where status='scheduled';

create table if not exists idea_app.education_scheduled_lesson_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null,
  teacher_user_id uuid not null,
  learner_user_id uuid not null,
  request_id uuid not null,
  status text not null default 'scheduled' check (status='scheduled'),
  created_at timestamptz not null default now(),
  constraint education_scheduled_lesson_participants_session_fk
    foreign key (session_id,teacher_user_id)
    references idea_app.education_scheduled_lessons(id,teacher_user_id) on delete restrict,
  constraint education_scheduled_lesson_participants_request_fk
    foreign key (request_id,learner_user_id)
    references idea_app.education_lesson_requests(id,learner_user_id) on delete restrict,
  constraint education_scheduled_lesson_participants_distinct_people
    check (learner_user_id<>teacher_user_id),
  constraint education_scheduled_lesson_participants_request_unique unique(request_id),
  constraint education_scheduled_lesson_participants_session_learner_unique unique(session_id,learner_user_id)
);

create index if not exists education_scheduled_lesson_participants_learner_idx
  on idea_app.education_scheduled_lesson_participants(learner_user_id,created_at desc);

create table if not exists idea_app.education_lesson_time_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  lesson_id uuid not null,
  teacher_user_id uuid not null,
  learner_user_id uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  timezone text not null,
  status text not null default 'open'
    check (status in ('open','selected','expired','withdrawn','unavailable')),
  expires_at timestamptz not null,
  session_id uuid,
  created_at timestamptz not null default now(),
  selected_at timestamptz,
  constraint education_lesson_time_proposals_time_order check (ends_at>starts_at),
  constraint education_lesson_time_proposals_timezone check (char_length(timezone) between 1 and 80),
  constraint education_lesson_time_proposals_request_fk
    foreign key (request_id,lesson_id,teacher_user_id,learner_user_id)
    references idea_app.education_lesson_requests(id,lesson_id,teacher_user_id,learner_user_id) on delete restrict,
  constraint education_lesson_time_proposals_session_fk
    foreign key (session_id,teacher_user_id)
    references idea_app.education_scheduled_lessons(id,teacher_user_id) on delete restrict,
  constraint education_lesson_time_proposals_selected_state
    check ((status='selected' and session_id is not null and selected_at is not null)
        or (status<>'selected' and session_id is null and selected_at is null))
);

create unique index if not exists education_lesson_time_proposals_one_selected_uidx
  on idea_app.education_lesson_time_proposals(request_id) where status='selected';
create unique index if not exists education_lesson_time_proposals_request_start_uidx
  on idea_app.education_lesson_time_proposals(request_id,starts_at)
  where status in ('open','selected');
create index if not exists education_lesson_time_proposals_learner_idx
  on idea_app.education_lesson_time_proposals(learner_user_id,status,starts_at);
create index if not exists education_lesson_time_proposals_teacher_idx
  on idea_app.education_lesson_time_proposals(teacher_user_id,status,starts_at);

alter table idea_app.education_scheduled_lessons enable row level security;
alter table idea_app.education_scheduled_lessons force row level security;
alter table idea_app.education_scheduled_lesson_participants enable row level security;
alter table idea_app.education_scheduled_lesson_participants force row level security;
alter table idea_app.education_lesson_time_proposals enable row level security;
alter table idea_app.education_lesson_time_proposals force row level security;

revoke all on table idea_app.education_scheduled_lessons from public,anon,authenticated;
revoke all on table idea_app.education_scheduled_lesson_participants from public,anon,authenticated;
revoke all on table idea_app.education_lesson_time_proposals from public,anon,authenticated;

create or replace function public.idea_lab_propose_education_lesson_times(
  p_request_id uuid,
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
  v_lesson idea_app.education_teacher_lessons%rowtype;
  v_option jsonb;
  v_start timestamptz;
  v_end timestamptz;
  v_timezone text;
  v_count integer:=0;
  v_result jsonb:='[]'::jsonb;
  v_id uuid;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_request_id is null or jsonb_typeof(p_options)<>'array'
     or jsonb_array_length(p_options) not between 1 and 3 then
    raise exception using errcode='22023',message='Provide one to three time options';
  end if;

  select r.teacher_user_id into v_request.teacher_user_id
  from idea_app.education_lesson_requests r
  where r.id=p_request_id and r.teacher_user_id=v_user;
  if not found then
    raise exception using errcode='P0002',message='Accepted lesson request not found';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user::text,0));
  select * into v_request
  from idea_app.education_lesson_requests r
  where r.id=p_request_id and r.teacher_user_id=v_user
  for update;
  if not found or v_request.status<>'accepted' then
    raise exception using errcode='P0002',message='Only accepted requests can be scheduled';
  end if;
  if exists(select 1 from idea_app.education_scheduled_lesson_participants p where p.request_id=v_request.id) then
    raise exception using errcode='23505',message='This request already has a scheduled lesson';
  end if;

  select * into v_lesson
  from idea_app.education_teacher_lessons l
  where l.id=v_request.lesson_id and l.teacher_user_id=v_user
    and l.status='published' and l.published_at is not null;
  if not found or not idea_private.education_teacher_is_public(v_user) then
    raise exception using errcode='42501',message='Teacher or lesson is not currently publicly eligible';
  end if;

  for v_option in select value from jsonb_array_elements(p_options)
  loop
    begin
      v_start:=(v_option->>'starts_at')::timestamptz;
    exception when others then
      raise exception using errcode='22023',message='Each option needs a valid starts_at timestamp';
    end;
    v_timezone:=v_option->>'timezone';
    if v_start is null or v_start<now()+interval '30 minutes'
       or v_start>now()+interval '90 days'
       or extract(second from v_start)<>0 then
      raise exception using errcode='22023',message='Each option must be 30 minutes to 90 days in the future, on a whole minute';
    end if;
    if v_timezone is null or not exists(
      select 1 from pg_catalog.pg_timezone_names z where z.name=v_timezone
    ) then
      raise exception using errcode='22023',message='Each option needs a valid IANA timezone';
    end if;
    v_end:=v_start+make_interval(mins=>v_lesson.duration_minutes);
    if exists(
      select 1 from idea_app.education_scheduled_lessons s
      where s.teacher_user_id=v_user and s.status='scheduled'
        and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(v_start,v_end,'[)')
        and not (
          s.lesson_id=v_request.lesson_id and s.starts_at=v_start and s.ends_at=v_end
          and v_lesson.lesson_format in ('group','open')
          and (select count(*) from idea_app.education_scheduled_lesson_participants p
               where p.session_id=s.id and p.status='scheduled')<v_lesson.capacity
        )
    ) or exists(
      select 1
      from idea_app.education_free_trial_slots s
      join idea_app.education_free_trial_bookings b on b.slot_id=s.id
      where s.teacher_user_id=v_user and b.status='booked'
        and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(v_start,v_end,'[)')
    ) then
      raise exception using errcode='23P01',message='One of the proposed times conflicts with an existing lesson';
    end if;
    if exists(
      select 1 from idea_app.education_lesson_time_proposals p
      where p.request_id=v_request.id and p.starts_at=v_start and p.status='open'
    ) then
      raise exception using errcode='23505',message='Duplicate time option';
    end if;
    v_count:=v_count+1;
  end loop;

  update idea_app.education_lesson_time_proposals
  set status='withdrawn'
  where request_id=v_request.id and status='open';

  for v_option in select value from jsonb_array_elements(p_options)
  loop
    v_start:=(v_option->>'starts_at')::timestamptz;
    v_timezone:=v_option->>'timezone';
    v_end:=v_start+make_interval(mins=>v_lesson.duration_minutes);
    insert into idea_app.education_lesson_time_proposals(
      request_id,lesson_id,teacher_user_id,learner_user_id,
      starts_at,ends_at,timezone,expires_at
    ) values (
      v_request.id,v_request.lesson_id,v_user,v_request.learner_user_id,
      v_start,v_end,v_timezone,now()+interval '48 hours'
    ) returning id into v_id;
    v_result:=v_result||jsonb_build_array(jsonb_build_object(
      'proposal_id',v_id,'starts_at',v_start,'ends_at',v_end,
      'timezone',v_timezone,'expires_at',now()+interval '48 hours','status','open'
    ));
  end loop;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_list_my_education_lesson_time_proposals()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'proposal_id',p.id,'request_id',p.request_id,'lesson_id',p.lesson_id,
    'lesson_title',l.title,'teacher_display_name',tp.display_name,
    'starts_at',p.starts_at,'ends_at',p.ends_at,'timezone',p.timezone,
    'expires_at',p.expires_at,'status',case when p.status='open' and p.expires_at<=now() then 'expired' else p.status end,
    'session_id',p.session_id
  ) order by p.created_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_time_proposals p
  join idea_app.education_teacher_lessons l on l.id=p.lesson_id
  join idea_app.education_teacher_public_profiles tp on tp.user_id=p.teacher_user_id
  where p.learner_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_list_teacher_education_lesson_time_proposals()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'proposal_id',p.id,'request_id',p.request_id,'lesson_id',p.lesson_id,
    'lesson_title',l.title,'learner_display_name',s.display_name,
    'starts_at',p.starts_at,'ends_at',p.ends_at,'timezone',p.timezone,
    'expires_at',p.expires_at,'status',case when p.status='open' and p.expires_at<=now() then 'expired' else p.status end,
    'session_id',p.session_id
  ) order by p.created_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_time_proposals p
  join idea_app.education_teacher_lessons l on l.id=p.lesson_id
  join idea_app.education_profiles s on s.user_id=p.learner_user_id and s.role='student'
  where p.teacher_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_select_education_lesson_time_proposal(p_proposal_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_proposal idea_app.education_lesson_time_proposals%rowtype;
  v_request idea_app.education_lesson_requests%rowtype;
  v_lesson idea_app.education_teacher_lessons%rowtype;
  v_session_id uuid;
  v_capacity integer;
  v_format text;
  v_count integer;
  v_existing_session uuid;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_proposal_id is null then
    raise exception using errcode='22023',message='Proposal identifier is required';
  end if;

  select p.teacher_user_id into v_proposal.teacher_user_id
  from idea_app.education_lesson_time_proposals p
  where p.id=p_proposal_id and p.learner_user_id=v_user;
  if not found then
    raise exception using errcode='P0002',message='Open time proposal not found';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_proposal.teacher_user_id::text,0));

  select * into v_proposal
  from idea_app.education_lesson_time_proposals p
  where p.id=p_proposal_id and p.learner_user_id=v_user
  for update;
  if not found then
    raise exception using errcode='P0002',message='Open time proposal not found';
  end if;

  select p.session_id into v_existing_session
  from idea_app.education_scheduled_lesson_participants p
  where p.request_id=v_proposal.request_id;
  if v_existing_session is not null then
    return jsonb_build_object('session_id',v_existing_session,'status','scheduled','already_scheduled',true);
  end if;

  if v_proposal.status<>'open' or v_proposal.expires_at<=now() then
    if v_proposal.status='open' then
      update idea_app.education_lesson_time_proposals set status='expired' where id=v_proposal.id;
    end if;
    raise exception using errcode='P0002',message='This time proposal has expired or is no longer open';
  end if;

  select * into v_request
  from idea_app.education_lesson_requests r
  where r.id=v_proposal.request_id and r.learner_user_id=v_user
  for update;
  if not found or v_request.status<>'accepted' then
    raise exception using errcode='42501',message='An accepted lesson request is required';
  end if;

  select * into v_lesson
  from idea_app.education_teacher_lessons l
  where l.id=v_proposal.lesson_id and l.teacher_user_id=v_proposal.teacher_user_id
    and l.status='published' and l.published_at is not null;
  if not found or not idea_private.education_teacher_is_public(v_proposal.teacher_user_id) then
    raise exception using errcode='42501',message='Teacher or lesson is no longer publicly eligible';
  end if;

  v_format:=v_lesson.lesson_format;
  v_capacity:=case when v_format='individual' then 1 else v_lesson.capacity end;
  if v_capacity is null or v_capacity<1 then
    raise exception using errcode='22023',message='Lesson capacity is invalid';
  end if;

  select s.id into v_session_id
  from idea_app.education_scheduled_lessons s
  where s.lesson_id=v_lesson.id and s.starts_at=v_proposal.starts_at
    and s.ends_at=v_proposal.ends_at and s.status='scheduled'
  for update;

  if v_session_id is null then
    if exists(
      select 1 from idea_app.education_scheduled_lessons s
      where s.teacher_user_id=v_proposal.teacher_user_id and s.status='scheduled'
        and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(v_proposal.starts_at,v_proposal.ends_at,'[)')
    ) or exists(
      select 1
      from idea_app.education_free_trial_slots s
      join idea_app.education_free_trial_bookings b on b.slot_id=s.id
      where s.teacher_user_id=v_proposal.teacher_user_id and b.status='booked'
        and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(v_proposal.starts_at,v_proposal.ends_at,'[)')
    ) then
      update idea_app.education_lesson_time_proposals set status='unavailable' where id=v_proposal.id;
      raise exception using errcode='23P01',message='This time is no longer available; ask the teacher for another option';
    end if;

    insert into idea_app.education_scheduled_lessons(
      lesson_id,teacher_user_id,starts_at,ends_at,timezone,lesson_format,capacity
    ) values (
      v_lesson.id,v_proposal.teacher_user_id,v_proposal.starts_at,v_proposal.ends_at,
      v_proposal.timezone,v_format,v_capacity
    ) returning id into v_session_id;
  else
    select count(*) into v_count
    from idea_app.education_scheduled_lesson_participants p
    where p.session_id=v_session_id and p.status='scheduled';
    if v_format='individual' or v_count>=v_capacity then
      update idea_app.education_lesson_time_proposals set status='unavailable' where id=v_proposal.id;
      raise exception using errcode='23P01',message='This lesson session has no remaining places';
    end if;
  end if;

  insert into idea_app.education_scheduled_lesson_participants(
    session_id,teacher_user_id,learner_user_id,request_id
  ) values (v_session_id,v_proposal.teacher_user_id,v_user,v_request.id);

  update idea_app.education_lesson_time_proposals
  set status='selected',session_id=v_session_id,selected_at=now()
  where id=v_proposal.id;
  update idea_app.education_lesson_time_proposals
  set status='withdrawn'
  where request_id=v_request.id and id<>v_proposal.id and status='open';

  return jsonb_build_object(
    'session_id',v_session_id,'status','scheduled',
    'starts_at',v_proposal.starts_at,'ends_at',v_proposal.ends_at,
    'timezone',v_proposal.timezone,'lesson_title',v_lesson.title
  );
end;
$function$;

revoke all on function public.idea_lab_propose_education_lesson_times(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_lesson_time_proposals() from public,anon,authenticated;
revoke all on function public.idea_lab_list_teacher_education_lesson_time_proposals() from public,anon,authenticated;
revoke all on function public.idea_lab_select_education_lesson_time_proposal(uuid) from public,anon,authenticated;

grant execute on function public.idea_lab_propose_education_lesson_times(uuid,jsonb) to authenticated;
grant execute on function public.idea_lab_list_my_education_lesson_time_proposals() to authenticated;
grant execute on function public.idea_lab_list_teacher_education_lesson_time_proposals() to authenticated;
grant execute on function public.idea_lab_select_education_lesson_time_proposal(uuid) to authenticated;

comment on table idea_app.education_lesson_time_proposals is
  'Private teacher time proposals for accepted lesson requests. Open proposals do not reserve calendar time.';
comment on table idea_app.education_scheduled_lessons is
  'Scheduled education sessions created only after learner selects a valid teacher time proposal.';
comment on table idea_app.education_scheduled_lesson_participants is
  'Learners attached to scheduled sessions; unique request constraint makes selection idempotent.';

-- Teacher-only participant lookup across group sessions, legacy individual sessions, and free trials.
create or replace function public.idea_lab_list_my_education_session_participants(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_teacher uuid:=auth.uid();
  v_result jsonb;
begin
  if v_teacher is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode='22023',message='Session identifier is required';
  end if;
  if not exists(
    select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher and p.role='teacher'
  ) then
    raise exception using errcode='42501',message='Teacher profile required';
  end if;

  if exists(
    select 1 from idea_app.education_scheduled_lessons s
    where s.id=p_session_id and s.teacher_user_id=v_teacher and s.status='scheduled'
  ) then
    select coalesce(jsonb_agg(jsonb_build_object(
      'user_id',p.learner_user_id,
      'display_name',coalesce(ep.display_name,'O‘quvchi')
    ) order by ep.display_name),'[]'::jsonb)
    into v_result
    from idea_app.education_scheduled_lesson_participants p
    left join idea_app.education_profiles ep
      on ep.user_id=p.learner_user_id and ep.role='student'
    where p.session_id=p_session_id
      and p.teacher_user_id=v_teacher
      and p.status='scheduled';
    return coalesce(v_result,'[]'::jsonb);
  end if;

  if exists(
    select 1 from idea_app.education_lesson_sessions s
    where s.id=p_session_id and s.teacher_user_id=v_teacher and s.status='scheduled'
  ) then
    select coalesce(jsonb_agg(jsonb_build_object(
      'user_id',s.learner_user_id,
      'display_name',coalesce(ep.display_name,'O‘quvchi')
    )),'[]'::jsonb)
    into v_result
    from idea_app.education_lesson_sessions s
    left join idea_app.education_profiles ep
      on ep.user_id=s.learner_user_id and ep.role='student'
    where s.id=p_session_id and s.teacher_user_id=v_teacher and s.status='scheduled';
    return coalesce(v_result,'[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id',b.learner_user_id,
    'display_name',coalesce(ep.display_name,'O‘quvchi')
  )),'[]'::jsonb)
  into v_result
  from idea_app.education_free_trial_bookings b
  left join idea_app.education_profiles ep
    on ep.user_id=b.learner_user_id and ep.role='student'
  where b.id=p_session_id
    and b.teacher_user_id=v_teacher
    and b.status='booked';

  if v_result='[]'::jsonb then
    raise exception using errcode='42501',message='This session is not owned by the teacher';
  end if;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_list_my_education_session_participants(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_session_participants(uuid) to authenticated;

comment on function public.idea_lab_list_my_education_session_participants(uuid) is
  'Returns only learner identities in a session owned by the authenticated teacher; used by the server to authorize LiveKit permission changes.';

commit;
