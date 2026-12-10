-- IDEA LAB Education: authenticated teacher-profile RPCs.
-- SECURITY INVOKER keeps Auth identity, RLS and column grants in force.
-- Additive repository migration; apply to staging only after review.
begin;

create or replace function public.idea_lab_get_my_education_teacher_profile()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare v_profile jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = '28000', message = 'Authentication required';
  end if;

  select jsonb_build_object(
    'display_name', p.display_name,
    'subjects', p.subjects,
    'bio', p.bio,
    'languages', p.languages,
    'experience_years', p.experience_years,
    'teaching_method', p.teaching_method,
    'qualifications', p.qualifications,
    'updated_at', p.updated_at
  )
  into v_profile
  from idea_app.education_profiles p
  where p.user_id = auth.uid() and p.role = 'teacher';

  return v_profile;
end;
$function$;

create or replace function public.idea_lab_save_my_education_teacher_profile(
  p_display_name text,
  p_subjects text[],
  p_experience_years integer,
  p_teaching_method text,
  p_qualifications text,
  p_bio text default '',
  p_languages text default ''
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
  if p_display_name is null or char_length(trim(p_display_name)) not between 2 and 100 then
    raise exception using errcode = '22023', message = 'Invalid teacher display name';
  end if;
  if p_subjects is null or cardinality(p_subjects) not between 1 and 20
     or array_position(p_subjects, null) is not null
     or cardinality(p_subjects) <> (select count(distinct s) from unnest(p_subjects) as selected(s)) then
    raise exception using errcode = '22023', message = 'Teacher must select 1 to 20 unique subjects';
  end if;
  if p_experience_years is null or p_experience_years not between 0 and 60 then
    raise exception using errcode = '22023', message = 'Invalid teacher experience';
  end if;
  if p_teaching_method is null or char_length(trim(p_teaching_method)) not between 2 and 300 then
    raise exception using errcode = '22023', message = 'Invalid teaching method';
  end if;
  if p_qualifications is null or char_length(trim(p_qualifications)) not between 2 and 1500 then
    raise exception using errcode = '22023', message = 'Invalid teacher qualifications';
  end if;
  if char_length(coalesce(p_bio,'')) > 600 or char_length(coalesce(p_languages,'')) > 240 then
    raise exception using errcode = '22023', message = 'Teacher optional profile field exceeds its limit';
  end if;

  select count(distinct selected.slug)::integer into v_valid_subject_count
  from unnest(p_subjects) as selected(slug)
  join idea_app.education_subjects s on s.slug=selected.slug and s.is_active=true
  join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true;
  if v_valid_subject_count <> cardinality(p_subjects) then
    raise exception using errcode = '22023', message = 'One or more selected subjects are not active catalogue entries';
  end if;

  insert into idea_app.education_profiles (
    user_id, role, display_name, subjects, bio, languages,
    experience_years, teaching_method, qualifications
  ) values (
    v_user_id, 'teacher', trim(p_display_name), p_subjects,
    coalesce(p_bio,''), coalesce(p_languages,''),
    p_experience_years, trim(p_teaching_method), trim(p_qualifications)
  )
  on conflict (user_id, role) do update set
    display_name=excluded.display_name,
    subjects=excluded.subjects,
    bio=excluded.bio,
    languages=excluded.languages,
    experience_years=excluded.experience_years,
    teaching_method=excluded.teaching_method,
    qualifications=excluded.qualifications,
    updated_at=now()
  returning jsonb_build_object(
    'display_name', display_name, 'subjects', subjects, 'bio', bio,
    'languages', languages, 'experience_years', experience_years,
    'teaching_method', teaching_method, 'qualifications', qualifications,
    'updated_at', updated_at
  ) into v_profile;

  return v_profile;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_profile() from public, anon, authenticated;
revoke all on function public.idea_lab_save_my_education_teacher_profile(text,text[],integer,text,text,text,text) from public, anon, authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_profile() to authenticated;
grant execute on function public.idea_lab_save_my_education_teacher_profile(text,text[],integer,text,text,text,text) to authenticated;

comment on function public.idea_lab_get_my_education_teacher_profile() is
  'Returns only the authenticated caller teacher profile; SECURITY INVOKER and RLS enforced.';
comment on function public.idea_lab_save_my_education_teacher_profile(text,text[],integer,text,text,text,text) is
  'Creates or updates only the authenticated caller teacher profile. Owner, role and verification status are server-controlled.';

commit;
