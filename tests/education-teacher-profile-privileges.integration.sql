-- Teacher profile write privileges must support the SECURITY INVOKER RPC.
-- Run in the disposable PostgreSQL integration environment.
begin;

do $$
begin
  if not has_schema_privilege('authenticated', 'idea_app', 'USAGE') then
    raise exception 'authenticated role must use idea_app schema';
  end if;
  if not has_table_privilege('authenticated', 'idea_app.education_profiles', 'SELECT') then
    raise exception 'authenticated role must select its RLS-filtered profile';
  end if;
  if not has_table_privilege('authenticated', 'idea_app.education_profiles', 'INSERT') then
    raise exception 'authenticated role must insert through the SECURITY INVOKER profile RPC';
  end if;
  if not has_table_privilege('authenticated', 'idea_app.education_profiles', 'UPDATE') then
    raise exception 'authenticated role must update through the SECURITY INVOKER profile RPC';
  end if;
  if has_table_privilege('anon', 'idea_app.education_profiles', 'SELECT')
     or has_table_privilege('anon', 'idea_app.education_profiles', 'INSERT')
     or has_table_privilege('anon', 'idea_app.education_profiles', 'UPDATE') then
    raise exception 'anonymous role must not access teacher profiles';
  end if;
end $$;

rollback;
