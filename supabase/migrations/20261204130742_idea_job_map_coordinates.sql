-- IDEA LAB 3D Job Map: optional public workplace coordinates.
begin;

alter table idea_app.job_posts
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

alter table idea_app.job_posts
  drop constraint if exists job_posts_coordinates_pair_check;
alter table idea_app.job_posts
  add constraint job_posts_coordinates_pair_check
  check (
    (latitude is null and longitude is null)
    or (
      latitude is not null and longitude is not null
      and latitude between -90 and 90
      and longitude between -180 and 180
    )
  );

comment on column idea_app.job_posts.latitude is 'Employer-selected public workplace latitude; null when no map pin is supplied.';
comment on column idea_app.job_posts.longitude is 'Employer-selected public workplace longitude; null when no map pin is supplied.';

grant select (latitude, longitude) on idea_app.job_posts to anon, authenticated;
grant update (latitude, longitude) on idea_app.job_posts to authenticated;

create or replace view public.idea_lab_public_job_directory
with (security_invoker=true) as
select
  j.id,
  j.organization_id,
  o.name as company_name,
  j.title,
  j.description,
  j.salary_label,
  j.location_label,
  j.employment_type,
  j.published_at,
  j.required_skills,
  j.experience_years_min,
  j.schedule_label,
  j.openings_count,
  j.region_label,
  j.district_label,
  j.contact_name,
  j.contact_phone,
  j.latitude,
  j.longitude
from idea_app.job_posts j
join idea_app.organizations o on o.id=j.organization_id
where j.status='published' and o.status='active' and o.visibility='public';

grant select on public.idea_lab_public_job_directory to anon, authenticated;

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
  openings_count smallint,
  latitude double precision,
  longitude double precision
)
language sql
stable
security invoker
set search_path=''
as $function$
  select
    j.id,j.organization_id,o.name,j.title,j.description,j.salary_label,
    j.location_label,j.employment_type,j.status,j.published_at,
    j.required_skills,j.experience_years_min,j.schedule_label,
    j.contact_name,j.contact_phone,j.region_label,j.district_label,
    j.openings_count,j.latitude,j.longitude
  from idea_app.job_posts j
  join idea_app.organizations o on o.id=j.organization_id
  where j.created_by=(select auth.uid())
  order by j.created_at desc
  limit 100;
$function$;

revoke all on function public.idea_lab_list_my_job_posts() from public, anon;
grant execute on function public.idea_lab_list_my_job_posts() to authenticated;

create or replace function public.idea_lab_update_job_post_with_location(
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
  p_contact_phone text,
  p_latitude double precision,
  p_longitude double precision
)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare
  v_updated boolean;
  v_count integer;
begin
  if (p_latitude is null) <> (p_longitude is null)
    or (p_latitude is not null and (
      p_latitude not between -90 and 90
      or p_longitude not between -180 and 180
    ))
  then
    raise exception 'Invalid workplace coordinates' using errcode='22023';
  end if;

  v_updated := public.idea_lab_update_job_post(
    p_job_post_id,p_title,p_description,p_salary_label,p_location_label,
    p_employment_type,p_required_skills,p_experience_years_min,p_schedule_label,
    p_openings_count,p_region_label,p_district_label,p_contact_name,p_contact_phone
  );

  if v_updated then
    update idea_app.job_posts
    set latitude=p_latitude, longitude=p_longitude
    where id=p_job_post_id and created_by=(select auth.uid());
    get diagnostics v_count=row_count;
    if v_count <> 1 then
      raise exception 'Workplace coordinates were not saved' using errcode='42501';
    end if;
  end if;

  return coalesce(v_updated,false);
end;
$function$;

revoke all on function public.idea_lab_update_job_post_with_location(
  uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text,double precision,double precision
) from public, anon;
grant execute on function public.idea_lab_update_job_post_with_location(
  uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text,double precision,double precision
) to authenticated;

create or replace function public.idea_coin_create_paid_vacancy_with_location(
  p_user_id uuid,
  p_idempotency_key text,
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
  p_contact_phone text,
  p_latitude double precision,
  p_longitude double precision
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_location jsonb;
  v_previous_location jsonb;
  v_existing_order boolean := false;
  v_result jsonb;
  v_vacancy_id uuid;
  v_order_id uuid;
  v_updated integer;
begin
  if (p_latitude is null) <> (p_longitude is null)
    or (p_latitude is not null and (
      p_latitude not between -90 and 90
      or p_longitude not between -180 and 180
    ))
  then
    return jsonb_build_object('ok',false,'code','INVALID_JOB_LOCATION');
  end if;

  v_location := jsonb_build_object('latitude',p_latitude,'longitude',p_longitude);

  select so.metadata->'map_location'
    into v_previous_location
  from wallet_private.service_orders so
  where so.idempotency_key=p_idempotency_key
    and so.user_id=p_user_id;

  v_existing_order := found;
  if v_existing_order and v_previous_location is not null
     and v_previous_location is distinct from v_location then
    return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
  end if;

  v_result := public.idea_coin_create_paid_vacancy(
    p_user_id,p_idempotency_key,p_organization_id,p_title,p_description,
    p_salary_label,p_location_label,p_employment_type,p_required_skills,
    p_experience_years_min,p_schedule_label,p_openings_count,p_region_label,
    p_district_label,p_contact_name,p_contact_phone
  );

  if coalesce(v_result->>'ok','false')='true' then
    v_vacancy_id := nullif(v_result->>'vacancyId','')::uuid;
    v_order_id := nullif(v_result->>'serviceOrderId','')::uuid;

    update idea_app.job_posts
    set latitude=p_latitude, longitude=p_longitude
    where id=v_vacancy_id and created_by=p_user_id;
    get diagnostics v_updated=row_count;
    if v_updated <> 1 then
      raise exception 'Paid vacancy location could not be saved' using errcode='P0001';
    end if;

    update wallet_private.service_orders
    set metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('map_location',v_location),
        updated_at=now()
    where id=v_order_id and user_id=p_user_id;
    get diagnostics v_updated=row_count;
    if v_updated <> 1 then
      raise exception 'Paid vacancy order metadata could not be saved' using errcode='P0001';
    end if;
  end if;

  return v_result;
end;
$function$;

revoke all on function public.idea_coin_create_paid_vacancy_with_location(
  uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text,double precision,double precision
) from public, anon, authenticated;
grant execute on function public.idea_coin_create_paid_vacancy_with_location(
  uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text,double precision,double precision
) to service_role;

commit;