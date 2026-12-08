-- IDEA LAB Education: isolated public teacher profile projection.
-- Additive migration. Apply only after review and explicit production authorization.
begin;

create table if not exists idea_app.education_teacher_public_profiles (
  public_id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  display_name text not null,
  biography text not null default '',
  avatar_public_url text,
  teaching_languages text[] not null default '{}',
  lesson_format text not null,
  experience_years smallint,
  teacher_verified boolean not null default false,
  publication_state text not null default 'private',
  moderator_approved_at timestamptz,
  teacher_consent_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_teacher_public_name_length
    check (char_length(trim(display_name)) between 2 and 100),
  constraint education_teacher_public_bio_length
    check (char_length(biography) <= 600),
  constraint education_teacher_public_avatar_https
    check (avatar_public_url is null or avatar_public_url ~ '^https://[^[:space:]]+$'),
  constraint education_teacher_public_languages
    check (cardinality(teaching_languages) <= 8),
  constraint education_teacher_public_format
    check (lesson_format in ('individual','group','both')),
  constraint education_teacher_public_experience
    check (experience_years is null or experience_years between 0 and 60),
  constraint education_teacher_public_state
    check (publication_state in ('private','submitted','needs_changes','approved','published','suspended','withdrawn')),
  constraint education_teacher_public_publish_requirements
    check (
      publication_state <> 'published'
      or (
        teacher_verified = true
        and moderator_approved_at is not null
        and teacher_consent_at is not null
        and published_at is not null
      )
    )
);

create table if not exists idea_app.education_teacher_public_subjects (
  public_profile_id uuid not null
    references idea_app.education_teacher_public_profiles(public_id) on delete cascade,
  subject_id uuid not null
    references idea_app.education_subjects(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (public_profile_id, subject_id)
);

create index if not exists education_teacher_public_profiles_published_idx
  on idea_app.education_teacher_public_profiles (published_at desc, display_name)
  where publication_state = 'published' and teacher_verified = true;

create index if not exists education_teacher_public_subjects_subject_idx
  on idea_app.education_teacher_public_subjects (subject_id, public_profile_id);

alter table idea_app.education_teacher_public_profiles enable row level security;
alter table idea_app.education_teacher_public_subjects enable row level security;

drop policy if exists education_teacher_public_profiles_read_published
  on idea_app.education_teacher_public_profiles;
create policy education_teacher_public_profiles_read_published
  on idea_app.education_teacher_public_profiles
  for select to anon, authenticated
  using (
    publication_state = 'published'
    and teacher_verified = true
    and moderator_approved_at is not null
    and teacher_consent_at is not null
    and published_at is not null
  );

-- Keep the RLS helper in a non-API schema so PostgREST does not expose it as an RPC.
create schema if not exists idea_private;
revoke all on schema idea_private from public;
grant usage on schema idea_private to anon, authenticated;

-- SECURITY DEFINER is used only as an RLS predicate so the child policy
-- can validate its parent without granting browser roles access to private
-- publication/verification columns on the parent table.
create or replace function idea_private.education_teacher_public_subject_is_visible(
  p_public_profile_id uuid,
  p_subject_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, idea_app
as $function$
  select exists (
    select 1
      from idea_app.education_teacher_public_profiles p
     where p.public_id = p_public_profile_id
       and p.publication_state = 'published'
       and p.teacher_verified = true
       and p.moderator_approved_at is not null
       and p.teacher_consent_at is not null
       and p.published_at is not null
  )
  and exists (
    select 1
      from idea_app.education_subjects s
      join idea_app.education_subject_categories c on c.id = s.category_id
     where s.id = p_subject_id
       and s.is_active = true
       and c.is_active = true
  );
$function$;

revoke all on function idea_private.education_teacher_public_subject_is_visible(uuid, uuid)
  from public, anon, authenticated;
grant execute on function idea_private.education_teacher_public_subject_is_visible(uuid, uuid)
  to anon, authenticated;

drop policy if exists education_teacher_public_subjects_read_published
  on idea_app.education_teacher_public_subjects;
create policy education_teacher_public_subjects_read_published
  on idea_app.education_teacher_public_subjects
  for select to anon, authenticated
  using (
    idea_private.education_teacher_public_subject_is_visible(public_profile_id, subject_id)
  );

revoke all on table idea_app.education_teacher_public_profiles from public, anon, authenticated;
revoke all on table idea_app.education_teacher_public_subjects from public, anon, authenticated;
grant usage on schema idea_app to anon, authenticated;

-- Explicit public allowlist: internal owner ID, verification, moderation,
-- consent, and workflow state are never selectable by browser roles.
grant select (
  public_id, display_name, biography, avatar_public_url,
  teaching_languages, lesson_format, experience_years, published_at
) on idea_app.education_teacher_public_profiles to anon, authenticated;

grant select (public_profile_id, subject_id)
  on idea_app.education_teacher_public_subjects to anon, authenticated;

comment on table idea_app.education_teacher_public_profiles is
  'Separate public-safe projection. Browser roles can read only published, verified, moderated, consented profiles and only explicitly granted public columns.';
comment on table idea_app.education_teacher_public_subjects is
  'Public subject links for published teacher profiles; active subjects only. No direct client writes.';

commit;
