-- Runs only against a disposable PostgreSQL service in GitHub Actions.
-- Verifies seeded rows, anonymous/authenticated read policies, and read-only grants.

DO $$
BEGIN
  IF (SELECT count(*) FROM idea_app.education_subject_categories) <> 6 THEN
    RAISE EXCEPTION 'Expected 6 active subject categories';
  END IF;
  IF (SELECT count(*) FROM idea_app.education_subjects) <> 25 THEN
    RAISE EXCEPTION 'Expected 30 active subjects';
  END IF;
  IF has_table_privilege('anon', 'idea_app.education_subject_categories', 'INSERT')
     OR has_table_privilege('anon', 'idea_app.education_subject_categories', 'UPDATE')
     OR has_table_privilege('anon', 'idea_app.education_subject_categories', 'DELETE')
     OR has_table_privilege('anon', 'idea_app.education_subjects', 'INSERT')
     OR has_table_privilege('anon', 'idea_app.education_subjects', 'UPDATE')
     OR has_table_privilege('anon', 'idea_app.education_subjects', 'DELETE') THEN
    RAISE EXCEPTION 'Anonymous role must remain read-only';
  END IF;
  IF has_table_privilege('authenticated', 'idea_app.education_subject_categories', 'INSERT')
     OR has_table_privilege('authenticated', 'idea_app.education_subject_categories', 'UPDATE')
     OR has_table_privilege('authenticated', 'idea_app.education_subject_categories', 'DELETE')
     OR has_table_privilege('authenticated', 'idea_app.education_subjects', 'INSERT')
     OR has_table_privilege('authenticated', 'idea_app.education_subjects', 'UPDATE')
     OR has_table_privilege('authenticated', 'idea_app.education_subjects', 'DELETE') THEN
    RAISE EXCEPTION 'Authenticated role must remain read-only';
  END IF;
END
$$;

SET ROLE anon;
DO $$
BEGIN
  IF (SELECT count(id) FROM idea_app.education_subject_categories) <> 6 THEN
    RAISE EXCEPTION 'Anonymous role cannot read all active categories';
  END IF;
  IF (SELECT count(id) FROM idea_app.education_subjects) <> 25 THEN
    RAISE EXCEPTION 'Anonymous role cannot read all active subjects';
  END IF;
  IF (SELECT count(name_uz) FROM idea_app.education_subject_categories WHERE slug = 'languages') <> 1 THEN
    RAISE EXCEPTION 'Anonymous role cannot read localized category names';
  END IF;
END
$$;
RESET ROLE;

UPDATE idea_app.education_subject_categories
   SET is_active = false
 WHERE slug = 'languages';

SET ROLE anon;
DO $$
BEGIN
  IF (SELECT count(id) FROM idea_app.education_subject_categories) <> 5 THEN
    RAISE EXCEPTION 'Inactive category leaked to anonymous users';
  END IF;
  IF (SELECT count(id) FROM idea_app.education_subjects) <> 25 THEN
    RAISE EXCEPTION 'Subjects of an inactive category leaked to anonymous users';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(id) FROM idea_app.education_subject_categories) <> 5 THEN
    RAISE EXCEPTION 'Authenticated role must see only active categories';
  END IF;
  IF (SELECT count(id) FROM idea_app.education_subjects) <> 25 THEN
    RAISE EXCEPTION 'Authenticated role must see only subjects in active categories';
  END IF;
END
$$;
RESET ROLE;

-- The public RPC is SECURITY INVOKER, exposes only localized catalogue labels,
-- and remains read-only for anonymous and authenticated callers.
DO $$
DECLARE
  function_oid oid := 'public.idea_lab_list_education_subject_catalog()'::regprocedure;
BEGIN
  IF NOT has_function_privilege('anon', function_oid, 'EXECUTE')
     OR NOT has_function_privilege('authenticated', function_oid, 'EXECUTE') THEN
    RAISE EXCEPTION 'Public catalogue RPC must be executable by anon and authenticated';
  END IF;
  IF EXISTS (
    SELECT 1
      FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = function_oid)) AS acl
     WHERE acl.grantee = 0
       AND acl.privilege_type = 'EXECUTE'
  ) THEN
    RAISE EXCEPTION 'PUBLIC must not retain execute privilege on catalogue RPC';
  END IF;
  IF (SELECT prosecdef FROM pg_proc WHERE oid = function_oid) THEN
    RAISE EXCEPTION 'Catalogue RPC must be SECURITY INVOKER';
  END IF;
  IF (SELECT count(*) FROM public.idea_lab_list_education_subject_catalog()) <> 25 THEN
    RAISE EXCEPTION 'Catalogue RPC must return the 25 subjects in active categories after the preceding RLS test deactivates one category';
  END IF;
END
$$;

SET ROLE anon;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.idea_lab_list_education_subject_catalog()) <> 25 THEN
    RAISE EXCEPTION 'Anonymous role cannot read active public subject catalogue';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.idea_lab_list_education_subject_catalog()) <> 25 THEN
    RAISE EXCEPTION 'Authenticated role cannot read active public subject catalogue';
  END IF;
END
$$;
RESET ROLE;
