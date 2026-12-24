-- Student cabinet account confirmation delegates to the shared Auth-only status.
begin;
insert into auth.users(id,email_confirmed_at,phone_confirmed_at)
values ('72000000-0000-4000-8000-000000000004',now(),null);

do $$
declare fn oid := 'public.idea_lab_get_my_education_student_account_verification_status()'::regprocedure;
begin
  if (select prosecdef from pg_proc where oid=fn) then
    raise exception 'Student wrapper must remain SECURITY INVOKER';
  end if;
  if has_function_privilege('anon',fn,'EXECUTE') then
    raise exception 'Anonymous users must not execute student account status RPC';
  end if;
  if not has_function_privilege('authenticated',fn,'EXECUTE') then
    raise exception 'Authenticated users must execute student account status RPC';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','72000000-0000-4000-8000-000000000004',true);
do $$
begin
  if public.idea_lab_get_my_education_student_account_verification_status()<>'verified' then
    raise exception 'Confirmed student email must return verified';
  end if;
end $$;
reset role;
rollback;