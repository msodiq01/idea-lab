-- Employer vacancy editing and safe re-review workflow.
-- Existing applications and their history are preserved.
begin;

drop function if exists public.idea_lab_list_my_job_posts();
create function public.idea_lab_list_my_job_posts()
returns table(
  job_post_id uuid,
  organization_id uuid,
  company_name text,
  title text,
  description text,
  salary_label text,
  location_label text,
  employment_type text,
  status text,
  published_at timestamptz,
  required_skills text[],
  experience_years_min smallint,
  schedule_label text,
  contact_name text,
  contact_phone text,
  region_label text,
  district_label text,
  openings_count smallint
)
language sql
stable
security invoker
set search_path=''
as $function$
  select j.id,j.organization_id,o.name,j.title,j.description,j.salary_label,
         j.location_label,j.employment_type,j.status,j.published_at,
         j.required_skills,j.experience_years_min,j.schedule_label,
         j.contact_name,j.contact_phone,j.region_label,j.district_label,j.openings_count
  from idea_app.job_posts j
  join idea_app.organizations o on o.id=j.organization_id
  where j.created_by=(select auth.uid())
  order by j.created_at desc
  limit 100;
$function$;

revoke all on function public.idea_lab_list_my_job_posts() from public,anon;
grant execute on function public.idea_lab_list_my_job_posts() to authenticated;

create or replace function public.idea_lab_update_job_post(
  p_job_post_id uuid,
  p_title text,
  p_description text,
  p_salary_label text,
  p_location_label text,
  p_employment_type text,
  p_required_skills text[],
  p_experience_years_min smallint,
  p_schedule_label text,
  p_openings_count smallint,
  p_region_label text,
  p_district_label text,
  p_contact_name text,
  p_contact_phone text
) returns boolean
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_status text;
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if p_job_post_id is null
    or p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(btrim(p_description)) not between 40 and 3000
    or p_location_label is null or char_length(btrim(p_location_label)) not between 2 and 120
    or p_region_label is null or char_length(btrim(p_region_label)) not between 2 and 80
    or p_district_label is null or char_length(btrim(p_district_label)) not between 2 and 100
    or coalesce(char_length(p_salary_label),0)>120
    or coalesce(p_employment_type,'') not in ('full_time','part_time','remote','internship','freelance')
    or coalesce(cardinality(p_required_skills),0)>20
    or exists(
      select 1 from unnest(coalesce(p_required_skills,'{}')) as s(skill)
      where s.skill is null or char_length(btrim(s.skill)) not between 1 and 80
    )
    or coalesce(p_experience_years_min,0) not between 0 and 50
    or char_length(coalesce(p_schedule_label,''))>160
    or coalesce(p_openings_count,0) not between 1 and 500
    or p_contact_name is null or char_length(btrim(p_contact_name)) not between 2 and 120
    or p_contact_phone is null
    or regexp_replace(p_contact_phone,'[^0-9]','','g') !~ '^998[0-9]{9}$'
  then
    raise exception 'Invalid vacancy fields or contact details' using errcode='22023';
  end if;

  select j.status into v_status
  from idea_app.job_posts j
  join idea_app.organizations o on o.id=j.organization_id
  where j.id=p_job_post_id
    and j.created_by=auth.uid()
    and o.owner_id=auth.uid()
    and o.status='active'
    and o.visibility='public'
    and o.organization_type<>'team'
  for update of j;

  if v_status is null then
    raise exception 'Vacancy not found or you are not its owner' using errcode='42501';
  end if;

  if v_status in ('published','closed') and exists(
    select 1 from idea_app.job_applications a where a.job_post_id=p_job_post_id
  ) then
    raise exception 'This vacancy already has applications. Its published details are locked to preserve application history; close it or create a new vacancy.' using errcode='55000';
  end if;

  update idea_app.job_posts
  set title=btrim(p_title),
      description=btrim(p_description),
      salary_label=coalesce(btrim(p_salary_label),''),
      location_label=btrim(p_location_label),
      employment_type=p_employment_type,
      required_skills=coalesce(p_required_skills,'{}'),
      experience_years_min=coalesce(p_experience_years_min,0),
      schedule_label=coalesce(btrim(p_schedule_label),''),
      openings_count=p_openings_count,
      region_label=btrim(p_region_label),
      district_label=btrim(p_district_label),
      contact_name=btrim(p_contact_name),
      contact_phone=btrim(p_contact_phone),
      status='pending_review',
      published_at=null,
      updated_at=now()
  where id=p_job_post_id and created_by=auth.uid();

  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_update_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) from public,anon,service_role;
grant execute on function public.idea_lab_update_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) to authenticated;

create or replace function public.idea_lab_update_job_post_status(p_job_post_id uuid,p_status text)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare
  v_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  if p_status not in ('closed','pending_review') then
    raise exception 'Invalid owner status' using errcode='22023';
  end if;

  update idea_app.job_posts j
  set status=p_status,
      published_at=case when p_status='pending_review' then null else j.published_at end,
      updated_at=now()
  where j.id=p_job_post_id
    and j.created_by=auth.uid()
    and ((p_status='closed' and j.status='published')
      or (p_status='pending_review' and j.status='closed'))
    and exists(
      select 1 from idea_app.organizations o
      where o.id=j.organization_id
        and o.owner_id=auth.uid()
        and o.status='active'
        and o.visibility='public'
        and o.organization_type<>'team'
    );

  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_update_job_post_status(uuid,text) from public,anon;
grant execute on function public.idea_lab_update_job_post_status(uuid,text) to authenticated;

drop policy if exists job_posts_select_closed_for_authenticated on idea_app.job_posts;
create policy job_posts_select_closed_for_authenticated
on idea_app.job_posts for select to authenticated
using(status in ('closed','pending_review') and idea_private.has_job_application(id));

commit;