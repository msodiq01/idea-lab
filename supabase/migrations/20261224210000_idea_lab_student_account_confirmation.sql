-- IDEA LAB Education: expose shared Auth account confirmation to student cabinet.
-- This is account confirmation only, not legal identity verification.
begin;

create or replace function public.idea_lab_get_my_education_student_account_verification_status()
returns text
language sql
stable
security invoker
set search_path=''
as $function$
  select public.idea_lab_get_my_education_teacher_account_verification_status();
$function$;

revoke all on function public.idea_lab_get_my_education_student_account_verification_status() from public, anon;
grant execute on function public.idea_lab_get_my_education_student_account_verification_status() to authenticated;

comment on function public.idea_lab_get_my_education_student_account_verification_status() is
  'Returns the authenticated users Supabase Auth email/phone confirmation state for the student cabinet only. This is not government identity verification.';

commit;