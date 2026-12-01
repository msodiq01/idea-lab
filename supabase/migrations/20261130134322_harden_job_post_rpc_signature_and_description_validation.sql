begin;

drop function if exists public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text);
drop function if exists public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint);
drop function if exists public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text);

create or replace function public.idea_lab_create_job_post(
  p_organization_id uuid,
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
) returns uuid
language plpgsql
security invoker
set search_path=''
as $function$
declare
  v_id uuid;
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
    raise exception 'Invalid job post fields or contact details' using errcode='22023';
  end if;

  if not exists(
    select 1 from idea_app.organizations o
    where o.id=p_organization_id
      and o.owner_id=auth.uid()
      and o.visibility='public'
      and o.status='active'
      and o.organization_type<>'team'
  ) then
    raise exception 'Only owners of active public organizations can publish vacancies'
      using errcode='42501';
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
    btrim(p_region_label),btrim(p_district_label),'pending_review',null,
    btrim(p_contact_name),btrim(p_contact_phone)
  ) returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) from public, anon;
grant execute on function public.idea_lab_create_job_post(uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) to authenticated, service_role;

commit;
