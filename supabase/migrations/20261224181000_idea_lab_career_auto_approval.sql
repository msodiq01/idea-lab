-- IDEA LAB Career: automatically approve complete organizations and vacancies.
begin;

-- 3) Employer organizations: allow the verified owner to activate a complete
-- public organization. The create RPC already validates name/type/lengths.
create or replace function idea_private.guard_organization_activation()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $function$
declare v_owner boolean;
begin
  if new.status='active' and (tg_op='INSERT' or (tg_op='UPDATE' and old.status is distinct from 'active'))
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

drop trigger if exists guard_organization_activation on idea_app.organizations;
create trigger guard_organization_activation
before insert or update of status on idea_app.organizations
for each row execute function idea_private.guard_organization_activation();

revoke all on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) from public,anon;
grant execute on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) to authenticated;

-- Owners can activate their own complete public employer organization without
-- a moderator queue. The BEFORE UPDATE trigger independently rechecks these fields.
create or replace function public.idea_lab_update_organization(
 p_organization_id uuid,p_name text,p_slug text,p_organization_type text,p_description text,
 p_location_label text,p_website_url text,p_visibility text,p_status text
)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_status not in ('draft','pending_review','active','archived') then
    raise exception 'Invalid organization status' using errcode='22023';
  end if;
  if p_status='active' and (
    p_visibility<>'public'
    or p_name is null or char_length(btrim(p_name)) not between 2 and 120
    or coalesce(p_organization_type,'other') not in ('company','nonprofit','educational_institution','community','other')
    or char_length(coalesce(p_description,''))>2400
    or p_location_label is null or char_length(btrim(p_location_label)) not between 2 and 120
    or char_length(coalesce(p_website_url,''))>500
    or (nullif(btrim(coalesce(p_website_url,'')),'') is not null
        and btrim(p_website_url) !~ '^https://[^[:space:]]+$')
  ) then
    raise exception 'Organization failed automatic publication checks' using errcode='22023';
  end if;
  update idea_app.organizations
  set name=btrim(p_name),
      slug=nullif(lower(btrim(coalesce(p_slug,''))),''),
      organization_type=coalesce(p_organization_type,'other'),
      description=coalesce(p_description,''),
      location_label=nullif(btrim(coalesce(p_location_label,'')),''),
      website_url=nullif(btrim(coalesce(p_website_url,'')),''),
      visibility=p_visibility,
      status=p_status,
      updated_at=now()
  where id=p_organization_id and owner_id=auth.uid();
  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_update_organization(uuid,text,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.idea_lab_update_organization(uuid,text,text,text,text,text,text,text,text) to authenticated;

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
