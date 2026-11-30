-- Improve IDEA LAB resume-to-vacancy matching quality.
begin;

create or replace function public.idea_lab_list_matching_jobs()
returns table(
 id uuid, company_name text, title text, description text, salary_label text,
 location_label text, region_label text, district_label text, employment_type text,
 published_at timestamptz, required_skills text[], experience_years_min smallint,
 schedule_label text, match_score integer, match_reasons text[],
 contact_name text, contact_phone text
)
language sql stable security invoker set search_path=''
as $function$
 with profile as (
  select p.*,
   regexp_replace(lower(coalesce(array_to_string(p.skill_tags,' '),'')||' '||
    coalesce(p.experience_summary,'')||' '||coalesce(p.education_summary,'')),
    '[^[:alnum:]]+',' ','g') as candidate_text,
   regexp_replace(lower(coalesce(p.city,'')),'[^[:alnum:]]+',' ','g') as candidate_city
  from idea_app.job_seeker_profiles p
  where p.user_id=(select auth.uid()) and p.availability_status<>'unavailable'
 ),
 normalized_jobs as (
  select j.*,
   regexp_replace(lower(coalesce(j.title,'')),'[^[:alnum:]]+',' ','g') as title_norm,
   regexp_replace(lower(coalesce(j.title,'')||' '||coalesce(j.description,'')),'[^[:alnum:]]+',' ','g') as job_text,
   regexp_replace(lower(coalesce(j.region_label,'')||' '||coalesce(j.district_label,'')||' '||coalesce(j.location_label,'')),'[^[:alnum:]]+',' ','g') as place_text
  from public.idea_lab_public_job_directory j
 ),
 scored as (
  select j.*,
   exists(
    select 1 from unnest(p.desired_roles) as roles(role)
    cross join lateral (select regexp_replace(lower(coalesce(roles.role,'')),'[^[:alnum:]]+',' ','g') as role_norm) n
    where length(btrim(n.role_norm))>=2
     and position(' '||btrim(n.role_norm)||' ' in ' '||btrim(j.title_norm)||' ')>0
   ) as role_hit,
   case
    when cardinality(j.required_skills)>0 then (
     select count(*)::numeric from unnest(j.required_skills) as req(skill)
     cross join lateral (select regexp_replace(lower(coalesce(req.skill,'')),'[^[:alnum:]]+',' ','g') as skill_norm) n
     where length(btrim(n.skill_norm))>=2
      and position(' '||btrim(n.skill_norm)||' ' in ' '||btrim(p.candidate_text)||' ')>0
    )
    when cardinality(p.skill_tags)>0 then (
     select count(*)::numeric from unnest(p.skill_tags) as mine(skill)
     cross join lateral (select regexp_replace(lower(coalesce(mine.skill,'')),'[^[:alnum:]]+',' ','g') as skill_norm) n
     where length(btrim(n.skill_norm))>=2
      and position(' '||btrim(n.skill_norm)||' ' in ' '||btrim(j.job_text)||' ')>0
    )
    else 0
   end as skill_hits,
   case when cardinality(j.required_skills)>0 then cardinality(j.required_skills)
        else cardinality(p.skill_tags) end as skill_total,
   (p.experience_years>=j.experience_years_min) as experience_hit,
   (p.candidate_city<>'' and position(' '||btrim(p.candidate_city)||' ' in ' '||btrim(j.place_text)||' ')>0) as city_hit,
   (j.employment_type=any(p.employment_types)) as type_hit
  from normalized_jobs j cross join profile p
 ),
 weighted as (
  select s.*,
   (case when role_hit then 35 else 0 end
    +case when skill_total=0 then 0 else least(35,round(35*skill_hits/greatest(least(skill_total,5),1))::integer) end
    +case when experience_hit then 15 else 0 end
    +case when city_hit then 10 else 0 end
    +case when type_hit then 5 else 0 end)::integer as score
  from scored s
  where role_hit or skill_hits>0
 )
 select w.id,w.company_name,w.title,w.description,w.salary_label,w.location_label,
  w.region_label,w.district_label,w.employment_type,w.published_at,w.required_skills,
  w.experience_years_min,w.schedule_label,w.score,
  array_remove(array[
   case when w.role_hit then 'Kasbiy yo‘nalish mos' end,
   case when w.skill_hits>0 then 'Mos ko‘nikmalar: '||w.skill_hits::integer||' ta' end,
   case when w.experience_hit then 'Tajriba talabi mos' else 'Vakansiya tajriba talabini tekshiring' end,
   case when w.city_hit then 'Hudud mos' end,
   case when w.type_hit then 'Bandlik turi mos' end
  ],null)::text[],w.contact_name,w.contact_phone
 from weighted w order by w.score desc,w.published_at desc limit 50;
$function$;

revoke all on function public.idea_lab_list_matching_jobs() from public,anon;
grant execute on function public.idea_lab_list_matching_jobs() to authenticated;
commit;
