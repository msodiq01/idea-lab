-- Owner-only read endpoint for the teacher identity-verification state.
-- This intentionally exposes only the workflow status, never verification evidence.
begin;

create or replace function public.idea_lab_get_my_education_teacher_verification_status()
returns text
language sql
stable
security invoker
set search_path = ''
as $function$
  select ep.teacher_verification_status
  from idea_app.education_profiles ep
  where ep.user_id = auth.uid()
    and ep.role = 'teacher'
  limit 1;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_verification_status()
  from public, anon, authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_verification_status()
  to authenticated;

comment on function public.idea_lab_get_my_education_teacher_verification_status() is
  'Returns only the authenticated teacher own identity-verification workflow status; never exposes evidence or permits status changes.';

commit;
