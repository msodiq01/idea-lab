-- Integration test for the current user's Education role lookup.
-- Runs after the profile table and role lookup RPC migrations on a disposable DB.
begin;

insert into auth.users (id) values
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');

insert into idea_app.education_profiles
  (user_id, role, display_name, subjects, learning_level, learning_goal)
values
  ('11111111-1111-4111-8111-111111111111', 'student', 'Test Student', array['mathematics'], 'beginner', 'Learn algebra');

insert into idea_app.education_profiles
  (user_id, role, display_name, subjects, experience_years, teaching_method, qualifications)
values
  ('11111111-1111-4111-8111-111111111111', 'teacher', 'Test Teacher', array['mathematics'], 3, 'Practical lessons', 'Teaching certificate');

insert into idea_app.education_profiles
  (user_id, role, display_name, subjects, learning_level, learning_goal)
values
  ('22222222-2222-4222-8222-222222222222', 'student', 'Other Student', array['physics'], 'beginner', 'Learn physics');

do $$
begin
  if not has_function_privilege('authenticated', 'public.idea_lab_get_my_education_roles()', 'EXECUTE') then
    raise exception 'authenticated must be able to execute the role lookup';
  end if;
  if has_function_privilege('anon', 'public.idea_lab_get_my_education_roles()', 'EXECUTE') then
    raise exception 'anon must not be able to execute the role lookup';
  end if;
  if (select prosecdef from pg_proc where oid = 'public.idea_lab_get_my_education_roles()'::regprocedure) then
    raise exception 'role lookup must remain SECURITY INVOKER';
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);

do $$
declare
  actual text[];
begin
  actual := public.idea_lab_get_my_education_roles();
  if actual is distinct from array['student','teacher']::text[] then
    raise exception 'expected both own roles, got %', actual;
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);

do $$
declare
  actual text[];
begin
  actual := public.idea_lab_get_my_education_roles();
  if actual is distinct from array['student']::text[] then
    raise exception 'expected only second user student role, got %', actual;
  end if;
end;
$$;

reset role;
rollback;
