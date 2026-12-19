create or replace function idea_app.is_education_session_enrolled(p_session_id uuid)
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
       and e.status = 'confirmed'
  );
$function$;