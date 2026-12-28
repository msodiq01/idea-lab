-- Teacher identity request lifecycle and owner isolation.
begin;
insert into auth.users(id,email_confirmed_at,phone_confirmed_at) values
 ('73000000-0000-4000-8000-000000000001',now(),null),
 ('73000000-0000-4000-8000-000000000002',now(),null),
 ('73000000-0000-4000-8000-000000000003',null,null);
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications,teacher_verification_status
) values
 ('73000000-0000-4000-8000-000000000001','teacher','Identity Request One',array['english'],1,'Guided practice','Private qualification','unverified'),
 ('73000000-0000-4000-8000-000000000002','teacher','Identity Request Two',array['english'],1,'Guided practice','Private qualification','unverified'),
 ('73000000-0000-4000-8000-000000000003','teacher','Unconfirmed Request',array['english'],1,'Guided practice','Private qualification','unverified');

do $$
declare submit_fn oid := 'public.idea_lab_submit_my_education_teacher_identity_verification()'::regprocedure;
declare internal_submit_fn oid := 'idea_private.submit_my_education_teacher_identity_verification()'::regprocedure;
declare review_fn oid := 'public.idea_lab_get_my_education_teacher_identity_review()'::regprocedure;
begin
 if (select prosecdef from pg_proc where oid=submit_fn) then
   raise exception 'Public identity submit wrapper must remain SECURITY INVOKER';
 end if;
 if not (select prosecdef from pg_proc where oid=internal_submit_fn) then
   raise exception 'Private identity submit implementation must be SECURITY DEFINER';
 end if;
 if has_function_privilege('anon',internal_submit_fn,'EXECUTE') then
   raise exception 'Anonymous role must not execute private identity submit';
 end if;
 if has_function_privilege('anon',submit_fn,'EXECUTE') then
   raise exception 'Anonymous role must not submit identity requests';
 end if;
 if not has_function_privilege('authenticated',submit_fn,'EXECUTE') then
   raise exception 'Authenticated users must submit own identity requests';
 end if;
 if has_column_privilege('authenticated','idea_app.education_profiles','teacher_verification_status','UPDATE') then
   raise exception 'Browser must not update legal identity status directly';
 end if;
 if (select prosecdef from pg_proc where oid=review_fn) then
   raise exception 'Identity status read must remain SECURITY INVOKER';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000001',true);
do $$
declare result jsonb;
begin
 result:=public.idea_lab_submit_my_education_teacher_identity_verification();
 if result->>'status'<>'pending' then raise exception 'Owner submission did not enter pending'; end if;
 if public.idea_lab_get_my_education_teacher_identity_review()->>'status'<>'pending' then
   raise exception 'Owner cannot read own pending identity status';
 end if;
end $$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000002',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_identity_review()->>'status'<>'unverified' then
   raise exception 'One user can read another user identity state';
 end if;
end $$;

select set_config('request.jwt.claim.sub','73000000-0000-4000-8000-000000000003',true);
do $$
begin
 begin
  perform public.idea_lab_submit_my_education_teacher_identity_verification();
  raise exception 'Unconfirmed account unexpectedly submitted identity request';
 exception when insufficient_privilege then
  null;
 end;
end $$;
reset role;
rollback;
