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

-- 3) Employer organizations: allow the verified owner to activate a complete
-- public organization. The create RPC already validates name/type/lengths.
create or replace function idea_private.guard_organization_activation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare v_owner boolean;
begin
  if new.status='active' and old.status is distinct from 'active'
    and current_user not in ('postgres','supabase_admin','service_role') then
    v_owner:=new.owner_id=(select auth.uid())
      and new.visibility='public'
      and char_length(trim(new.name)) between 2 and 120
      and new.organization_type in ('company','nonprofit','educational_institution','community','other')
      and char_length(coalesce(new.description,''))<=2400
      and char_length(coalesce(new.location_label,''))<=120
      and (new.website_url is null or new.website_url ~ '^https://[^[:space:]]+$');
    if not coalesce(v_owner,false) then
      raise exception 'Organization failed automatic publication checks' using errcode='42501';
    end if;
  end if;
  return new;
end;
$function$;

revoke all on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) from public,anon;
grant execute on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) to authenticated;

-- Automatically activate existing complete public organizations; keep teams private
-- because team membership is an owner/participant decision, not a moderator queue.
update idea_app.organizations o
set status='active',visibility='public',updated_at=now()
where o.status='pending_review' and o.visibility='public'
  and o.organization_type in ('company','nonprofit','educational_institution','community','other')
  and char_length(trim(o.name)) between 2 and 120
  and char_length(coalesce(o.description,''))<=2400
  and char_length(coalesce(o.location_label,''))<=120
  and (o.website_url is null or o.website_url ~ '^https://[^[:space:]]+$');

-- and active public organization ownership checks.
create or replace function idea_private.guard_job_publication()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare v_is_owner boolean; v_is_moderator boolean;
begin
  if new.status='published' and (
    tg_op='INSERT' or (tg_op='UPDATE' and old.status is distinct from 'published')
  ) then
    v_is_owner:=new.created_by=(select auth.uid())
      and exists(
        select 1 from idea_app.organizations o
        where o.id=new.organization_id and o.owner_id=(select auth.uid())
          and o.status='active' and o.visibility='public' and o.organization_type<>'team'
      );
    v_is_moderator:=exists(
      select 1 from public.user_roles ur
      where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
    );
    if current_user not in ('postgres','supabase_admin','service_role')
      and not coalesce(v_is_owner,false) and not coalesce(v_is_moderator,false) then
      raise exception 'Only an active public organization owner can automatically publish a vacancy' using errcode='42501';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.idea_lab_create_job_post(
 p_organization_id uuid,p_title text,p_description text,p_salary_label text,
 p_location_label text,p_employment_type text,p_required_skills text[],
 p_experience_years_min smallint,p_schedule_label text,p_openings_count smallint,
 p_region_label text,p_district_label text,p_contact_name text,p_contact_phone text
)
returns uuid
language plpgsql
security invoker
set search_path=''
as $function$
declare v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(btrim(p_description)) not between 40 and 3000
    or p_location_label is null or char_length(btrim(p_location_label)) not between 2 and 120
    or p_region_label is null or char_length(btrim(p_region_label)) not between 2 and 80
    or p_district_label is null or char_length(btrim(p_district_label)) not between 2 and 100
    or coalesce(char_length(p_salary_label),0)>120
    or coalesce(p_employment_type,'') not in ('full_time','part_time','remote','internship','freelance')
    or coalesce(cardinality(p_required_skills),0)>20
    or exists(select 1 from unnest(coalesce(p_required_skills,'{}')) as s(skill)
      where s.skill is null or char_length(btrim(s.skill)) not between 1 and 80)
    or coalesce(p_experience_years_min,0) not between 0 and 50
    or char_length(coalesce(p_schedule_label,''))>160
    or coalesce(p_openings_count,0) not between 1 and 500
    or p_contact_name is null or char_length(btrim(p_contact_name)) not between 2 and 120
    or p_contact_phone is null
    or regexp_replace(p_contact_phone,'[^0-9]','','g') !~ '^998[0-9]{9}$' then
    raise exception 'Invalid job post fields or contact details' using errcode='22023';
  end if;
  if not exists(select 1 from idea_app.organizations o
    where o.id=p_organization_id and o.owner_id=auth.uid()
      and o.visibility='public' and o.status='active' and o.organization_type<>'team') then
    raise exception 'Only owners of active public organizations can publish vacancies' using errcode='42501';
  end if;
  insert into idea_app.job_posts(
    organization_id,created_by,title,description,salary_label,location_label,
    employment_type,required_skills,experience_years_min,schedule_label,
    openings_count,region_label,district_label,status,published_at,
    contact_name,contact_phone
  ) values(
    p_organization_id,auth.uid(),btrim(p_title),btrim(p_description),
    coalesce(btrim(p_salary_label),''),btrim(p_location_label),p_employment_type,
    coalesce(p_required_skills,'{}'),coalesce(p_experience_years_min,0),
    coalesce(btrim(p_schedule_label),''),p_openings_count,
    btrim(p_region_label),btrim(p_district_label),'published',now(),
    btrim(p_contact_name),btrim(p_contact_phone)
  ) returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.idea_lab_update_job_post_status(p_job_post_id uuid,p_status text)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_status not in ('closed','published') then raise exception 'Invalid owner status' using errcode='22023'; end if;
  update idea_app.job_posts j
  set status=p_status,published_at=case when p_status='published' then now() else j.published_at end,updated_at=now()
  where j.id=p_job_post_id and j.created_by=auth.uid()
    and ((p_status='closed' and j.status='published') or (p_status='published' and j.status='closed'))
    and exists(select 1 from idea_app.organizations o where o.id=j.organization_id
      and o.owner_id=auth.uid() and o.status='active' and o.visibility='public' and o.organization_type<>'team');
  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

