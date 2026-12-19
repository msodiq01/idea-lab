create or replace function idea_app.is_education_session_applicant(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'pg_catalog', 'idea_app'
as $function$
  select exists (
    select 1
      from idea_app.education_session_enrollments e
     where e.session_id = p_session_id
       and e.student_id = (select auth.uid())
       and (select auth.uid()) is not null
  );
$function$;

revoke all on function idea_app.is_education_session_applicant(uuid)
  from public, anon;
grant execute on function idea_app.is_education_session_applicant(uuid)
  to authenticated;

drop policy if exists education_sessions_applicant_select
  on idea_app.education_sessions;

create policy education_sessions_applicant_select
  on idea_app.education_sessions
  for select
  to authenticated
  using ((select idea_app.is_education_session_applicant(id)));