-- Teacher public-profile consent and moderation integration tests.
-- Runs only against the disposable PostgreSQL CI database.
begin;

insert into auth.users(id) values
 ('a1000000-0000-4000-8000-000000000001'),
 ('a2000000-0000-4000-8000-000000000002');

insert into public.user_roles(user_id,role)
values ('a2000000-0000-4000-8000-000000000002','moderator');

do $$
declare
 submit_oid oid := 'public.idea_lab_submit_my_education_teacher_public_profile(boolean)'::regprocedure;
 queue_oid oid := 'public.idea_lab_list_pending_education_teacher_profiles()'::regprocedure;
 review_oid oid := 'public.idea_lab_review_education_teacher_profile(uuid,boolean,text)'::regprocedure;
 publish_oid oid := 'public.idea_lab_publish_approved_education_teacher_profile(uuid)'::regprocedure;
begin
 if has_function_privilege('anon',submit_oid,'EXECUTE')
   or has_function_privilege('anon',queue_oid,'EXECUTE')
   or has_function_privilege('anon',review_oid,'EXECUTE')
   or has_function_privilege('anon',publish_oid,'EXECUTE') then
   raise exception 'Anonymous role must not execute profile workflow RPCs';
 end if;
 if not has_function_privilege('authenticated',submit_oid,'EXECUTE')
   or not has_function_privilege('authenticated',queue_oid,'EXECUTE')
   or not has_function_privilege('authenticated',review_oid,'EXECUTE')
   or not has_function_privilege('authenticated',publish_oid,'EXECUTE') then
   raise exception 'Authenticated role must execute guarded profile workflow RPCs';
 end if;
 if has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','INSERT')
   or has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','UPDATE')
   or has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','DELETE') then
   raise exception 'Browser users must not write public profile projection directly';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);

do $$
declare profile jsonb; settings jsonb; submitted jsonb; v_public_id uuid;
begin
 begin
   perform public.idea_lab_submit_my_education_teacher_public_profile(false);
   raise exception 'Submission without explicit consent was accepted';
 exception when sqlstate '22023' then null; end;

 profile:=public.idea_lab_save_my_education_teacher_profile(
  'Moderation Test Teacher',array['mathematics'],3,'Practice-based teaching',
  'Private qualification detail','Public biography','Uzbek, English'
 );
 settings:=public.idea_lab_save_my_education_teacher_settings(
  '{"individual":{"duration":45,"delivery":"online","capacity":null}}'::jsonb,
  '{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}'::jsonb,
  'Asia/Tashkent'
 );
 submitted:=public.idea_lab_submit_my_education_teacher_public_profile(true);
 v_public_id:=(submitted->>'public_id')::uuid;
 if submitted->>'publication_state'<>'submitted' then
   raise exception 'Teacher profile was not submitted';
 end if;
 if (select teacher_verified from idea_app.education_teacher_public_profiles where public_id=v_public_id) then
   raise exception 'Unverified teacher was incorrectly marked verified';
 end if;
 if exists(
   select 1 from jsonb_object_keys(submitted) k where k in ('qualifications','teaching_method','resume_storage_path')
 ) then raise exception 'Submission RPC leaked private profile fields'; end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$
declare item record; v_id uuid;
begin
 select * into item from public.idea_lab_list_pending_education_teacher_profiles() limit 1;
 if item.public_id is null or item.display_name<>'Moderation Test Teacher' then
   raise exception 'Moderator queue did not return submitted teacher profile';
 end if;
 v_id:=item.public_id;
 if not public.idea_lab_review_education_teacher_profile(v_id,false,'Iltimos, profilingizni to‘ldiring.') then
   raise exception 'Moderator could not request profile changes';
 end if;
 if not exists(select 1 from idea_app.education_teacher_public_profiles
   where public_id=v_id and publication_state='needs_changes'
     and moderation_note='Iltimos, profilingizni to‘ldiring.') then
   raise exception 'Moderator feedback was not persisted';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$
declare state jsonb; v_id uuid;
begin
 state:=public.idea_lab_get_my_education_teacher_public_profile();
 if state->>'publication_state'<>'needs_changes'
   or state->>'moderation_note'<>'Iltimos, profilingizni to‘ldiring.' then
   raise exception 'Teacher cannot see moderation feedback';
 end if;
 v_id:=(state->>'public_id')::uuid;
 perform public.idea_lab_submit_my_education_teacher_public_profile(true);
 if (public.idea_lab_get_my_education_teacher_public_profile()->>'publication_state')<>'submitted' then
   raise exception 'Teacher resubmission did not return profile to submitted state';
 end if;
end $$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$
declare v_id uuid;
begin
 select public_id into v_id from idea_app.education_teacher_public_profiles
 where display_name='Moderation Test Teacher';
 if not public.idea_lab_review_education_teacher_profile(v_id,true,'') then
   raise exception 'Moderator approval failed';
 end if;
 begin
   perform public.idea_lab_publish_approved_education_teacher_profile(v_id);
   raise exception 'Unverified teacher was published';
 exception when sqlstate '22023' then null; end;
end $$;

reset role;
rollback;