-- INSERT policy already restricts job_posts to the owner of an active public
-- non-team organization. This policy update only changes the state to published.
drop policy if exists job_posts_insert_owner_org on idea_app.job_posts;
create policy job_posts_insert_owner_org on idea_app.job_posts
for insert to authenticated
with check (
  created_by=(select auth.uid()) and status='published'
  and published_at is not null
  and exists(select 1 from idea_app.organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
      and o.visibility='public' and o.status='active' and o.organization_type<>'team')
);

-- Existing queued vacancies are automatically published only if their owner
-- still owns an active public organization and all core fields are valid.
update idea_app.job_posts j
set status='published',published_at=coalesce(j.published_at,now()),updated_at=now()
from idea_app.organizations o
where o.id=j.organization_id and j.status='pending_review'
  and j.created_by=o.owner_id and o.status='active' and o.visibility='public'
  and o.organization_type<>'team'
  and char_length(trim(j.title)) between 3 and 100
  and char_length(trim(j.description)) between 40 and 3000
  and char_length(trim(j.location_label)) between 2 and 120
  and j.region_label is not null and j.district_label is not null
  and j.contact_phone is not null
  and regexp_replace(j.contact_phone,'[^0-9]','','g') ~ '^998[0-9]{9}$';

revoke all on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) from public,anon;
grant execute on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) to authenticated;
revoke all on function public.idea_lab_update_job_post_status(uuid,text) from public,anon;
grant execute on function public.idea_lab_update_job_post_status(uuid,text) to authenticated;

comment on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) is
  'Validates employer vacancy details and publishes immediately for the owner of an active public organization; routine moderator review is not required.';

commit;
);

-- 4) Vacancies: publish at creation after strict server-side field validation
-- and active public organization ownership checks.
create or replace function idea_private.guard_job_publication()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare v_is_owner boolean; v_is_moderator boolean;
begin
  if new.status='published' and (tg_op='INSERT' or old.status is distinct from 'published') then
    v_is_owner:=new.created_by=(select auth.uid())
      and exists(
        select 1 from idea_app.organizations o
        where o.id=new.organization_id and o.owner_id=(select auth.uid())
          and o.status='active' and o.visibility='public' and o.organization_type<>'team'
      );
    v_is_moderator:=exists(
      select 1 from public.user_roles ur
      where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
    );
    if current_user not in ('postgres','supabase_admin','service_role')
      and not coalesce(v_is_owner,false) and not coalesce(v_is_moderator,false) then
      raise exception 'Only an active public organization owner can automatically publish a vacancy' using errcode='42501';
    end if;
  end if;
  return new;
end;
$function$;

