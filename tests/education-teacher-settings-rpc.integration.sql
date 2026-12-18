-- Teacher lesson settings RPC integration tests. Disposable PostgreSQL only.
begin;
insert into auth.users(id) values
 ('70000000-0000-4000-8000-000000000007'),
 ('80000000-0000-4000-8000-000000000008');
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values (
 '70000000-0000-4000-8000-000000000007','teacher','Settings Teacher',
 array['mathematics'],3,'Practice','Teaching qualification'
);
do $$
declare get_oid oid := 'public.idea_lab_get_my_education_teacher_settings()'::regprocedure;
        save_oid oid := 'public.idea_lab_save_my_education_teacher_settings(jsonb,jsonb,text)'::regprocedure;
begin
 if (select prosecdef from pg_proc where oid=get_oid) or (select prosecdef from pg_proc where oid=save_oid) then
   raise exception 'Teacher settings RPCs must be SECURITY INVOKER';
 end if;
 if has_function_privilege('anon',get_oid,'EXECUTE') or has_function_privilege('anon',save_oid,'EXECUTE') then
   raise exception 'Anonymous role must not execute teacher settings RPCs';
 end if;
 if not has_function_privilege('authenticated',get_oid,'EXECUTE') or not has_function_privilege('authenticated',save_oid,'EXECUTE') then
   raise exception 'Authenticated role must execute teacher settings RPCs';
 end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-8000-000000000007',true);
do $$
declare f jsonb := '{"individual":{"duration":45,"delivery":"online","capacity":null},"group":{"duration":60,"delivery":"hybrid","capacity":8}}';
        a jsonb := '{"mon":[{"start":"09:00","end":"10:00"},{"start":"10:00","end":"11:00"}],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}';
        p jsonb;
begin
 if public.idea_lab_get_my_education_teacher_settings() is not null then raise exception 'New teacher should have no settings'; end if;
 p:=public.idea_lab_save_my_education_teacher_settings(f,a,'Asia/Tashkent');
 if p->'formats'<>f or p->'weekly_availability'<>a then raise exception 'Settings save failed'; end if;
 if public.idea_lab_get_my_education_teacher_settings()->'formats'<>f then raise exception 'Settings read failed'; end if;
 p:=public.idea_lab_save_my_education_teacher_settings('{"open":{"duration":90,"delivery":"offline","capacity":25}}','{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[{"start":"13:00","end":"14:00"}]}','Asia/Tashkent');
 if p->'formats'->'open'->>'capacity'<>'25' then raise exception 'Settings update failed'; end if;
 begin
  perform public.idea_lab_save_my_education_teacher_settings('{}','{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}','Asia/Tashkent');
  raise exception 'Invalid empty formats were accepted';
 exception when sqlstate '22023' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_settings('{"individual":{"duration":45,"delivery":"online","capacity":null}}','{"mon":[{"start":"09:00","end":"10:00"},{"start":"09:30","end":"11:00"}],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}','Asia/Tashkent');
  raise exception 'Overlapping slots were accepted';
 exception when sqlstate '22023' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_settings('{"individual":{"duration":45,"delivery":"online","capacity":null}}','{"mon":[{"start":"11:00","end":"10:00"}],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}','Asia/Tashkent');
  raise exception 'Invalid time range was accepted';
 exception when sqlstate '22023' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_settings('{"group":{"duration":60,"delivery":"online","capacity":40}}','{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}','Asia/Tashkent');
  raise exception 'Invalid group capacity was accepted';
 exception when sqlstate '22023' then null; end;
end $$;
select set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000008',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_settings() is not null then raise exception 'Second user can see first user settings'; end if;
 begin
  perform public.idea_lab_save_my_education_teacher_settings('{}','{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}','Asia/Tashkent');
  raise exception 'User without teacher profile could save settings';
 exception when sqlstate 'P0002' then null; end;
end $$;
reset role;
rollback;
