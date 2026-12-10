-- IDEA LAB Education: return only the authenticated user's existing roles.
-- SECURITY INVOKER keeps RLS and the caller's Auth identity in force.
begin;

create or replace function public.idea_lab_get_my_education_roles()
returns text[]
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_roles text[];
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  select coalesce(array_agg(p.role order by p.role), array[]::text[])
    into v_roles
    from idea_app.education_profiles as p
   where p.user_id = auth.uid()
     and p.role in ('student', 'teacher');

  return v_roles;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_roles()
  from public, anon, authenticated;
grant execute on function public.idea_lab_get_my_education_roles()
  to authenticated;

comment on function public.idea_lab_get_my_education_roles() is
  'Returns only roles attached to auth.uid(); SECURITY INVOKER and education_profiles RLS enforced.';

commit;
