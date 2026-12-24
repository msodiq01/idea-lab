-- Owner-only teacher verification status read endpoint.
begin;
insert into auth.users(id) values
 ('71000000-0000-4000-8000-000000000001'),
 ('71000000-0000-4000-8000-000000000002'),
 ('71000000-0000-4000-8000-000000000003');
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,teacher_verification_status
) values
 ('71000000-0000-4000-8000-000000000001','teacher','Unverified Teacher',array['english'],1,'Guided practice','Private qualification','unverified'),
 ('71000000-0000-4000-8000-000000000002','teacher','Pending Teacher',array['english'],1,'Guided practice','Private qualification','pending'),
 ('71000000-0000-4000-8000-000000000003','teacher','Verified Teacher',array['english'],1,'Guided practice','Private qualification','verified');

do $$
declare fn oid := 'public.idea_lab_get_my_education_teacher_verification_status()'::regprocedure;
begin
 if (select prosecdef from pg_proc where oid=fn) then
   raise exception 'Verification status RPC must remain SECURITY INVOKER';
 end if;
 if has_function_privilege('anon',fn,'EXECUTE') then
   raise exception 'Anonymous role must not execute owner verification status RPC';
 end if;
 if not has_function_privilege('authenticated',fn,'EXECUTE') then
   raise exception 'Authenticated role must execute owner verification status RPC';
 end if;
 if has_column_privilege('authenticated','idea_app.education_profiles','teacher_verification_status','UPDATE') then
   raise exception 'Authenticated users must not update verification status';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000001',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_verification_status()<>'unverified' then
   raise exception 'Owner did not receive unverified status';
 end if;
end $$;

select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000002',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_verification_status()<>'pending' then
   raise exception 'Owner did not receive pending status';
 end if;
end $$;

select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000003',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_verification_status()<>'verified' then
   raise exception 'Owner did not receive verified status';
 end if;
end $$;
reset role;
rollback;
