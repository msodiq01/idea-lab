-- Add safe public teacher identity to each published lesson card.
-- The internal teacher user ID remains private; only the public profile UUID is returned.
begin;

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
declare
  v_lessons jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception using errcode = '22023', message = 'Invalid catalogue limit';
  end if;
  if p_subject_slug is not null and (
    char_length(p_subject_slug) > 80
    or p_subject_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception using errcode = '22023', message = 'Invalid subject filter';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'lesson_id', l.id,
    'title', l.title,
    'subject_slug', l.subject_slug,
    'summary', l.summary,
    'description', l.description,
    'level', l.level,
    'lesson_format', l.lesson_format,
    'delivery', l.delivery,
    'duration_minutes', l.duration_minutes,
    'capacity', l.capacity,
    'published_at', l.published_at,
    'teacher_public_id', l.teacher_public_id,
    'teacher_display_name', l.teacher_display_name
  ) order by l.published_at desc, l.title), '[]'::jsonb)
  into v_lessons
  from (
    select
      lesson.id,
      lesson.title,
      lesson.subject_slug,
      lesson.summary,
      lesson.description,
      lesson.level,
      lesson.lesson_format,
      lesson.delivery,
      lesson.duration_minutes,
      lesson.capacity,
      lesson.published_at,
      profile.public_id as teacher_public_id,
      profile.display_name as teacher_display_name
    from idea_app.education_teacher_lessons lesson
    join idea_app.education_teacher_public_profiles profile
      on profile.user_id = lesson.teacher_user_id
     and profile.publication_state = 'published'
     and profile.teacher_verified = true
     and profile.moderator_approved_at is not null
     and profile.teacher_consent_at is not null
     and profile.published_at is not null
    where lesson.status = 'published'
      and lesson.published_at is not null
      and idea_private.education_teacher_is_public(lesson.teacher_user_id)
      and (p_subject_slug is null or lesson.subject_slug = p_subject_slug)
    order by lesson.published_at desc, lesson.title
    limit p_limit
  ) l;

  return v_lessons;
end;
$function$;

revoke all on function public.idea_lab_list_published_education_lessons(text, integer)
  from public, anon, authenticated;
grant execute on function public.idea_lab_list_published_education_lessons(text, integer)
  to anon, authenticated;

comment on function public.idea_lab_list_published_education_lessons(text, integer) is
  'Public-safe lesson catalogue. Returns lesson fields and public teacher profile identity only; internal teacher user IDs and moderation workflow fields remain private.';

commit;
