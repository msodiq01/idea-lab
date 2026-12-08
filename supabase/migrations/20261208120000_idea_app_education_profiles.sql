-- IDEA LAB Education & Science role-specific profiles
-- Additive migration. Repository draft only; do not mark applied until reviewed
-- and tested against the intended Supabase project.
begin;

create table if not exists idea_app.education_profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null,
  display_name text not null,
  subjects text[] not null default '{}',
  bio text not null default '',
  languages text not null default '',
  availability text not null default '',
  learning_level text,
  learning_goal text,
  experience_years integer,
  teaching_method text,
  qualifications text,
  avatar_storage_path text,
  resume_storage_path text,
  teacher_verification_status text not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, role),
  constraint education_profiles_role_check check (role in ('student','teacher')),
  constraint education_profiles_name_length check (char_length(trim(display_name)) between 2 and 120),
  constraint education_profiles_bio_length check (char_length(bio) <= 1200),
  constraint education_profiles_subjects_count check (cardinality(subjects) between 1 and 20),
  constraint education_profiles_subject_length check (char_length(array_to_string(subjects, ',')) <= 1600),
  constraint education_profiles_student_fields check (
    role <> 'student' or (
      learning_level is not null
      and learning_level in ('beginner','intermediate','advanced')
      and char_length(trim(coalesce(learning_goal,''))) between 2 and 500
      and experience_years is null
      and teaching_method is null
      and qualifications is null
      and resume_storage_path is null
    )
  ),
  constraint education_profiles_teacher_fields check (
    role <> 'teacher' or (
      experience_years is not null
      and experience_years between 0 and 60
      and char_length(trim(coalesce(teaching_method,''))) between 2 and 300
      and char_length(trim(coalesce(qualifications,''))) between 2 and 1500
      and learning_level is null
      and learning_goal is null
    )
  ),
  constraint education_profiles_verification_check check (
    teacher_verification_status in ('unverified','pending','verified','rejected')
  ),
  constraint education_profiles_avatar_path check (
    avatar_storage_path is null or (
      avatar_storage_path like user_id::text || '/avatars/%'
      and avatar_storage_path ~ '^[0-9a-f-]{36}/avatars/[0-9a-f-]{36}\.(jpg|png|webp)$'
    )
  ),
  constraint education_profiles_resume_path check (
    resume_storage_path is null or (
      role = 'teacher'
      and resume_storage_path like user_id::text || '/project-files/%'
      and resume_storage_path ~ '^[0-9a-f-]{36}/project-files/[0-9a-f-]{36}\.pdf$'
    )
  )
);

create index if not exists education_profiles_role_created_idx
  on idea_app.education_profiles (role, created_at desc);

alter table idea_app.education_profiles enable row level security;

drop policy if exists education_profiles_select_own on idea_app.education_profiles;
create policy education_profiles_select_own
  on idea_app.education_profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists education_profiles_insert_own on idea_app.education_profiles;
create policy education_profiles_insert_own
  on idea_app.education_profiles
  for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists education_profiles_update_own on idea_app.education_profiles;
create policy education_profiles_update_own
  on idea_app.education_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table idea_app.education_profiles from public, anon, authenticated;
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

comment on table idea_app.education_profiles is
  'Separate learner/teacher profiles linked to IDEA LAB Auth user; each user may hold both roles. Teacher verification is not user-editable.';

commit;
