-- Student profile RPC integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users (id) values
 ('30000000-0000-4000-8000-000000000003'),
 ('40000000-0000-4000-8000-000000000004');

do $$
declare
  get_oid oid := 'public.idea_lab_get_my_education_student_profile()'::regprocedure;
  save_oid oid := 'public.idea_lab_save_my_education_student_profile(text,text[],text,text,text,text,text)'::regprocedure;
  args text;
begin
  if (select prosecdef from pg_proc where oid=get_oid) or
     (select prosecdef from pg_proc where oid=save_oid) then
    raise exception 'Student profile RPCs must be SECURITY INVOKER';
  end if;
  if has_function_privilege('anon',get_oid,'EXECUTE') or has_function_privilege('anon',save_oid,'EXECUTE') then
    raise exception 'Anonymous role must not execute private student profile RPCs';
  end if;
  if not has_function_privilege('authenticated',get_oid,'EXECUTE') or not has_function_privilege('authenticated',save_oid,'EXECUTE') then
    raise exception 'Authenticated role must execute student profile RPCs';
  end if;
  select pg_get_function_arguments(save_oid) into args;
  if args ilike '%user_id%' or args ilike '%role%' then
    raise exception 'Browser must not supply profile owner or role';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000003',true);

do $$
declare profile jsonb;
begin
  if public.idea_lab_get_my_education_student_profile() is not null then
    raise exception 'New user should not have a student profile yet';
  end if;
  profile := public.idea_lab_save_my_education_student_profile(
    'Student One', array['mathematics','english-language'], 'beginner',
    'Learn mathematics and English', 'A short bio', 'Uzbek, English', 'Weekday evenings'
  );
  if profile->>'display_name' <> 'Student One' then raise exception 'Student profile save did not return saved display name'; end if;
  if jsonb_array_length(profile->'subjects') <> 2 then raise exception 'Student profile save did not retain subjects'; end if;
  if profile ? 'user_id' or profile ? 'role' or profile ? 'teacher_verification_status' then
    raise exception 'Student RPC returned private identity or verification fields';
  end if;
  if public.idea_lab_get_my_education_student_profile()->>'learning_goal' <> 'Learn mathematics and English' then
    raise exception 'Student profile read did not return saved profile';
  end if;

  profile := public.idea_lab_save_my_education_student_profile(
    'Student One Updated', array['mathematics'], 'intermediate',
    'Prepare for an exam', '', '', ''
  );
  if profile->>'display_name' <> 'Student One Updated' then raise exception 'Student profile update failed'; end if;
  if jsonb_array_length(profile->'subjects') <> 1 then raise exception 'Student profile update did not replace subjects'; end if;

  begin
    perform public.idea_lab_save_my_education_student_profile(
      'Student One', array['not-a-real-subject'], 'beginner', 'Learn something'
    );
    raise exception 'Inactive or unknown catalogue subject was accepted';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.idea_lab_save_my_education_student_profile(
      'Student One', array['mathematics','mathematics'], 'beginner', 'Learn something'
    );
    raise exception 'Duplicate subject was accepted';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.idea_lab_save_my_education_student_profile(
      'Student One', array['mathematics'], 'expert', 'Learn something'
    );
    raise exception 'Invalid learning level was accepted';
  exception when sqlstate '22023' then null;
  end;
end $$;

select set_config('request.jwt.claim.sub','40000000-0000-4000-8000-000000000004',true);
do $$
begin
  if public.idea_lab_get_my_education_student_profile() is not null then
    raise exception 'Second user can see first user student profile';
  end if;
end $$;

reset role;
rollback;
