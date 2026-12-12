-- Teacher public-profile consent and moderation integration tests.
-- Runs only against the disposable PostgreSQL CI database.
begin;

insert into auth.users(id) values
 ('a1000000-0000-4000-8000-000000000001'),
 ('a2000000-0000-4000-8000-000000000002');

insert into public.user_roles(user_id,role)
values ('a2000000-0000-4000-8000-000000000002','moderator');

do $security_test$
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
 if has_table_privilege('authenticated','public.user_roles','INSERT')
   or has_table_privilege('authenticated','public.user_roles','UPDATE')
   or has_table_privilege('authenticated','public.user_roles','DELETE') then
   raise exception 'Signed-in users must not assign or change their own moderator roles';
 end if;
 if exists (
   select 1 from pg_proc p
   where p.oid in (submit_oid,queue_oid,review_oid,publish_oid)
     and (not p.prosecdef or not coalesce(p.proconfig @> array['search_path=""'],false))
 ) then
   raise exception 'Workflow SECURITY DEFINER functions must keep an empty search_path';
 end if;
end $security_test$;

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);

do $teacher_test$
declare profile jsonb; settings jsonb; submitted jsonb; v_public_id uuid;
begin
 begin
   perform public.idea_lab_list_pending_education_teacher_profiles();
   raise exception 'Ordinary signed-in user accessed moderator queue';
 exception when sqlstate '42501' then null; end;
 begin
   perform public.idea_lab_review_education_teacher_profile('00000000-0000-4000-8000-000000000001',true,'');
   raise exception 'Ordinary signed-in user reviewed a teacher profile';
 exception when sqlstate '42501' then null; end;
 begin
   perform public.idea_lab_publish_approved_education_teacher_profile('00000000-0000-4000-8000-000000000001');
   raise exception 'Ordinary signed-in user published a teacher profile';
 exception when sqlstate '42501' then null; end;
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
 if (submitted->>'teacher_verified')::boolean then
   raise exception 'Unverified teacher was incorrectly marked verified';
 end if;
 if exists(
   select 1 from jsonb_object_keys(submitted) k where k in ('qualifications','teaching_method','resume_storage_path')
 ) then raise exception 'Submission RPC leaked private profile fields'; end if;
end $teacher_test$;

select set_config('request.jwt.claim.sub','a2000000-0000-4000-8000-000000000002',true);
do $$
declare item record; v_id uuid;
begin
 select * into item from public.idea_lab_list_pending_education_teacher_profiles() where display_name='Moderation Test Teacher' limit 1;
 if item.public_id is null or item.display_name<>'Moderation Test Teacher' then
   raise exception 'Moderator queue did not return submitted teacher profile';
 end if;
 v_id:=item.public_id;
 if not public.idea_lab_review_education_teacher_profile(v_id,false,'Iltimos, profilingizni to‘ldiring.') then
   raise exception 'Moderator could not request profile changes';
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
declare item record; v_id uuid;
begin
 select * into item from public.idea_lab_list_pending_education_teacher_profiles() where display_name='Moderation Test Teacher' limit 1;
 v_id:=item.public_id;
 if v_id is null then raise exception 'Resubmitted profile is missing from moderator queue'; end if;
 if not public.idea_lab_review_education_teacher_profile(v_id,true,'') then
   raise exception 'Moderator approval failed';
 end if;
 begin
   perform public.idea_lab_publish_approved_education_teacher_profile(v_id);
   raise exception 'Unverified teacher was published';
 exception when sqlstate '22023' then null; end;
 perform set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
 if not public.idea_lab_withdraw_my_education_teacher_public_profile() then
   raise exception 'Teacher could not withdraw public profile';
 end if;
end $$;

reset role;
do $audit_check$
declare v_profile_id uuid; v_count integer;
begin
 select public_id into v_profile_id
 from idea_app.education_teacher_public_profiles
 where user_id='a1000000-0000-4000-8000-000000000001';
 if v_profile_id is null then raise exception 'Audited public profile is missing'; end if;
 if has_table_privilege('authenticated','idea_app.education_teacher_profile_moderation_events','SELECT')
   or has_table_privilege('authenticated','idea_app.education_teacher_profile_moderation_events','INSERT')
   or has_table_privilege('authenticated','idea_app.education_teacher_profile_moderation_events','UPDATE')
   or has_table_privilege('authenticated','idea_app.education_teacher_profile_moderation_events','DELETE') then
   raise exception 'Browser users must not access the internal moderation audit table';
 end if;
 select count(*) into v_count
 from idea_app.education_teacher_profile_moderation_events
 where public_profile_id=v_profile_id;
 if v_count<>5 then raise exception 'Expected five profile lifecycle audit events, got %',v_count; end if;
 if not exists(select 1 from idea_app.education_teacher_profile_moderation_events
   where public_profile_id=v_profile_id and action='submitted'
     and actor_user_id='a1000000-0000-4000-8000-000000000001') then
   raise exception 'Teacher submission actor was not audited';
 end if;
 if not exists(select 1 from idea_app.education_teacher_profile_moderation_events
   where public_profile_id=v_profile_id and action='changes_requested'
     and actor_user_id='a2000000-0000-4000-8000-000000000002'
     and reason='Iltimos, profilingizni to‘ldiring.') then
   raise exception 'Moderator feedback and actor were not audited';
 end if;
 if not exists(select 1 from idea_app.education_teacher_profile_moderation_events
   where public_profile_id=v_profile_id and action='approved'
     and actor_user_id='a2000000-0000-4000-8000-000000000002') then
   raise exception 'Moderator approval actor was not audited';
 end if;
 if not exists(select 1 from idea_app.education_teacher_profile_moderation_events
   where public_profile_id=v_profile_id and action='withdrawn'
     and actor_user_id='a1000000-0000-4000-8000-000000000001') then
   raise exception 'Teacher withdrawal actor was not audited';
 end if;
end $audit_check$;
rollback;
