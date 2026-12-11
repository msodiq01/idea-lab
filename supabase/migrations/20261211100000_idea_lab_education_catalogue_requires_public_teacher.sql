-- Public lessons must belong to a currently published, verified, consented teacher profile.
-- Repository-only corrective migration. Apply to staging/production only with explicit authorization.
begin;

create or replace function idea_private.education_teacher_is_public(p_teacher_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, idea_app
as $function$
  select exists (
    select 1
    from idea_app.education_teacher_public_profiles p
    where p.user_id = p_teacher_user_id
      and p.publication_state = 'published'
      and p.teacher_verified = true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
  );
$function$;

revoke all on function idea_private.education_teacher_is_public(uuid)
  from public, anon, authenticated;
grant execute on function idea_private.education_teacher_is_public(uuid)
  to anon, authenticated;

drop policy if exists education_teacher_lessons_public_published_read
  on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_public_published_read
  on idea_app.education_teacher_lessons
  for select to anon, authenticated
  using (
    status = 'published'
    and published_at is not null
    and idea_private.education_teacher_is_public(teacher_user_id)
  );

create or replace function public.idea_lab_list_published_education_lessons(
  p_subject_slug text default null,
  p_limit integer default 24
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_lessons jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception using errcode='22023',message='Invalid catalogue limit';
  end if;
  if p_subject_slug is not null and (
    char_length(p_subject_slug) > 80
    or p_subject_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception using errcode='22023',message='Invalid subject filter';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'lesson_id',l.id,
    'title',l.title,
    'subject_slug',l.subject_slug,
    'summary',l.summary,
    'description',l.description,
    'level',l.level,
    'lesson_format',l.lesson_format,
    'delivery',l.delivery,
    'duration_minutes',l.duration_minutes,
    'capacity',l.capacity,
    'published_at',l.published_at
  ) order by l.published_at desc,l.title),'[]'::jsonb)
  into v_lessons
  from (
    select id,title,subject_slug,summary,description,level,lesson_format,
      delivery,duration_minutes,capacity,published_at
    from idea_app.education_teacher_lessons
    where status='published'
      and published_at is not null
      and idea_private.education_teacher_is_public(teacher_user_id)
      and (p_subject_slug is null or subject_slug=p_subject_slug)
    order by published_at desc,title
    limit p_limit
  ) l;
  return v_lessons;
end;
$function$;

revoke all on function public.idea_lab_list_published_education_lessons(text,integer)
  from public,anon,authenticated;
grant execute on function public.idea_lab_list_published_education_lessons(text,integer)
  to anon,authenticated;

comment on function public.idea_lab_list_published_education_lessons(text,integer) is
  'Public-safe SECURITY DEFINER read-only catalogue. Returns an explicit lesson allowlist only for teachers with a verified, consented, moderator-approved and published public profile; never exposes teacher owner IDs.';
comment on function idea_private.education_teacher_is_public(uuid) is
  'Narrow RLS predicate for public lesson visibility; checks verified, moderator-approved, consented and published teacher projection.';

commit;
