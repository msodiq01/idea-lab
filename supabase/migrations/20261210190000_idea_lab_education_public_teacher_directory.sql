-- IDEA LAB Education: public teacher directory projection.
-- Public visibility is limited to teachers with at least one moderator-published lesson.
-- SECURITY DEFINER is intentionally narrow: fixed search_path, bounded inputs,
-- explicit projection, no private contact or moderation fields.
begin;

create or replace function public.idea_lab_list_public_education_teachers(
  p_search text default null,
  p_subject_slug text default null,
  p_limit integer default 24,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_result jsonb;
  v_total integer;
begin
  if p_limit is null or p_limit < 1 or p_limit > 48 then
    raise exception using errcode = '22023', message = 'Invalid teacher directory limit';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 10000 then
    raise exception using errcode = '22023', message = 'Invalid teacher directory offset';
  end if;
  if v_search is not null and char_length(v_search) > 80 then
    raise exception using errcode = '22023', message = 'Teacher search text is too long';
  end if;
  if p_subject_slug is not null and (
    char_length(p_subject_slug) > 80
    or p_subject_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception using errcode = '22023', message = 'Invalid teacher subject filter';
  end if;

  with eligible as (
    select
      p.user_id,
      p.display_name,
      p.subjects,
      p.bio,
      p.languages,
      p.experience_years,
      p.teaching_method,
      count(l.id)::integer as published_lesson_count,
      max(l.published_at) as latest_published_at
    from idea_app.education_profiles p
    join idea_app.education_teacher_lessons l
      on l.teacher_user_id = p.user_id
     and l.status = 'published'
     and l.published_at is not null
    where p.role = 'teacher'
      and (p_subject_slug is null or p_subject_slug = any(p.subjects))
      and (
        v_search is null
        or p.display_name ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or coalesce(p.bio, '') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or array_to_string(p.subjects, ' ') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or coalesce(p.languages, '') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
      )
    group by p.user_id, p.display_name, p.subjects, p.bio, p.languages,
      p.experience_years, p.teaching_method
  )
  select count(*)::integer into v_total from eligible;

  with eligible as (
    select
      p.user_id,
      p.display_name,
      p.subjects,
      p.bio,
      p.languages,
      p.experience_years,
      p.teaching_method,
      count(l.id)::integer as published_lesson_count,
      max(l.published_at) as latest_published_at
    from idea_app.education_profiles p
    join idea_app.education_teacher_lessons l
      on l.teacher_user_id = p.user_id
     and l.status = 'published'
     and l.published_at is not null
    where p.role = 'teacher'
      and (p_subject_slug is null or p_subject_slug = any(p.subjects))
      and (
        v_search is null
        or p.display_name ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or coalesce(p.bio, '') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or array_to_string(p.subjects, ' ') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
        or coalesce(p.languages, '') ilike '%' || replace(replace(replace(v_search, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' escape E'\\'
      )
    group by p.user_id, p.display_name, p.subjects, p.bio, p.languages,
      p.experience_years, p.teaching_method
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'display_name', e.display_name,
    'subjects', e.subjects,
    'bio', e.bio,
    'languages', e.languages,
    'experience_years', e.experience_years,
    'teaching_method', e.teaching_method,
    'published_lesson_count', e.published_lesson_count,
    'latest_published_at', e.latest_published_at
  ) order by e.published_lesson_count desc, e.latest_published_at desc, e.display_name), '[]'::jsonb)
  into v_result
  from (
    select * from eligible
    order by published_lesson_count desc, latest_published_at desc, display_name
    limit p_limit offset p_offset
  ) e;

  return jsonb_build_object(
    'items', coalesce(v_result, '[]'::jsonb),
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset
  );
end;
$function$;

revoke all on function public.idea_lab_list_public_education_teachers(text,text,integer,integer)
  from public, anon, authenticated;
grant execute on function public.idea_lab_list_public_education_teachers(text,text,integer,integer)
  to anon, authenticated;

comment on function public.idea_lab_list_public_education_teachers(text,text,integer,integer) is
  'Public-safe teacher directory. Only teachers with moderator-published lessons are listed; excludes user IDs, contact details, private evidence and moderation metadata.';

commit;
