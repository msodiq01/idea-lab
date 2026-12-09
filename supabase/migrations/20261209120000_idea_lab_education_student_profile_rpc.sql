-- IDEA LAB Education: authenticated student-profile RPCs.
-- SECURITY INVOKER preserves Auth identity, RLS, and column-level privileges.
-- No user_id or role is accepted from the browser.
begin;

create or replace function public.idea_lab_get_my_education_student_profile()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_profile jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  select jsonb_build_object(
    'display_name', p.display_name,
    'subjects', p.subjects,
    'bio', p.bio,
    'languages', p.languages,
    'availability', p.availability,
    'learning_level', p.learning_level,
    'learning_goal', p.learning_goal,
    'updated_at', p.updated_at
  )
  into v_profile
  from idea_app.education_profiles as p
  where p.user_id = auth.uid()
    and p.role = 'student';

  return v_profile;
end;
$function$;

create or replace function public.idea_lab_save_my_education_student_profile(
  p_display_name text,
  p_subjects text[],
  p_learning_level text,
  p_learning_goal text,
  p_bio text default '',
  p_languages text default '',
  p_availability text default ''
)
returns jsonb
language plpgsql
volatile
security invoker
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_valid_subject_count integer;
  v_profile jsonb;
begin
  if v_user_id is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  if p_display_name is null or char_length(trim(p_display_name)) not between 2 and 120 then
    raise exception using errcode = '22023', message = 'Invalid student display name';
  end if;
  if p_subjects is null or cardinality(p_subjects) not between 1 and 20
     or array_position(p_subjects, null) is not null then
    raise exception using errcode = '22023', message = 'Student must select between 1 and 20 subjects';
  end if;
  if cardinality(p_subjects) <> (select count(distinct s) from unnest(p_subjects) as selected(s)) then
    raise exception using errcode = '22023', message = 'Duplicate student subjects are not allowed';
  end if;
  if p_learning_level is null or p_learning_level is null or p_learning_level not in ('beginner', 'intermediate', 'advanced') then
    raise exception using errcode = '22023', message = 'Invalid student learning level';
  end if;
  if p_learning_goal is null or char_length(trim(p_learning_goal)) not between 2 and 500 then
    raise exception using errcode = '22023', message = 'Invalid student learning goal';
  end if;
  if char_length(coalesce(p_bio, '')) > 1200
     or char_length(coalesce(p_languages, '')) > 240
     or char_length(coalesce(p_availability, '')) > 500 then
    raise exception using errcode = '22023', message = 'Student optional profile field exceeds its limit';
  end if;

  select count(distinct selected.slug)::integer
    into v_valid_subject_count
    from unnest(p_subjects) as selected(slug)
    join idea_app.education_subjects as s
      on s.slug = selected.slug and s.is_active = true
    join idea_app.education_subject_categories as c
      on c.id = s.category_id and c.is_active = true;

  if v_valid_subject_count <> cardinality(p_subjects) then
    raise exception using errcode = '22023', message = 'One or more selected subjects are not active catalogue entries';
  end if;

  insert into idea_app.education_profiles (
    user_id, role, display_name, subjects, bio, languages, availability,
    learning_level, learning_goal
  ) values (
    v_user_id, 'student', trim(p_display_name), p_subjects,
    coalesce(p_bio, ''), coalesce(p_languages, ''), coalesce(p_availability, ''),
    p_learning_level, trim(p_learning_goal)
  )
  on conflict (user_id, role) do update set
    display_name = excluded.display_name,
    subjects = excluded.subjects,
    bio = excluded.bio,
    languages = excluded.languages,
    availability = excluded.availability,
    learning_level = excluded.learning_level,
    learning_goal = excluded.learning_goal,
    updated_at = now()
  returning jsonb_build_object(
    'display_name', display_name,
    'subjects', subjects,
    'bio', bio,
    'languages', languages,
    'availability', availability,
    'learning_level', learning_level,
    'learning_goal', learning_goal,
    'updated_at', updated_at
  ) into v_profile;

  return v_profile;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_student_profile()
  from public, anon, authenticated;
revoke all on function public.idea_lab_save_my_education_student_profile(
  text, text[], text, text, text, text, text
) from public, anon, authenticated;

grant execute on function public.idea_lab_get_my_education_student_profile()
  to authenticated;
grant execute on function public.idea_lab_save_my_education_student_profile(
  text, text[], text, text, text, text, text
) to authenticated;

comment on function public.idea_lab_get_my_education_student_profile() is
  'Returns only the authenticated caller student profile. SECURITY INVOKER and RLS enforced.';
comment on function public.idea_lab_save_my_education_student_profile(text,text[],text,text,text,text,text) is
  'Creates or updates only the authenticated caller student profile. Role and owner are server-derived; verification fields are not writable. SECURITY INVOKER.';

commit;
