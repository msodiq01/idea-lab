-- Runs only against a disposable PostgreSQL service in GitHub Actions.
-- The prerequisite taxonomy migration must already have been applied.

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key
);

insert into auth.users(id) values
 ('00000000-0000-4000-8000-000000000001'),
 ('00000000-0000-4000-8000-000000000002'),
 ('00000000-0000-4000-8000-000000000003'),
 ('00000000-0000-4000-8000-000000000004');

insert into idea_app.education_teacher_public_profiles (
  user_id, display_name, biography, teaching_languages, lesson_format,
  teacher_verified, publication_state, moderator_approved_at,
  teacher_consent_at, published_at
) values
 ('00000000-0000-4000-8000-000000000001','Published Teacher','Public bio',
  array['uz','en'],'individual',true,'published',now(),now(),now()),
 ('00000000-0000-4000-8000-000000000002','Private Teacher','Private bio',
  array['uz'],'group',true,'private',null,null,null),
 ('00000000-0000-4000-8000-000000000003','Unverified Teacher','Unverified bio',
  array['ru'],'both',false,'approved',now(),now(),null),
 ('00000000-0000-4000-8000-000000000004','Withdrawn Teacher','Withdrawn bio',
  array['uz'],'group',true,'withdrawn',now(),now(),null);

insert into idea_app.education_teacher_public_subjects(public_profile_id,subject_id)
select p.public_id,s.id
from idea_app.education_teacher_public_profiles p
cross join lateral (
  select id from idea_app.education_subjects where slug='mathematics' limit 1
) s
where p.display_name='Published Teacher';

DO $$
BEGIN
  IF to_regprocedure('idea_app.education_teacher_public_subject_is_visible(uuid,uuid)') IS NOT NULL THEN
    RAISE EXCEPTION 'RLS helper must not live in the API-exposed idea_app schema';
  END IF;
  IF to_regprocedure('idea_private.education_teacher_public_subject_is_visible(uuid,uuid)') IS NULL THEN
    RAISE EXCEPTION 'Private RLS helper is missing';
  END IF;
  IF NOT has_function_privilege('anon','idea_private.education_teacher_public_subject_is_visible(uuid,uuid)','EXECUTE')
     OR NOT has_function_privilege('authenticated','idea_private.education_teacher_public_subject_is_visible(uuid,uuid)','EXECUTE') THEN
    RAISE EXCEPTION 'RLS roles need execute permission for the private helper';
  END IF;
  IF has_table_privilege('anon','idea_app.education_teacher_public_profiles','INSERT')
     OR has_table_privilege('anon','idea_app.education_teacher_public_profiles','UPDATE')
     OR has_table_privilege('anon','idea_app.education_teacher_public_profiles','DELETE')
     OR has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','INSERT')
     OR has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','UPDATE')
     OR has_table_privilege('authenticated','idea_app.education_teacher_public_profiles','DELETE') THEN
    RAISE EXCEPTION 'Browser roles must not write public teacher projections';
  END IF;
  IF has_column_privilege('anon','idea_app.education_teacher_public_profiles','user_id','SELECT')
     OR has_column_privilege('anon','idea_app.education_teacher_public_profiles','teacher_verified','SELECT')
     OR has_column_privilege('anon','idea_app.education_teacher_public_profiles','publication_state','SELECT')
     OR has_column_privilege('anon','idea_app.education_teacher_public_profiles','moderator_approved_at','SELECT')
     OR has_column_privilege('anon','idea_app.education_teacher_public_profiles','teacher_consent_at','SELECT')
     OR has_column_privilege('authenticated','idea_app.education_teacher_public_profiles','user_id','SELECT')
     OR has_column_privilege('authenticated','idea_app.education_teacher_public_profiles','teacher_verified','SELECT')
     OR has_column_privilege('authenticated','idea_app.education_teacher_public_profiles','publication_state','SELECT')
     OR has_column_privilege('authenticated','idea_app.education_teacher_public_profiles','moderator_approved_at','SELECT')
     OR has_column_privilege('authenticated','idea_app.education_teacher_public_profiles','teacher_consent_at','SELECT') THEN
    RAISE EXCEPTION 'Private ownership and workflow columns must not be selectable';
  END IF;
END
$$;

SET ROLE anon;
DO $$
BEGIN
  IF (SELECT count(public_id) FROM idea_app.education_teacher_public_profiles) <> 1 THEN
    RAISE EXCEPTION 'Anonymous users must see only the published and verified profile';
  END IF;
  IF (SELECT count(public_profile_id) FROM idea_app.education_teacher_public_subjects) <> 1 THEN
    RAISE EXCEPTION 'Anonymous users must see only subjects for published profiles';
  END IF;
  IF (SELECT count(display_name) FROM idea_app.education_teacher_public_profiles WHERE display_name='Private Teacher') <> 0 THEN
    RAISE EXCEPTION 'Private profile leaked to anonymous users';
  END IF;
END
$$;
RESET ROLE;

SET ROLE authenticated;
DO $$
BEGIN
  IF (SELECT count(public_id) FROM idea_app.education_teacher_public_profiles) <> 1 THEN
    RAISE EXCEPTION 'Authenticated users must see only public published profiles';
  END IF;
END
$$;
RESET ROLE;

-- Withdrawal is reflected immediately by RLS without deleting the record.
UPDATE idea_app.education_teacher_public_profiles
   SET publication_state='withdrawn', published_at=null
 WHERE display_name='Published Teacher';

SET ROLE anon;
DO $$
BEGIN
  IF (SELECT count(public_id) FROM idea_app.education_teacher_public_profiles) <> 0 THEN
    RAISE EXCEPTION 'Withdrawn profile remained publicly visible';
  END IF;
  IF (SELECT count(public_profile_id) FROM idea_app.education_teacher_public_subjects) <> 0 THEN
    RAISE EXCEPTION 'Subject link for withdrawn profile remained publicly visible';
  END IF;
END
$$;
RESET ROLE;
