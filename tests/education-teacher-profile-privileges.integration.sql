-- Teacher profile write privileges must support the SECURITY INVOKER RPC.
-- Column-level grants are intentional; table-level INSERT/UPDATE are not required.
-- Run in the disposable PostgreSQL integration environment.
begin;

do $$
declare
  v_column text;
  v_insert_columns text[] := array[
    'user_id','role','display_name','subjects','bio','languages','availability',
    'learning_level','learning_goal','experience_years','teaching_method',
    'qualifications','avatar_storage_path','resume_storage_path'
  ];
  v_update_columns text[] := array[
    'display_name','subjects','bio','languages','availability','learning_level',
    'learning_goal','experience_years','teaching_method','qualifications',
    'avatar_storage_path','resume_storage_path','updated_at'
  ];
begin
  if not has_schema_privilege('authenticated', 'idea_app', 'USAGE') then
    raise exception 'authenticated role must use idea_app schema';
  end if;
  if not has_table_privilege('authenticated', 'idea_app.education_profiles', 'SELECT') then
    raise exception 'authenticated role must select its RLS-filtered profile';
  end if;
  foreach v_column in array v_insert_columns loop
    if not has_column_privilege('authenticated', 'idea_app.education_profiles', v_column, 'INSERT') then
      raise exception 'authenticated role must have INSERT on permitted profile column %', v_column;
    end if;
    if has_column_privilege('anon', 'idea_app.education_profiles', v_column, 'INSERT') then
      raise exception 'anonymous role must not INSERT profile column %', v_column;
    end if;
  end loop;
  foreach v_column in array v_update_columns loop
    if not has_column_privilege('authenticated', 'idea_app.education_profiles', v_column, 'UPDATE') then
      raise exception 'authenticated role must have UPDATE on permitted profile column %', v_column;
    end if;
    if has_column_privilege('anon', 'idea_app.education_profiles', v_column, 'UPDATE') then
      raise exception 'anonymous role must not UPDATE profile column %', v_column;
    end if;
  end loop;
  if has_table_privilege('anon', 'idea_app.education_profiles', 'SELECT') then
    raise exception 'anonymous role must not SELECT teacher profiles';
  end if;
end $$;

rollback;
