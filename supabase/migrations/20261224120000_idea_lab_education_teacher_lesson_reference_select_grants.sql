-- IDEA LAB Education: allow authenticated teachers to validate selected lesson subjects.
-- The existing RLS policies still expose only active subjects/categories.
-- Column-level grants are intentionally limited to fields used by the save RPC and RLS predicates.

begin;

grant select (slug, is_active, category_id)
  on idea_app.education_subjects
  to authenticated;

grant select (id, is_active)
  on idea_app.education_subject_categories
  to authenticated;

commit;
