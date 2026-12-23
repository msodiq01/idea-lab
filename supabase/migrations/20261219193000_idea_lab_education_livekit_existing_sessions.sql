-- IDEA LAB Education: bind LiveKit rooms to the existing request-confirmed lesson sessions.
-- This migration does not create a parallel session model and does not expose session tables.

begin;

alter table idea_app.education_lesson_sessions
  add column if not exists live_started_at timestamptz,
  add column if not exists live_ended_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'idea_app.education_lesson_sessions'::regclass
      and conname = 'education_lesson_sessions_live_window_check'
  ) then
    alter table idea_app.education_lesson_sessions
      add constraint education_lesson_sessions_live_window_check
      check (
        live_ended_at is null
        or (live_started_at is not null and live_ended_at >= live_started_at)
      );
  end if;
end
$$;

comment on column idea_app.education_lesson_sessions.live_started_at is
  'Set by the verified session teacher when opening the LiveKit room.';
comment on column idea_app.education_lesson_sessions.live_ended_at is
  'Set by the verified session teacher when ending the LiveKit room.';

create or replace function idea_private.get_my_education_live_session(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_session idea_app.education_lesson_sessions%rowtype;
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode = '22023', message = 'Lesson session is required';
  end if;

  select s.* into v_session
  from idea_app.education_lesson_sessions s
  where s.id = p_session_id
    and v_user in (s.teacher_user_id, s.learner_user_id);

  if not found then
    raise exception using errcode = '42501', message = 'Lesson session is not available';
  end if;

  return jsonb_build_object(
    'session_id', v_session.id,
    'request_id', v_session.request_id,
    'starts_at', v_session.starts_at,
    'ends_at', v_session.ends_at,
    'timezone', v_session.timezone,
    'status', v_session.status,
    'live_started_at', v_session.live_started_at,
    'live_ended_at', v_session.live_ended_at,
    'teacher_verified', idea_private.education_teacher_is_public(v_session.teacher_user_id),
    'actor_role', case when v_session.teacher_user_id = v_user then 'teacher' else 'student' end
  );
end;
$function$;

create or replace function idea_private.start_my_education_live_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_session idea_app.education_lesson_sessions%rowtype;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode = '22023', message = 'Lesson session is required';
  end if;

  select s.* into v_session
  from idea_app.education_lesson_sessions s
  where s.id = p_session_id and s.teacher_user_id = v_user
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Only the lesson teacher can start this room';
  end if;
  if v_session.status <> 'scheduled' or v_session.live_ended_at is not null then
    raise exception using errcode = '55000', message = 'This lesson room is no longer available';
  end if;
  if not idea_private.education_teacher_is_public(v_user) then
    raise exception using errcode = '42501', message = 'Teacher verification is no longer active';
  end if;
  if v_now < v_session.starts_at - interval '15 minutes'
     or v_now > v_session.ends_at + interval '15 minutes' then
    raise exception using errcode = '22023', message = 'The live room opens 15 minutes before the lesson and closes 15 minutes after it ends';
  end if;

  update idea_app.education_lesson_sessions
  set live_started_at = coalesce(live_started_at, v_now)
  where id = v_session.id
  returning * into v_session;

  return jsonb_build_object(
    'session_id', v_session.id,
    'starts_at', v_session.starts_at,
    'ends_at', v_session.ends_at,
    'live_started_at', v_session.live_started_at,
    'live_ended_at', v_session.live_ended_at
  );
end;
$function$;

create or replace function idea_private.finish_my_education_live_session(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_session idea_app.education_lesson_sessions%rowtype;
  v_now timestamptz := pg_catalog.clock_timestamp();
begin
  if v_user is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;
  if p_session_id is null then
    raise exception using errcode = '22023', message = 'Lesson session is required';
  end if;

  select s.* into v_session
  from idea_app.education_lesson_sessions s
  where s.id = p_session_id and s.teacher_user_id = v_user
  for update;

  if not found then
    raise exception using errcode = '42501', message = 'Only the lesson teacher can end this room';
  end if;
  if v_session.status <> 'scheduled' or v_session.live_started_at is null then
    raise exception using errcode = '55000', message = 'This live room has not been started';
  end if;

  update idea_app.education_lesson_sessions
  set live_ended_at = coalesce(live_ended_at, v_now)
  where id = v_session.id
  returning * into v_session;

  return jsonb_build_object(
    'session_id', v_session.id,
    'live_started_at', v_session.live_started_at,
    'live_ended_at', v_session.live_ended_at
  );
end;
$function$;

revoke all on function idea_private.get_my_education_live_session(uuid) from public, anon, authenticated;
revoke all on function idea_private.start_my_education_live_session(uuid) from public, anon, authenticated;
revoke all on function idea_private.finish_my_education_live_session(uuid) from public, anon, authenticated;
grant usage on schema idea_private to authenticated;
grant execute on function idea_private.get_my_education_live_session(uuid) to authenticated;
grant execute on function idea_private.start_my_education_live_session(uuid) to authenticated;
grant execute on function idea_private.finish_my_education_live_session(uuid) to authenticated;

create or replace function public.idea_lab_get_my_education_live_session(p_session_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select idea_private.get_my_education_live_session(p_session_id);
$function$;

create or replace function public.idea_lab_start_my_education_live_session(p_session_id uuid)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $function$
  select idea_private.start_my_education_live_session(p_session_id);
$function$;

create or replace function public.idea_lab_finish_my_education_live_session(p_session_id uuid)
returns jsonb
language sql
volatile
security invoker
set search_path = ''
as $function$
  select idea_private.finish_my_education_live_session(p_session_id);
$function$;

revoke all on function public.idea_lab_get_my_education_live_session(uuid) from public, anon, authenticated;
revoke all on function public.idea_lab_start_my_education_live_session(uuid) from public, anon, authenticated;
revoke all on function public.idea_lab_finish_my_education_live_session(uuid) from public, anon, authenticated;
grant execute on function public.idea_lab_get_my_education_live_session(uuid) to authenticated;
grant execute on function public.idea_lab_start_my_education_live_session(uuid) to authenticated;
grant execute on function public.idea_lab_finish_my_education_live_session(uuid) to authenticated;

commit;
