begin;
-- Integration contract for LiveKit access to the existing one-to-one lesson sessions.
do $$
declare
  v_private_definer boolean;
  v_public_definer boolean;
begin
  if has_function_privilege('anon', 'public.idea_lab_get_my_education_live_session(uuid)', 'EXECUTE') then
    raise exception 'Anonymous users must not execute live-session RPCs';
  end if;
  if not has_function_privilege('authenticated', 'public.idea_lab_get_my_education_live_session(uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.idea_lab_start_my_education_live_session(uuid)', 'EXECUTE')
     or not has_function_privilege('authenticated', 'public.idea_lab_finish_my_education_live_session(uuid)', 'EXECUTE') then
    raise exception 'Authenticated participants must be able to use the live-session RPCs';
  end if;
  if has_table_privilege('authenticated', 'idea_app.education_lesson_sessions', 'SELECT')
     or has_table_privilege('authenticated', 'idea_app.education_lesson_sessions', 'UPDATE') then
    raise exception 'Live-session RPCs must not grant direct access to private lesson-session rows';
  end if;
  select p.prosecdef into v_private_definer
  from pg_proc p
  where p.oid = 'idea_private.get_my_education_live_session(uuid)'::regprocedure;
  select p.prosecdef into v_public_definer
  from pg_proc p
  where p.oid = 'public.idea_lab_get_my_education_live_session(uuid)'::regprocedure;
  if v_private_definer is distinct from true then
    raise exception 'Private live-session helper must be SECURITY DEFINER';
  end if;
  if v_public_definer is distinct from false then
    raise exception 'Public RPC wrapper must remain SECURITY INVOKER';
  end if;
end
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '', true);
do $$
begin
  begin
    perform public.idea_lab_get_my_education_live_session(gen_random_uuid());
    raise exception 'Unauthenticated live-session lookup unexpectedly succeeded';
  exception
    when sqlstate '28000' then null;
  end;
end
$$;

select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
do $$
begin
  begin
    perform public.idea_lab_get_my_education_live_session(gen_random_uuid());
    raise exception 'A non-participant unexpectedly received live-session data';
  exception
    when sqlstate '42501' then null;
  end;
end
$$;
reset role;

commit;
