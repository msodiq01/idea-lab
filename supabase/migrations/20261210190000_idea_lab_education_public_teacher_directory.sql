-- IDEA LAB Education: public teacher directory over the existing verified public projection.
-- A teacher is visible only after identity verification, moderator approval,
-- explicit public-profile consent, publication, and at least one published lesson.
-- SECURITY DEFINER is narrow, read-only and returns an explicit public allowlist.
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
      p.public_id,
      p.display_name,
      p.biography,
      p.avatar_public_url,
      p.teaching_languages,
      p.lesson_format,
      p.experience_years,
      array_agg(distinct s.name_uz order by s.name_uz)
        filter (where s.id is not null) as subjects,
      count(distinct l.id)::integer as published_lesson_count,
      max(l.published_at) as latest_published_at
    from idea_app.education_teacher_public_profiles p
    join idea_app.education_teacher_lessons l
      on l.teacher_user_id = p.user_id
     and l.status = 'published'
     and l.published_at is not null
    left join idea_app.education_teacher_public_subjects ps
      on ps.public_profile_id = p.public_id
    left join idea_app.education_subjects s
      on s.id = ps.subject_id and s.is_active = true
    where p.publication_state = 'published'
      and p.teacher_verified = true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
      and (p_subject_slug is null or exists (
        select 1
        from idea_app.education_teacher_public_subjects fps
        join idea_app.education_subjects fs on fs.id = fps.subject_id
        join idea_app.education_subject_categories fc on fc.id = fs.category_id
        where fps.public_profile_id = p.public_id
          and fs.slug = p_subject_slug
          and fs.is_active = true
          and fc.is_active = true
      ))
      and (
        v_search is null
        or position(lower(v_search) in lower(p.display_name)) > 0
        or position(lower(v_search) in lower(coalesce(p.biography, ''))) > 0
        or position(lower(v_search) in lower(array_to_string(p.teaching_languages, ' '))) > 0
        or exists (
          select 1
          from unnest(p.teaching_languages) as language(code)
          where lower(split_part(language.code, '-', 1)) = case lower(v_search)
            when 'english' then 'en'
            when 'uzbek' then 'uz'
            when 'russian' then 'ru'
            when 'turkish' then 'tr'
            when 'arabic' then 'ar'
            when 'spanish' then 'es'
            when 'french' then 'fr'
            when 'german' then 'de'
            when 'chinese' then 'zh'
            when 'japanese' then 'ja'
            when 'korean' then 'ko'
            else '__no_language_match__'
          end
        )
        or exists (
          select 1
          from idea_app.education_teacher_public_subjects sps
          join idea_app.education_subjects ss on ss.id = sps.subject_id
          where sps.public_profile_id = p.public_id
            and ss.is_active = true
            and (
              position(lower(v_search) in lower(ss.name_uz)) > 0
              or position(lower(v_search) in lower(ss.slug)) > 0
            )
        )
      )
    group by p.public_id, p.user_id, p.display_name, p.biography,
      p.avatar_public_url, p.teaching_languages, p.lesson_format, p.experience_years
  )
  select count(*)::integer into v_total from eligible;

  with eligible as (
    select
      p.public_id,
      p.display_name,
      p.biography,
      p.avatar_public_url,
      p.teaching_languages,
      p.lesson_format,
      p.experience_years,
      array_agg(distinct s.name_uz order by s.name_uz)
        filter (where s.id is not null) as subjects,
      count(distinct l.id)::integer as published_lesson_count,
      max(l.published_at) as latest_published_at
    from idea_app.education_teacher_public_profiles p
    join idea_app.education_teacher_lessons l
      on l.teacher_user_id = p.user_id
     and l.status = 'published'
     and l.published_at is not null
    left join idea_app.education_teacher_public_subjects ps
      on ps.public_profile_id = p.public_id
    left join idea_app.education_subjects s
      on s.id = ps.subject_id and s.is_active = true
    where p.publication_state = 'published'
      and p.teacher_verified = true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
      and (p_subject_slug is null or exists (
        select 1
        from idea_app.education_teacher_public_subjects fps
        join idea_app.education_subjects fs on fs.id = fps.subject_id
        join idea_app.education_subject_categories fc on fc.id = fs.category_id
        where fps.public_profile_id = p.public_id
          and fs.slug = p_subject_slug
          and fs.is_active = true
          and fc.is_active = true
      ))
      and (
        v_search is null
        or position(lower(v_search) in lower(p.display_name)) > 0
        or position(lower(v_search) in lower(coalesce(p.biography, ''))) > 0
        or position(lower(v_search) in lower(array_to_string(p.teaching_languages, ' '))) > 0
        or exists (
          select 1
          from unnest(p.teaching_languages) as language(code)
          where lower(split_part(language.code, '-', 1)) = case lower(v_search)
            when 'english' then 'en'
            when 'uzbek' then 'uz'
            when 'russian' then 'ru'
            when 'turkish' then 'tr'
            when 'arabic' then 'ar'
            when 'spanish' then 'es'
            when 'french' then 'fr'
            when 'german' then 'de'
            when 'chinese' then 'zh'
            when 'japanese' then 'ja'
            when 'korean' then 'ko'
            else '__no_language_match__'
          end
        )
        or exists (
          select 1
          from idea_app.education_teacher_public_subjects sps
          join idea_app.education_subjects ss on ss.id = sps.subject_id
          where sps.public_profile_id = p.public_id
            and ss.is_active = true
            and (
              position(lower(v_search) in lower(ss.name_uz)) > 0
              or position(lower(v_search) in lower(ss.slug)) > 0
            )
        )
      )
    group by p.public_id, p.user_id, p.display_name, p.biography,
      p.avatar_public_url, p.teaching_languages, p.lesson_format, p.experience_years
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'teacher_id', e.public_id,
    'display_name', e.display_name,
    'biography', e.biography,
    'avatar_public_url', e.avatar_public_url,
    'teaching_languages', e.teaching_languages,
    'lesson_format', e.lesson_format,
    'experience_years', e.experience_years,
    'subjects', e.subjects,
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

create or replace function public.idea_lab_get_public_education_teacher(
  p_teacher_public_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if p_teacher_public_id is null then
    raise exception using errcode = '22023', message = 'Teacher profile identifier is required';
  end if;

  select jsonb_build_object(
    'teacher', jsonb_build_object(
      'teacher_id', p.public_id,
      'display_name', p.display_name,
      'biography', p.biography,
      'avatar_public_url', p.avatar_public_url,
      'teaching_languages', p.teaching_languages,
      'lesson_format', p.lesson_format,
      'experience_years', p.experience_years,
      'subjects', (
        select coalesce(jsonb_agg(s.name_uz order by s.name_uz), '[]'::jsonb)
        from idea_app.education_teacher_public_subjects ps
        join idea_app.education_subjects s on s.id = ps.subject_id
        join idea_app.education_subject_categories c on c.id = s.category_id
        where ps.public_profile_id = p.public_id
          and s.is_active = true
          and c.is_active = true
      )
    ),
    'lessons', (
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
        'published_at', l.published_at
      ) order by l.published_at desc, l.title), '[]'::jsonb)
      from idea_app.education_teacher_lessons l
      where l.teacher_user_id = p.user_id
        and l.status = 'published'
        and l.published_at is not null
    )
  )
  into v_result
  from idea_app.education_teacher_public_profiles p
  where p.public_id = p_teacher_public_id
    and p.publication_state = 'published'
    and p.teacher_verified = true
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and p.published_at is not null
    and exists (
      select 1
      from idea_app.education_teacher_lessons l
      where l.teacher_user_id = p.user_id
        and l.status = 'published'
        and l.published_at is not null
    );

  return v_result;
end;
$function$;

revoke all on function public.idea_lab_get_public_education_teacher(uuid)
  from public, anon, authenticated;
grant execute on function public.idea_lab_get_public_education_teacher(uuid)
  to anon, authenticated;

comment on function public.idea_lab_list_public_education_teachers(text,text,integer,integer) is
  'Public-safe teacher directory. Requires verified, moderated, consented and published public profile plus at least one published lesson; returns no internal owner ID or private workflow data.';

commit;
