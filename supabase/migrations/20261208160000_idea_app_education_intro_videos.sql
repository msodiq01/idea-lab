-- IDEA LAB Education: teacher introduction / sample videos
-- Additive, isolated from private education profile fields.
-- Apply only after this migration has been reviewed and tested.

begin;

create table if not exists idea_app.education_intro_videos (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null default auth.uid()
    references auth.users(id) on delete cascade,
  teacher_display_name text not null,
  title text not null,
  description text not null default '',
  subject text not null,
  youtube_video_id text not null,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  constraint education_intro_videos_title_length
    check (char_length(trim(title)) between 3 and 140),
  constraint education_intro_videos_description_length
    check (char_length(description) <= 1200),
  constraint education_intro_videos_subject_length
    check (char_length(trim(subject)) between 2 and 100),
  constraint education_intro_videos_youtube_id
    check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  constraint education_intro_videos_status
    check (status in ('pending', 'published', 'rejected', 'archived')),
  constraint education_intro_videos_published_at
    check ((status = 'published' and published_at is not null)
        or (status <> 'published' and published_at is null))
);

create index if not exists education_intro_videos_public_feed_idx
  on idea_app.education_intro_videos (published_at desc)
  where status = 'published';

create index if not exists education_intro_videos_teacher_idx
  on idea_app.education_intro_videos (teacher_id, created_at desc);

-- Return only the signed-in teacher's own video metadata. Do not grant the
-- teacher_id column to all authenticated users merely to support owner filters.
create or replace function idea_app.idea_lab_list_my_education_intro_videos()
returns table (
  id uuid,
  title text,
  subject text,
  status text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = pg_catalog, idea_app
as $function$
  select v.id, v.title, v.subject, v.status, v.created_at
    from idea_app.education_intro_videos v
   where v.teacher_id = auth.uid()
   order by v.created_at desc
   limit 20;
$function$;
revoke all on function idea_app.idea_lab_list_my_education_intro_videos() from public, anon;
grant execute on function idea_app.idea_lab_list_my_education_intro_videos() to authenticated;

-- Snapshot only the public display name. Never expose the full private profile row.
create or replace function idea_app.set_education_intro_video_teacher_name()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, idea_app
as $$
declare
  v_name text;
begin
  select p.display_name
    into v_name
    from idea_app.education_profiles p
   where p.user_id = new.teacher_id
     and p.role = 'teacher';

  if v_name is null then
    raise exception 'A teacher profile is required before submitting an introduction video'
      using errcode = '23514';
  end if;

  new.teacher_display_name := v_name;
  return new;
end;
$$;

drop trigger if exists education_intro_video_teacher_name
  on idea_app.education_intro_videos;
create trigger education_intro_video_teacher_name
before insert on idea_app.education_intro_videos
for each row execute function idea_app.set_education_intro_video_teacher_name();

-- Keep the helper outside PostgREST's exposed idea_app schema. The schema must
-- remain absent from Supabase API "Exposed schemas"; the function returns only
-- a boolean and is callable by RLS, not as idea_app RPC.
create schema if not exists idea_private;
revoke all on schema idea_private from public;
grant usage on schema idea_private to anon, authenticated;

-- SECURITY DEFINER is limited to this boolean check. It returns no profile data.
create or replace function idea_private.is_verified_education_teacher(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, idea_app
as $$
  select exists (
    select 1
      from idea_app.education_profiles p
     where p.user_id = p_user_id
       and p.role = 'teacher'
       and p.teacher_verification_status = 'verified'
  );
$$;

revoke all on function idea_app.set_education_intro_video_teacher_name() from public, anon, authenticated;
revoke all on function idea_private.is_verified_education_teacher(uuid) from public;
grant execute on function idea_private.is_verified_education_teacher(uuid) to anon, authenticated;

alter table idea_app.education_intro_videos enable row level security;

drop policy if exists education_intro_videos_public_published
  on idea_app.education_intro_videos;
create policy education_intro_videos_public_published
  on idea_app.education_intro_videos
  for select to anon, authenticated
  using (
    status = 'published'
    and idea_private.is_verified_education_teacher(teacher_id)
  );

drop policy if exists education_intro_videos_owner_select
  on idea_app.education_intro_videos;
create policy education_intro_videos_owner_select
  on idea_app.education_intro_videos
  for select to authenticated
  using (teacher_id = (select auth.uid()));

drop policy if exists education_intro_videos_owner_insert
  on idea_app.education_intro_videos;
create policy education_intro_videos_owner_insert
  on idea_app.education_intro_videos
  for insert to authenticated
  with check (
    teacher_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
        from idea_app.education_profiles p
       where p.user_id = (select auth.uid())
         and p.role = 'teacher'
    )
  );

drop policy if exists education_intro_videos_owner_update
  on idea_app.education_intro_videos;
create policy education_intro_videos_owner_update
  on idea_app.education_intro_videos
  for update to authenticated
  using (
    teacher_id = (select auth.uid())
    and status = 'pending'
  )
  with check (
    teacher_id = (select auth.uid())
    and status = 'pending'
    and exists (
      select 1
        from idea_app.education_profiles p
       where p.user_id = (select auth.uid())
         and p.role = 'teacher'
    )
  );

drop policy if exists education_intro_videos_owner_delete
  on idea_app.education_intro_videos;
create policy education_intro_videos_owner_delete
  on idea_app.education_intro_videos
  for delete to authenticated
  using (teacher_id = (select auth.uid()) and status = 'pending');

revoke all on table idea_app.education_intro_videos from public, anon, authenticated;
grant usage on schema idea_app to anon, authenticated;
grant select (
  id, teacher_display_name, title, description, subject,
  youtube_video_id, status, created_at, updated_at, published_at
) on idea_app.education_intro_videos to anon, authenticated;
-- teacher_id is never exposed as a selectable column; owner reads use the scoped RPC above.
grant insert (title, description, subject, youtube_video_id)
  on idea_app.education_intro_videos to authenticated;
grant update (title, description, subject, youtube_video_id, updated_at)
  on idea_app.education_intro_videos to authenticated;
grant delete on idea_app.education_intro_videos to authenticated;

comment on schema idea_private is
  'Internal RLS helper schema. Do not add to Supabase PostgREST exposed schemas.';
comment on table idea_app.education_intro_videos is
  'Public teacher introduction videos. Only published videos of verified teachers are visible publicly; teacher submissions start pending. Teachers may delete only pending submissions.';

commit;
