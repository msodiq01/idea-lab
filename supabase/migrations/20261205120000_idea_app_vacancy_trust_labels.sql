-- IDEA LAB: explicit employer confirmation for native vacancies.
-- A moderator's publication review is not the same as direct employer confirmation.
begin;

alter table idea_app.job_posts
  add column if not exists employer_confirmed_at timestamptz,
  add column if not exists employer_confirmed_by uuid references auth.users(id) on delete set null,
  add column if not exists employer_confirmation_note text not null default '';

alter table idea_app.job_posts
  drop constraint if exists job_posts_employer_confirmation_pair_check;
alter table idea_app.job_posts
  add constraint job_posts_employer_confirmation_pair_check
  check (
    (employer_confirmed_at is null and employer_confirmed_by is null)
    or (employer_confirmed_at is not null and employer_confirmed_by is not null)
  );

alter table idea_app.job_posts
  drop constraint if exists job_posts_employer_confirmation_note_check;
alter table idea_app.job_posts
  add constraint job_posts_employer_confirmation_note_check
  check (char_length(employer_confirmation_note) <= 500);

comment on column idea_app.job_posts.employer_confirmed_at is
  'Timestamp when an IDEA LAB moderator directly confirmed the vacancy with the employer.';
comment on column idea_app.job_posts.employer_confirmed_by is
  'Moderator account that recorded direct employer confirmation; never exposed in public views.';
comment on column idea_app.job_posts.employer_confirmation_note is
  'Private moderator audit note describing how employer confirmation was obtained.';

-- Public directory exposes only the confirmation timestamp, never moderator identity or notes.
grant select (employer_confirmed_at) on idea_app.job_posts to anon, authenticated;
grant update (employer_confirmed_at, employer_confirmed_by, employer_confirmation_note)
  on idea_app.job_posts to authenticated;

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
  j.longitude,
  j.employer_confirmed_at
from idea_app.job_posts j
join idea_app.organizations o on o.id=j.organization_id
where j.status='published' and o.status='active' and o.visibility='public';

grant select on public.idea_lab_public_job_directory to anon, authenticated;

-- Keep the moderator queue's existing payload and append the confirmation timestamp.
drop function if exists public.idea_lab_list_pending_job_posts();
create function public.idea_lab_list_pending_job_posts()
returns table(
  job_post_id uuid,
  organization_id uuid,
  company_name text,
  title text,
  description text,
  salary_label text,
  location_label text,
  employment_type text,
  created_at timestamptz,
  schedule_label text,
  experience_years_min smallint,
  required_skills text[],
  employer_confirmed_at timestamptz
)
language sql
stable
security invoker
set search_path=''
as $function$
  select
    j.id,
    j.organization_id,
    o.name,
    j.title,
    j.description,
    j.salary_label,
    j.location_label,
    j.employment_type,
    j.created_at,
    j.schedule_label,
    j.experience_years_min,
    j.required_skills,
    j.employer_confirmed_at
  from idea_app.job_posts j
  join idea_app.organizations o on o.id=j.organization_id
  where j.status='pending_review'
    and exists (
      select 1 from public.user_roles ur
      where ur.user_id=(select auth.uid())
        and ur.role in ('admin','moderator')
    )
  order by j.created_at asc
  limit 100;
$function$;

create or replace function public.idea_lab_set_job_employer_confirmation(
  p_job_post_id uuid,
  p_confirmed boolean,
  p_note text default ''
)
returns boolean
language plpgsql
security invoker
set search_path=''
as $function$
declare
  v_count integer;
begin
  if auth.uid() is null
     or not exists (
       select 1 from public.user_roles ur
       where ur.user_id=(select auth.uid())
         and ur.role in ('admin','moderator')
     ) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;

  if p_confirmed is null
     or char_length(coalesce(p_note,'')) > 500
     or (p_confirmed and char_length(btrim(coalesce(p_note,''))) < 5) then
    raise exception 'Employer confirmation note is required' using errcode='22023';
  end if;

  update idea_app.job_posts
  set employer_confirmed_at=case when p_confirmed then now() else null end,
      employer_confirmed_by=case when p_confirmed then auth.uid() else null end,
      employer_confirmation_note=case when p_confirmed then btrim(p_note) else '' end,
      updated_at=now()
  where id=p_job_post_id
    and status in ('pending_review','published');

  get diagnostics v_count=row_count;
  return v_count=1;
end;
$function$;

revoke all on function public.idea_lab_list_pending_job_posts() from public, anon;
grant execute on function public.idea_lab_list_pending_job_posts() to authenticated;
revoke all on function public.idea_lab_set_job_employer_confirmation(uuid,boolean,text) from public, anon;
grant execute on function public.idea_lab_set_job_employer_confirmation(uuid,boolean,text) to authenticated;

commit;