create or replace function public.idea_lab_create_job_post(
 p_organization_id uuid,p_title text,p_description text,p_salary_label text,
 p_location_label text,p_employment_type text,p_required_skills text[],
 p_experience_years_min smallint,p_schedule_label text,p_openings_count smallint,
 p_region_label text,p_district_label text,p_contact_name text,p_contact_phone text
)
returns uuid
language plpgsql
security invoker
set search_path=''
as $function$
declare v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(btrim(p_description)) not between 40 and 3000
    or p_location_label is null or char_length(btrim(p_location_label)) not between 2 and 120
    or p_region_label is null or char_length(btrim(p_region_label)) not between 2 and 80
    or p_district_label is null or char_length(btrim(p_district_label)) not between 2 and 100
    or coalesce(char_length(p_salary_label),0)>120
    or coalesce(p_employment_type,'') not in ('full_time','part_time','remote','internship','freelance')
    or coalesce(cardinality(p_required_skills),0)>20
    or exists(select 1 from unnest(coalesce(p_required_skills,'{}')) as s(skill)
      where s.skill is null or char_length(btrim(s.skill)) not between 1 and 80)
    or coalesce(p_experience_years_min,0) not between 0 and 50
    or char_length(coalesce(p_schedule_label,''))>160
    or coalesce(p_openings_count,0) not between 1 and 500
    or p_contact_name is null or char_length(btrim(p_contact_name)) not between 2 and 120
    or p_contact_phone is null
    or regexp_replace(p_contact_phone,'[^0-9]','','g') !~ '^998[0-9]{9}$' then
    raise exception 'Invalid job post fields or contact details' using errcode='22023';
  end if;
  if not exists(select 1 from idea_app.organizations o
    where o.id=p_organization_id and o.owner_id=auth.uid()
      and o.visibility='public' and o.status='active' and o.organization_type<>'team') then
    raise exception 'Only owners of active public organizations can publish vacancies' using errcode='42501';
  end if;
  insert into idea_app.job_posts(
    organization_id,created_by,title,description,salary_label,location_label,
    employment_type,required_skills,experience_years_min,schedule_label,
    openings_count,region_label,district_label,status,published_at,
    contact_name,contact_phone
  ) values(
    p_organization_id,auth.uid(),btrim(p_title),btrim(p_description),
    coalesce(btrim(p_salary_label),''),btrim(p_location_label),p_employment_type,
    coalesce(p_required_skills,'{}'),coalesce(p_experience_years_min,0),
    coalesce(btrim(p_schedule_label),''),p_openings_count,
    btrim(p_region_label),btrim(p_district_label),'published',now(),
    btrim(p_contact_name),btrim(p_contact_phone)
  ) returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.idea_lab_update_job_post_status(p_job_post_id uuid,p_status text)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_status not in ('closed','published') then raise exception 'Invalid owner status' using errcode='22023'; end if;
  update idea_app.job_posts j
  set status=p_status,published_at=case when p_status='published' then now() else j.published_at end,updated_at=now()
  where j.id=p_job_post_id and j.created_by=auth.uid()
    and ((p_status='closed' and j.status='published') or (p_status='published' and j.status='closed'))
    and exists(select 1 from idea_app.organizations o where o.id=j.organization_id
      and o.owner_id=auth.uid() and o.status='active' and o.visibility='public' and o.organization_type<>'team');
  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

-- INSERT policy already restricts job_posts to the owner of an active public
-- non-team organization. This policy update only changes the state to published.
drop policy if exists job_posts_insert_owner_org on idea_app.job_posts;
create policy job_posts_insert_owner_org on idea_app.job_posts
for insert to authenticated
with check (
  created_by=(select auth.uid()) and status='published'
  and published_at is not null
  and exists(select 1 from idea_app.organizations o
    where o.id=organization_id and o.owner_id=(select auth.uid())
      and o.visibility='public' and o.status='active' and o.organization_type<>'team')
);

-- Existing queued vacancies are automatically published only if their owner
-- still owns an active public organization and all core fields are valid.
update idea_app.job_posts j
set status='published',published_at=coalesce(j.published_at,now()),updated_at=now()
from idea_app.organizations o
where o.id=j.organization_id and j.status='pending_review'
  and j.created_by=o.owner_id and o.status='active' and o.visibility='public'
  and o.organization_type<>'team'
  and char_length(trim(j.title)) between 3 and 100
  and char_length(trim(j.description)) between 40 and 3000
  and char_length(trim(j.location_label)) between 2 and 120
  and j.region_label is not null and j.district_label is not null
  and j.contact_phone is not null
  and regexp_replace(j.contact_phone,'[^0-9]','','g') ~ '^998[0-9]{9}$';

comment on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) is
  'Validates employer vacancy details and publishes immediately for the owner of an active public organization; routine moderator review is not required.';

commit;
