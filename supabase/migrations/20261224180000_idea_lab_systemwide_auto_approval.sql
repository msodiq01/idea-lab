-- IDEA LAB: replace routine moderator queues with validated automatic approval.
-- Identity, consent, ownership and publication requirements remain enforced.
begin;

-- 1) Teacher public profiles: auto-publish only after verified identity,
-- explicit public consent, complete catalogue data (legacy validator), and
-- at least one already-published lesson.
alter function public.idea_lab_submit_my_education_teacher_public_profile(boolean)
  rename to idea_lab_submit_my_education_teacher_public_profile_legacy;

create or replace function public.idea_lab_submit_my_education_teacher_public_profile(
  p_public_consent boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user_id uuid:=auth.uid();
  v_result jsonb;
  v_public_id uuid;
  v_verified boolean;
begin
  if v_user_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_public_consent is distinct from true then
    raise exception using errcode='22023',message='Explicit public profile consent is required';
  end if;

  select ep.teacher_verification_status='verified'
    into v_verified
  from idea_app.education_profiles ep
  where ep.user_id=v_user_id and ep.role='teacher';

  if coalesce(v_verified,false) is not true then
    raise exception using errcode='42501',message='Shaxsni tasdiqlash yakunlanmaguncha ommaviy profil e’lon qilinmaydi.';
  end if;
  if not exists (
    select 1 from idea_app.education_teacher_lessons l
    where l.teacher_user_id=v_user_id and l.status='published' and l.published_at is not null
  ) then
    raise exception using errcode='42501',message='Avval kamida bitta darsni e’lon qiling.';
  end if;

  v_result:=public.idea_lab_submit_my_education_teacher_public_profile_legacy(p_public_consent);
  v_public_id:=(v_result->>'public_id')::uuid;

  update idea_app.education_teacher_public_profiles p
  set teacher_verified=true,
      publication_state='published',
      moderator_approved_at=now(),
      published_at=now(),
      moderation_note='',
      updated_at=now()
  where p.public_id=v_public_id and p.user_id=v_user_id
    and p.teacher_consent_at is not null;

  if not found then
    raise exception using errcode='55000',message='Public profile could not be automatically published';
  end if;

  return (select jsonb_build_object(
    'public_id',p.public_id,
    'publication_state',p.publication_state,
    'teacher_verified',p.teacher_verified,
    'teacher_consent_at',p.teacher_consent_at,
    'published_at',p.published_at,
    'approval_method','automatic'
  ) from idea_app.education_teacher_public_profiles p where p.public_id=v_public_id);
end;
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_public_profile_legacy(boolean) from public,anon,authenticated;
revoke all on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) from public,anon;
grant execute on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) to authenticated;

comment on column idea_app.education_teacher_public_profiles.moderator_approved_at is
  'Legacy approval timestamp retained for compatibility; in automatic flow this records successful system validation, not a human moderator action.';
comment on function public.idea_lab_submit_my_education_teacher_public_profile(boolean) is
  'Automatically publishes the explicitly consented public-safe teacher profile only after trusted identity verification and at least one published lesson.';

-- 2) Intro videos: validated HTTPS YouTube/Vimeo links and teacher consent are
-- checked by the existing server function. Its result is immediately marked
-- auto_approved; public visibility still requires a published verified profile.
alter table idea_app.education_teacher_intro_media
  drop constraint if exists education_teacher_intro_media_status_check;
alter table idea_app.education_teacher_intro_media
  add constraint education_teacher_intro_media_status_check
  check(status in ('pending','approved','auto_approved','rejected','archived'));

alter table idea_app.education_teacher_intro_media
  drop constraint if exists education_teacher_intro_media_moderation;
alter table idea_app.education_teacher_intro_media
  add constraint education_teacher_intro_media_moderation check (
    (status='pending' and reviewed_at is null and reviewed_by is null and published_at is null and moderation_note='')
    or (status='approved' and reviewed_at is not null and reviewed_by is not null and published_at is not null and moderation_note='')
    or (status='auto_approved' and reviewed_at is null and reviewed_by is null and published_at is not null and moderation_note='')
    or (status='rejected' and reviewed_at is not null and reviewed_by is not null and published_at is null and char_length(trim(moderation_note)) between 5 and 1000)
    or status='archived'
  );

drop index if exists idea_app.education_teacher_intro_media_one_active_uidx;
create unique index education_teacher_intro_media_one_active_uidx
  on idea_app.education_teacher_intro_media(teacher_user_id)
  where status in ('pending','approved','auto_approved');

create or replace function public.idea_lab_submit_my_education_teacher_intro_video(
  p_video_url text,p_title text,p_description text,p_teacher_consent boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_result jsonb;
  v_video_id uuid;
begin
  if auth.uid() is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if exists(
    select 1 from idea_app.education_teacher_intro_media m
    where m.teacher_user_id=auth.uid()
      and m.status in ('pending','approved','auto_approved')
  ) then
    raise exception using errcode='55000',message='An introductory video is already active; archive it before replacing';
  end if;
  v_result:=idea_private.submit_my_education_teacher_intro_video(
    p_video_url,p_title,p_description,p_teacher_consent
  );
  v_video_id:=(v_result->>'video_id')::uuid;
  update idea_app.education_teacher_intro_media
  set status='auto_approved',reviewed_at=null,reviewed_by=null,
      published_at=now(),moderation_note='',updated_at=now()
  where id=v_video_id and teacher_user_id=auth.uid() and status='pending'
    and teacher_consent_at is not null;
  if not found then
    raise exception using errcode='55000',message='Intro video failed automatic validation';
  end if;
  return v_result||jsonb_build_object('status','auto_approved','published_at',now());
end;
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_intro_video(text,text,text,boolean) from public,anon;
grant execute on function public.idea_lab_submit_my_education_teacher_intro_video(text,text,text,boolean) to authenticated;

create or replace function public.idea_lab_archive_my_education_teacher_intro_video(p_video_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare v_count integer;
begin
  if auth.uid() is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  update idea_app.education_teacher_intro_media
  set status='archived',updated_at=now()
  where id=p_video_id and teacher_user_id=auth.uid()
    and status in ('pending','approved','auto_approved');
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Active introductory video not found';
  end if;
  return true;
end;
$function$;

create or replace function idea_private.get_public_education_teacher_intro_video(p_teacher_public_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare v_result jsonb;
begin
  if p_teacher_public_id is null then
    raise exception using errcode='22023',message='Teacher profile identifier is required';
  end if;
  select jsonb_build_object(
    'title',m.title,'description',m.description,'provider',m.provider,
    'embed_url',case when m.provider='youtube'
      then 'https://www.youtube-nocookie.com/embed/'||m.source_video_id||'?rel=0'
      else 'https://player.vimeo.com/video/'||m.source_video_id||'?dnt=1' end,
    'published_at',m.published_at
  ) into v_result
  from idea_app.education_teacher_intro_media m
  join idea_app.education_teacher_public_profiles p on p.user_id=m.teacher_user_id
  where p.public_id=p_teacher_public_id
    and p.publication_state='published'
    and p.teacher_verified=true
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and p.published_at is not null
    and m.status in ('approved','auto_approved')
    and m.published_at is not null;
  return v_result;
end;
$function$;

commit;
