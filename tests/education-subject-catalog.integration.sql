BEGIN;

-- Runs only against a disposable PostgreSQL service in GitHub Actions.
-- Verifies seeded rows, anonymous/authenticated read policies, and read-only grants.

DO $$
BEGIN
  IF (SELECT count(*) FROM idea_app.education_subject_categories) <> 6 THEN
    RAISE EXCEPTION 'Expected 6 active subject categories';
  END IF;
  IF (SELECT count(*) FROM idea_app.education_subjects) <> 30 THEN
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
  IF (SELECT count(id) FROM idea_app.education_subjects) <> 30 THEN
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

-- Restore the seeded catalogue for the next integration test file.
ROLLBACK;
