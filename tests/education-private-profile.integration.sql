-- Integration tests for private teacher profiles. Run only against disposable PostgreSQL.
begin;
insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002');
insert into idea_app.education_profiles (
  user_id, role, display_name, subjects, experience_years,
  teaching_method, qualifications, teacher_verification_status
) values
  ('10000000-0000-4000-8000-000000000001', 'teacher', 'Teacher One', array['Matematika'], 4, 'Individual and group lessons', 'Private qualification record one', 'pending'),
  ('20000000-0000-4000-8000-000000000002', 'teacher', 'Teacher Two', array['Physics'], 7, 'Online lessons', 'Private qualification record two', 'verified');
do $$
begin
  if has_table_privilege('anon', 'idea_app.education_profiles', 'SELECT') then raise exception 'anon unexpectedly has SELECT on private education profiles'; end if;
  if has_column_privilege('authenticated', 'idea_app.education_profiles', 'teacher_verification_status', 'UPDATE') then raise exception 'authenticated unexpectedly has UPDATE on teacher verification'; end if;
  if has_column_privilege('authenticated', 'idea_app.education_profiles', 'user_id', 'UPDATE') then raise exception 'authenticated unexpectedly has UPDATE on profile ownership'; end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', true);
do $$
declare visible_count integer;
begin
  select count(*) into visible_count from idea_app.education_profiles;
  if visible_count <> 1 then raise exception 'teacher one should see exactly one own profile, saw %', visible_count; end if;
  if not exists (select 1 from idea_app.education_profiles where display_name = 'Teacher One' and qualifications = 'Private qualification record one') then raise exception 'owner cannot read own private profile'; end if;
  if exists (select 1 from idea_app.education_profiles where display_name = 'Teacher Two') then raise exception 'teacher one can read another user profile'; end if;
end $$;
update idea_app.education_profiles set bio = 'Updated by owner'
where user_id = '10000000-0000-4000-8000-000000000001' and role = 'teacher';
do $$
begin
  if not exists (select 1 from idea_app.education_profiles where user_id = '10000000-0000-4000-8000-000000000001' and bio = 'Updated by owner') then raise exception 'owner could not update own profile'; end if;
  begin
    update idea_app.education_profiles set teacher_verification_status = 'verified'
    where user_id = '10000000-0000-4000-8000-000000000001' and role = 'teacher';
    raise exception 'browser role unexpectedly changed teacher verification';
  exception when insufficient_privilege then null;
  end;
end $$;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
do $$
declare visible_count integer;
begin
  select count(*) into visible_count from idea_app.education_profiles;
  if visible_count <> 1 then raise exception 'teacher two should see exactly one own profile, saw %', visible_count; end if;
  if not exists (select 1 from idea_app.education_profiles where display_name = 'Teacher Two') then raise exception 'teacher two cannot read own profile'; end if;
  if exists (select 1 from idea_app.education_profiles where display_name = 'Teacher One') then raise exception 'teacher two can read another user profile'; end if;
end $$;
reset role;
rollback;
