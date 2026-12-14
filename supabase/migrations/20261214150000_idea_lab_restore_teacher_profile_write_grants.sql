-- IDEA LAB Education: restore least-privilege teacher profile write grants.
-- The table migration defines these grants, but staging privilege inspection found
-- that authenticated had SELECT only. Keep SECURITY INVOKER + RLS as the boundary.
begin;

grant usage on schema idea_app to authenticated;
grant select on table idea_app.education_profiles to authenticated;
grant insert (
  user_id, role, display_name, subjects, bio, languages, availability,
  learning_level, learning_goal, experience_years, teaching_method,
  qualifications, avatar_storage_path, resume_storage_path
) on idea_app.education_profiles to authenticated;
grant update (
  display_name, subjects, bio, languages, availability, learning_level,
  learning_goal, experience_years, teaching_method, qualifications,
  avatar_storage_path, resume_storage_path, updated_at
) on idea_app.education_profiles to authenticated;

commit;
