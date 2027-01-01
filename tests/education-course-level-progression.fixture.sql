create schema auth;
create schema idea_app;

create table auth.users (
  id uuid primary key
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to authenticated;
grant execute on function auth.uid() to authenticated;

create table idea_app.education_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null
);

create table idea_app.education_courses (
  id uuid primary key,
  teacher_user_id uuid not null references auth.users(id),
  title text not null,
  subject_label text not null,
  grade_label text not null default '',
  description text not null default '',
  status text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,teacher_user_id)
);

create table idea_app.education_course_levels (
  id uuid primary key,
  course_id uuid not null references idea_app.education_courses(id) on delete cascade,
  level_number smallint not null,
  title text not null,
  description text not null default '',
  pass_score smallint not null default 70,
  created_at timestamptz not null default now(),
  unique(course_id,level_number),
  unique(id,course_id)
);

create table idea_app.education_course_groups (
  id uuid primary key,
  course_id uuid not null,
  level_id uuid not null,
  teacher_user_id uuid not null references auth.users(id),
  title text not null,
  capacity smallint not null default 20,
  status text not null,
  created_at timestamptz not null default now()
);

create table idea_app.education_course_topics (
  id uuid primary key,
  course_id uuid not null references idea_app.education_courses(id),
  level_id uuid not null references idea_app.education_course_levels(id),
  topic_number smallint not null,
  title text not null,
  description text not null default '',
  learning_objective text not null default ''
);

create table idea_app.education_course_group_sessions (
  session_id uuid primary key,
  group_id uuid not null references idea_app.education_course_groups(id),
  topic_id uuid not null references idea_app.education_course_topics(id),
  session_type text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null
);

create table idea_app.education_session_learning_progress (
  session_id uuid not null,
  session_kind text not null,
  learner_user_id uuid not null references auth.users(id),
  attendance_status text not null default 'pending',
  reinforcement_status text not null default 'pending',
  exam_status text not null default 'pending',
  best_score numeric,
  primary key(session_kind,session_id,learner_user_id)
);

create table idea_app.education_session_plans (
  session_id uuid not null,
  session_kind text not null,
  topic text not null,
  primary key(session_kind,session_id)
);

create table idea_app.education_course_group_members (
  group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  member_status text not null,
  primary key(group_id,learner_user_id)
);

create table idea_app.education_course_group_applications (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
  learner_user_id uuid not null references auth.users(id) on delete cascade,
  message text not null default '',
  status text not null default 'pending',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique(group_id,learner_user_id)
);

create table idea_app.education_course_group_schedule_rules (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
  session_type text not null,
  weekday smallint not null,
  starts_at_local time not null,
  duration_minutes smallint not null default 60
);

create table idea_app.education_teacher_public_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  publication_state text not null,
  teacher_verified boolean not null default false,
  moderator_approved_at timestamptz,
  teacher_consent_at timestamptz,
  published_at timestamptz,
  display_name text,
  avatar_public_url text
);
