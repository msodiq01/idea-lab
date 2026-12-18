-- IDEA LAB Education: reject lesson time options after their start time.
-- Repository-only migration. Do not apply to staging/production without explicit authorization.
begin;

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
    where (s.teacher_user_id in (v_proposal.teacher_user_id,v_proposal.learner_user_id)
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

revoke all on function public.idea_lab_choose_education_lesson_time(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_choose_education_lesson_time(uuid) to authenticated;

commit;
