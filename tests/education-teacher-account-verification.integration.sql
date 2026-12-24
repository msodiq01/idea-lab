-- Account confirmation is automatic but is not legal identity verification.
begin;
insert into auth.users(id,email_confirmed_at,phone_confirmed_at) values
 ('72000000-0000-4000-8000-000000000001',now(),null),
 ('72000000-0000-4000-8000-000000000002',null,now()),
 ('72000000-0000-4000-8000-000000000003',null,null);
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,teacher_verification_status
) values
 ('72000000-0000-4000-8000-000000000001','teacher','Email Confirmed',array['english'],1,'Guided practice','Private qualification','unverified'),
 ('72000000-0000-4000-8000-000000000002','teacher','Phone Confirmed',array['english'],1,'Guided practice','Private qualification','unverified'),
 ('72000000-0000-4000-8000-000000000003','teacher','Unconfirmed',array['english'],1,'Guided practice','Private qualification','unverified');

do $$
declare fn oid := 'public.idea_lab_get_my_education_teacher_account_verification_status()'::regprocedure;
begin
 if not (select prosecdef from pg_proc where oid=fn) then
   raise exception 'Account confirmation RPC must be SECURITY DEFINER to read Auth confirmation metadata';
 end if;
 if has_function_privilege('anon',fn,'EXECUTE') or has_function_privilege('public',fn,'EXECUTE') then
   raise exception 'Anonymous/public roles must not execute account confirmation RPC';
 end if;
 if not has_function_privilege('authenticated',fn,'EXECUTE') then
   raise exception 'Authenticated role must execute account confirmation RPC';
 end if;
 if has_column_privilege('authenticated','idea_app.education_profiles','teacher_verification_status','UPDATE') then
   raise exception 'Authenticated users must not update legal identity verification status';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000001',true);
do $$ begin
 if public.idea_lab_get_my_education_teacher_account_verification_status()<>'verified' then
   raise exception 'Email-confirmed account should be automatically verified';
 end if;
 if public.idea_lab_get_my_education_teacher_verification_status()<>'unverified' then
   raise exception 'Account confirmation must not upgrade legal identity status';
 end if;
end $$;

select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000002',true);
do $$ begin
 if public.idea_lab_get_my_education_teacher_account_verification_status()<>'verified' then
   raise exception 'Phone-confirmed account should be automatically verified';
 end if;
 if public.idea_lab_get_my_education_teacher_verification_status()<>'unverified' then
   raise exception 'Phone confirmation must not upgrade legal identity status';
 end if;
end $$;

select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000003',true);
do $$ begin
 if public.idea_lab_get_my_education_teacher_account_verification_status()<>'pending' then
   raise exception 'Unconfirmed account should remain pending';
 end if;
end $$;
reset role;
rollback;
