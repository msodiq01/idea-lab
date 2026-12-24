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

-- Paid vacancy orders follow the same automatic publication path. The wallet
-- transaction remains atomic and charges 10 IC exactly once per idempotency key.
create or replace function public.idea_coin_create_paid_vacancy(
 p_user_id uuid,p_idempotency_key text,p_organization_id uuid,p_title text,
 p_description text,p_salary_label text,p_location_label text,p_employment_type text,
 p_required_skills text[],p_experience_years_min smallint,p_schedule_label text,
 p_openings_count smallint,p_region_label text,p_district_label text,
 p_contact_name text,p_contact_phone text
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_request jsonb;
  v_order_id uuid;
  v_job_id uuid;
  v_balance bigint;
  v_existing wallet_private.service_orders%rowtype;
begin
  if p_user_id is null then return jsonb_build_object('ok',false,'code','AUTH_REQUIRED'); end if;
  if p_idempotency_key is null or p_idempotency_key !~ '^[0-9a-fA-F-]{36}$' then
    return jsonb_build_object('ok',false,'code','INVALID_IDEMPOTENCY_KEY');
  end if;
  if p_title is null or char_length(btrim(p_title)) not between 3 and 100
    or p_description is null or char_length(btrim(p_description)) not between 40 and 3000
    or p_location_label is null or char_length(btrim(p_location_label)) not between 2 and 120
    or p_region_label is null or char_length(btrim(p_region_label)) not between 2 and 80
    or p_district_label is null or char_length(btrim(p_district_label)) not between 2 and 100
    or coalesce(char_length(p_salary_label),0)>120
    or coalesce(p_employment_type,'') not in ('full_time','part_time','remote','internship','freelance')
    or coalesce(cardinality(p_required_skills),0)>20
    or exists(select 1 from unnest(coalesce(p_required_skills,'{}'::text[])) as s(skill)
      where s.skill is null or char_length(btrim(s.skill)) not between 1 and 80)
    or coalesce(p_experience_years_min,0) not between 0 and 50
    or char_length(coalesce(p_schedule_label,''))>160
    or coalesce(p_openings_count,0) not between 1 and 500
    or p_contact_name is null or char_length(btrim(p_contact_name)) not between 2 and 120
    or p_contact_phone is null
    or regexp_replace(p_contact_phone,'[^0-9]','','g') !~ '^998[0-9]{9}$' then
    return jsonb_build_object('ok',false,'code','INVALID_JOB_POST');
  end if;
  if not exists(select 1 from idea_app.organizations o
    where o.id=p_organization_id and o.owner_id=p_user_id
      and o.visibility='public' and o.status='active' and o.organization_type<>'team') then
    return jsonb_build_object('ok',false,'code','ORGANIZATION_NOT_AVAILABLE');
  end if;

  v_request:=jsonb_build_object(
    'organization_id',p_organization_id,'title',btrim(p_title),
    'description',btrim(p_description),'salary_label',coalesce(btrim(p_salary_label),''),
    'location_label',btrim(p_location_label),'employment_type',p_employment_type,
    'required_skills',coalesce(p_required_skills,'{}'::text[]),
    'experience_years_min',coalesce(p_experience_years_min,0),
    'schedule_label',coalesce(btrim(p_schedule_label),''),
    'openings_count',p_openings_count,'region_label',btrim(p_region_label),
    'district_label',btrim(p_district_label),'contact_name',btrim(p_contact_name),
    'contact_phone',btrim(p_contact_phone)
  );

  insert into wallet_private.service_orders(
    user_id,service_code,amount_ic,amount_uzs,status,idempotency_key,environment,metadata
  ) values (
    p_user_id,'vacancy_post',10,10000,'created',p_idempotency_key,'test',
    jsonb_build_object('request',v_request)
  ) on conflict(idempotency_key) do nothing returning id into v_order_id;

  if v_order_id is null then
    select so.* into v_existing from wallet_private.service_orders so
    where so.idempotency_key=p_idempotency_key;
    if not found or v_existing.user_id<>p_user_id then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    if v_existing.metadata->'request' is distinct from v_request then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    if v_existing.status='charged' then
      select a.balance_ic into v_balance from wallet_private.accounts a where a.user_id=p_user_id;
      return jsonb_build_object('ok',true,'replay',true,'vacancyId',v_existing.service_reference,
        'serviceOrderId',v_existing.id,'balanceIc',coalesce(v_balance,0),'chargedIc',10);
    end if;
    return jsonb_build_object('ok',false,'code','IDEMPOTENCY_ALREADY_USED');
  end if;

  select a.balance_ic into v_balance from wallet_private.accounts a
  where a.user_id=p_user_id and a.environment='test' and a.account_status='active' for update;
  if not found then
    delete from wallet_private.service_orders where id=v_order_id;
    return jsonb_build_object('ok',false,'code','WALLET_NOT_ACTIVE');
  end if;
  if v_balance<10 then
    delete from wallet_private.service_orders where id=v_order_id;
    return jsonb_build_object('ok',false,'code','INSUFFICIENT_BALANCE','balanceIc',v_balance,'requiredIc',10);
  end if;

  insert into idea_app.job_posts(
    organization_id,created_by,title,description,salary_label,location_label,
    employment_type,required_skills,experience_years_min,schedule_label,
    openings_count,region_label,district_label,status,published_at,contact_name,contact_phone
  ) values (
    p_organization_id,p_user_id,btrim(p_title),btrim(p_description),
    coalesce(btrim(p_salary_label),''),btrim(p_location_label),p_employment_type,
    coalesce(p_required_skills,'{}'::text[]),coalesce(p_experience_years_min,0),
    coalesce(btrim(p_schedule_label),''),p_openings_count,btrim(p_region_label),
    btrim(p_district_label),'published',now(),btrim(p_contact_name),btrim(p_contact_phone)
  ) returning id into v_job_id;

  update wallet_private.accounts set balance_ic=balance_ic-10,updated_at=now()
  where user_id=p_user_id;
  insert into wallet_private.transactions(
    user_id,direction,transaction_type,amount_ic,balance_before_ic,balance_after_ic,
    reference_type,reference_id,idempotency_key,description,metadata
  ) values (
    p_user_id,'debit','service_charge',10,v_balance,v_balance-10,
    'service_order',v_order_id,'vacancy-post-charge:'||p_idempotency_key,
    'Vakansiya joylashtirish xizmati',
    jsonb_build_object('vacancy_id',v_job_id,'environment','test')
  );
  update wallet_private.service_orders set status='charged',service_reference=v_job_id,updated_at=now()
  where id=v_order_id;
  return jsonb_build_object('ok',true,'replay',false,'vacancyId',v_job_id,
    'serviceOrderId',v_order_id,'balanceIc',v_balance-10,'chargedIc',10);
end;
$function$;

revoke all on function public.idea_coin_create_paid_vacancy(uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) from public,anon,authenticated;
grant execute on function public.idea_coin_create_paid_vacancy(uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text) to service_role;

-- Editing an existing vacancy is also auto-published after the same strict
-- server-side validation. Existing application history remains immutable.
create or replace function public.idea_lab_update_job_post(
 p_job_post_id uuid,p_title text,p_description text,p_salary_label text,
 p_location_label text,p_employment_type text,p_required_skills text[],
 p_experience_years_min smallint,p_schedule_label text,p_openings_count smallint,
 p_region_label text,p_district_label text,p_contact_name text,p_contact_phone text
)
returns boolean
language plpgsql
security definer
set search_path=''
as $function$
declare v_status text; v_count integer;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_job_post_id is null
    or p_title is null or char_length(btrim(p_title)) not between 3 and 100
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
    raise exception 'Invalid vacancy fields or contact details' using errcode='22023';
  end if;
  select j.status into v_status
  from idea_app.job_posts j join idea_app.organizations o on o.id=j.organization_id
  where j.id=p_job_post_id and j.created_by=auth.uid() and o.owner_id=auth.uid()
    and o.status='active' and o.visibility='public' and o.organization_type<>'team'
  for update of j;
  if v_status is null then raise exception 'Vacancy not found or you are not its owner' using errcode='42501'; end if;
  if v_status in ('published','closed') and exists(
    select 1 from idea_app.job_applications a where a.job_post_id=p_job_post_id
  ) then
    raise exception 'This vacancy already has applications. Its published details are locked to preserve application history; close it or create a new vacancy.' using errcode='55000';
  end if;
  update idea_app.job_posts
  set title=btrim(p_title),description=btrim(p_description),
      salary_label=coalesce(btrim(p_salary_label),''),location_label=btrim(p_location_label),
      employment_type=p_employment_type,required_skills=coalesce(p_required_skills,'{}'),
      experience_years_min=coalesce(p_experience_years_min,0),
      schedule_label=coalesce(btrim(p_schedule_label),''),openings_count=p_openings_count,
      region_label=btrim(p_region_label),district_label=btrim(p_district_label),
      contact_name=btrim(p_contact_name),contact_phone=btrim(p_contact_phone),
      status='published',published_at=now(),updated_at=now()
  where id=p_job_post_id and created_by=auth.uid();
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
