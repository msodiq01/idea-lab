-- Teacher profile RPC integration tests. Disposable PostgreSQL only.
begin;
insert into auth.users(id) values
 ('50000000-0000-4000-8000-000000000005'),
 ('60000000-0000-4000-8000-000000000006');
do $$
declare get_oid oid := 'public.idea_lab_get_my_education_teacher_profile()'::regprocedure;
        save_oid oid := 'public.idea_lab_save_my_education_teacher_profile(text,text[],integer,text,text,text,text)'::regprocedure;
        args text;
begin
 if (select prosecdef from pg_proc where oid=get_oid) or (select prosecdef from pg_proc where oid=save_oid) then
   raise exception 'Teacher profile RPCs must be SECURITY INVOKER';
 end if;
 if has_function_privilege('anon',get_oid,'EXECUTE') or has_function_privilege('anon',save_oid,'EXECUTE') then
   raise exception 'Anonymous role must not execute teacher profile RPCs';
 end if;
 if not has_function_privilege('authenticated',get_oid,'EXECUTE') or not has_function_privilege('authenticated',save_oid,'EXECUTE') then
   raise exception 'Authenticated role must execute teacher profile RPCs';
 end if;
 select pg_get_function_arguments(save_oid) into args;
 if args ilike '%user_id%' or args ilike '%role%' or args ilike '%verification%' then
   raise exception 'Browser must not supply owner, role, or verification status';
 end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','50000000-0000-4000-8000-000000000005',true);
do $$
declare p jsonb;
begin
 if public.idea_lab_get_my_education_teacher_profile() is not null then raise exception 'New teacher should not have a profile'; end if;
 p:=public.idea_lab_save_my_education_teacher_profile(
  'Teacher One',array['mathematics','physics'],4,'Practice and discussion',
  'Teaching qualification details','A short introduction','Uzbek, English'
 );
 if p->>'display_name'<>'Teacher One' or jsonb_array_length(p->'subjects')<>2 then raise exception 'Teacher save failed'; end if;
 if p ? 'user_id' or p ? 'role' or p ? 'teacher_verification_status' then raise exception 'Private identity or verification data leaked'; end if;
 if public.idea_lab_get_my_education_teacher_profile()->>'qualifications'<>'Teaching qualification details' then raise exception 'Teacher read failed'; end if;
 p:=public.idea_lab_save_my_education_teacher_profile(
  'Teacher One Updated',array['mathematics'],5,'Updated method',
  'Updated qualifications','','Uzbek'
 );
 if p->>'display_name'<>'Teacher One Updated' or jsonb_array_length(p->'subjects')<>1 then raise exception 'Teacher update failed'; end if;
 begin
  perform public.idea_lab_save_my_education_teacher_profile('Teacher One',array['bad-subject'],1,'Method','Qualifications');
  raise exception 'Unknown subject was accepted';
 exception when sqlstate '22023' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_profile('Teacher One',array['mathematics','mathematics'],1,'Method','Qualifications');
  raise exception 'Duplicate subject was accepted';
 exception when sqlstate '22023' then null; end;
end $$;
select set_config('request.jwt.claim.sub','60000000-0000-4000-8000-000000000006',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_profile() is not null then raise exception 'Second user can see first user teacher profile'; end if;
end $$;
reset role;
rollback;
