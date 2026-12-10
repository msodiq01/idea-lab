-- IDEA LAB Education: teacher public-profile consent and moderation workflow.
-- Repository migration only. Do not apply to any Supabase project without explicit authorization.
begin;

alter table idea_app.education_teacher_public_profiles
  add column if not exists moderation_note text not null default '';

create or replace function public.idea_lab_submit_my_education_teacher_public_profile(
  p_public_consent boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_profile idea_app.education_profiles%rowtype;
  v_settings idea_app.education_teacher_settings%rowtype;
  v_public_id uuid;
  v_format text;
  v_languages text[];
  v_language text;
  v_subject_ids uuid[];
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  if p_public_consent is distinct from true then
    raise exception using errcode='22023', message='Explicit public profile consent is required';
  end if;

  select * into v_profile
  from idea_app.education_profiles
  where user_id=v_user_id and role='teacher'
  for update;
  if not found then
    raise exception using errcode='P0002', message='Teacher profile required';
  end if;

  if exists (
    select 1 from idea_app.education_teacher_public_profiles p
    where p.user_id=v_user_id
      and p.publication_state not in ('private','needs_changes','withdrawn')
  ) then
    raise exception using errcode='55000', message='Public profile is already under review or published; withdraw it before resubmitting';
  end if;

  select * into v_settings
  from idea_app.education_teacher_settings
  where user_id=v_user_id;
  if not found or jsonb_typeof(v_settings.formats)<>'object' then
    raise exception using errcode='22023', message='Teacher lesson format settings are required';
  end if;

  if (v_settings.formats ? 'individual') and
     (v_settings.formats ? 'group' or v_settings.formats ? 'open') then
    v_format := 'both';
  elsif v_settings.formats ? 'individual' then
    v_format := 'individual';
  elsif v_settings.formats ? 'group' or v_settings.formats ? 'open' then
    v_format := 'group';
  else
    raise exception using errcode='22023', message='At least one lesson format is required';
  end if;

  select coalesce(array_agg(n.code order by n.code),array[]::text[])
  into v_languages
  from (
    select distinct case lower(trim(lang.part))
      when 'uzbek' then 'uz' when 'o‘zbek' then 'uz' when 'ozbek' then 'uz'
      when 'russian' then 'ru' when 'русский' then 'ru'
      when 'english' then 'en' when 'turkish' then 'tr' when 'türkçe' then 'tr'
      when 'arabic' then 'ar' when 'spanish' then 'es' when 'french' then 'fr'
      when 'german' then 'de' when 'chinese' then 'zh' when 'japanese' then 'ja'
      when 'korean' then 'ko' else lower(trim(lang.part)) end as code
    from regexp_split_to_table(coalesce(v_profile.languages,''), '[,;]+') as lang(part)
    where trim(lang.part)<>''
  ) n;

  if cardinality(v_languages)>8 or exists (
    select 1 from unnest(v_languages) x where x !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$'
  ) then
    raise exception using errcode='22023', message='Teacher languages must be valid language codes or supported language names';
  end if;

  select array_agg(s.id order by s.name_uz) into v_subject_ids
  from idea_app.education_subjects s
  join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true
  where s.slug=any(v_profile.subjects) and s.is_active=true;
  if coalesce(cardinality(v_subject_ids),0)=0
     or cardinality(v_subject_ids)<>cardinality(v_profile.subjects) then
    raise exception using errcode='22023', message='Teacher subjects must all be active catalogue entries';
  end if;

  insert into idea_app.education_teacher_public_profiles(
    user_id,display_name,biography,avatar_public_url,teaching_languages,
    lesson_format,experience_years,teacher_verified,publication_state,
    moderator_approved_at,teacher_consent_at,published_at
  ) values (
    v_user_id,trim(v_profile.display_name),left(coalesce(v_profile.bio,''),600),
    null,v_languages,v_format,v_profile.experience_years,
    v_profile.teacher_verification_status='verified','submitted',
    null,now(),null
  )
  on conflict(user_id) do update set
    display_name=excluded.display_name,
    biography=excluded.biography,
    avatar_public_url=null,
    teaching_languages=excluded.teaching_languages,
    lesson_format=excluded.lesson_format,
    experience_years=excluded.experience_years,
    teacher_verified=excluded.teacher_verified,
    publication_state='submitted',
    moderator_approved_at=null,
    teacher_consent_at=now(),
    published_at=null,
    moderation_note='',
    updated_at=now()
  returning public_id into v_public_id;

  delete from idea_app.education_teacher_public_subjects
  where public_profile_id=v_public_id;
  insert into idea_app.education_teacher_public_subjects(public_profile_id,subject_id)
  select v_public_id, unnest(v_subject_ids);

  select jsonb_build_object(
    'public_id',p.public_id,'publication_state',p.publication_state,
    'teacher_verified',p.teacher_verified,'teacher_consent_at',p.teacher_consent_at
  ) into v_result
  from idea_app.education_teacher_public_profiles p
  where p.public_id=v_public_id;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_list_pending_education_teacher_profiles()
returns table(
  public_id uuid, publication_state text, display_name text, biography text,
  teaching_languages text[], lesson_format text, experience_years smallint,
  subjects text[], submitted_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=auth.uid() and ur.role in ('admin','moderator')
  ) then
    raise exception using errcode='42501', message='Moderator access required';
  end if;

  return query
  select p.public_id,p.publication_state,p.display_name,p.biography,
    p.teaching_languages,p.lesson_format,p.experience_years,
    coalesce(array_agg(s.name_uz order by s.name_uz) filter(where s.id is not null),array[]::text[]),
    p.created_at
  from idea_app.education_teacher_public_profiles p
  left join idea_app.education_teacher_public_subjects ps on ps.public_profile_id=p.public_id
  left join idea_app.education_subjects s on s.id=ps.subject_id
  where p.publication_state in ('submitted','approved')
  group by p.public_id
  order by p.updated_at asc
  limit 100;
end;
$function$;

create or replace function public.idea_lab_review_education_teacher_profile(
  p_public_id uuid,
  p_approve boolean,
  p_note text default ''
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare v_count integer; v_note text:=trim(coalesce(p_note,''));
begin
  if auth.uid() is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=auth.uid() and ur.role in ('admin','moderator')
  ) then
    raise exception using errcode='42501', message='Moderator access required';
  end if;
  if p_approve is null then
    raise exception using errcode='22023', message='Review decision is required';
  end if;
  if not p_approve and char_length(v_note) not between 5 and 1000 then
    raise exception using errcode='22023', message='Moderator feedback must be 5 to 1000 characters';
  end if;

  update idea_app.education_teacher_public_profiles
  set publication_state=case when p_approve then 'approved' else 'needs_changes' end,
      moderator_approved_at=case when p_approve then now() else null end,
      moderation_note=case when p_approve then '' else v_note end,
      published_at=null,
      updated_at=now()
  where public_id=p_public_id and publication_state='submitted'
    and user_id<>auth.uid();
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002', message='Pending teacher profile not found or moderator cannot review own profile';
  end if;
  return true;
end;
$function$;

create or replace function public.idea_lab_publish_approved_education_teacher_profile(
  p_public_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare v_count integer;
begin
  if auth.uid() is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=auth.uid() and ur.role in ('admin','moderator')
  ) then
    raise exception using errcode='42501', message='Moderator access required';
  end if;

  update idea_app.education_teacher_public_profiles p
  set teacher_verified=(ep.teacher_verification_status='verified'),
      publication_state='published',
      published_at=now(),
      updated_at=now()
  from idea_app.education_profiles ep
  where p.public_id=p_public_id
    and ep.user_id=p.user_id and ep.role='teacher'
    and p.publication_state='approved'
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and ep.teacher_verification_status='verified'
    and exists(
      select 1 from idea_app.education_teacher_lessons l
      where l.teacher_user_id=p.user_id and l.status='published' and l.published_at is not null
    )
    and p.user_id<>auth.uid();
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='22023', message='Profile needs verified identity, consent, moderator approval and at least one published lesson';
  end if;
  return true;
end;
$function$;


create or replace function public.idea_lab_get_my_education_teacher_public_profile()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  select jsonb_build_object(
    'public_id',p.public_id,'publication_state',p.publication_state,
    'teacher_consent_at',p.teacher_consent_at,'moderation_note',p.moderation_note,
    'moderator_approved_at',p.moderator_approved_at,'published_at',p.published_at
  ) into v_result
  from idea_app.education_teacher_public_profiles p
  where p.user_id=auth.uid();
  return v_result;
end;
$function$;

create or replace function public.idea_lab_withdraw_my_education_teacher_public_profile()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare v_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  update idea_app.education_teacher_public_profiles
  set publication_state='withdrawn',teacher_consent_at=null,published_at=null,
      moderation_note='',updated_at=now()
  where user_id=auth.uid()
    and publication_state in ('submitted','needs_changes','approved','published');
  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_public_profile() from public,anon,authenticated;
revoke all on function public.idea_lab_withdraw_my_education_teacher_public_profile() from public,anon,authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_public_profile() to authenticated;
grant execute on function public.idea_lab_withdraw_my_education_teacher_public_profile() to authenticated;

revoke all on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) from public,anon,authenticated;
revoke all on function public.idea_lab_list_pending_education_teacher_profiles() from public,anon,authenticated;
revoke all on function public.idea_lab_review_education_teacher_profile(uuid,boolean,text) from public,anon,authenticated;
revoke all on function public.idea_lab_publish_approved_education_teacher_profile(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) to authenticated;
grant execute on function public.idea_lab_list_pending_education_teacher_profiles() to authenticated;
grant execute on function public.idea_lab_review_education_teacher_profile(uuid,boolean,text) to authenticated;
grant execute on function public.idea_lab_publish_approved_education_teacher_profile(uuid) to authenticated;

comment on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) is
 'Submits the authenticated teacher public-safe profile projection only with explicit consent; does not expose private qualifications or documents.';
comment on function public.idea_lab_publish_approved_education_teacher_profile(uuid) is
 'Moderator-only final publication gate requiring verified identity, recorded consent, approval and at least one published lesson.';

commit;
