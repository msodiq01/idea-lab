CREATE OR REPLACE FUNCTION public.idea_coin_create_paid_vacancy(p_user_id uuid, p_idempotency_key text, p_organization_id uuid, p_title text, p_description text, p_salary_label text, p_location_label text, p_employment_type text, p_required_skills text[], p_experience_years_min smallint, p_schedule_label text, p_openings_count smallint, p_region_label text, p_district_label text, p_contact_name text, p_contact_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_request jsonb;
  v_order_id uuid;
  v_job_id uuid;
  v_balance bigint;
  v_existing wallet_private.service_orders%rowtype;
begin
  if p_user_id is null then
    return jsonb_build_object('ok',false,'code','AUTH_REQUIRED');
  end if;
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
    or regexp_replace(p_contact_phone,'[^0-9]','','g') !~ '^998[0-9]{9}$'
  then
    return jsonb_build_object('ok',false,'code','INVALID_JOB_POST');
  end if;

  if not exists(
    select 1 from idea_app.organizations o
    where o.id=p_organization_id and o.owner_id=p_user_id
      and o.visibility='public' and o.status='active'
      and o.organization_type<>'team'
  ) then
    return jsonb_build_object('ok',false,'code','ORGANIZATION_NOT_AVAILABLE');
  end if;

  v_request := jsonb_build_object(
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
  )
  on conflict (idempotency_key) do nothing
  returning id into v_order_id;

  if v_order_id is null then
    select so.* into v_existing
    from wallet_private.service_orders so
    where so.idempotency_key=p_idempotency_key;
    if not found or v_existing.user_id<>p_user_id then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    if v_existing.metadata->'request' is distinct from v_request then
      return jsonb_build_object('ok',false,'code','IDEMPOTENCY_CONFLICT');
    end if;
    if v_existing.status='charged' then
      select a.balance_ic into v_balance
      from wallet_private.accounts a where a.user_id=p_user_id;
      return jsonb_build_object('ok',true,'replay',true,'vacancyId',v_existing.service_reference,
        'serviceOrderId',v_existing.id,'balanceIc',coalesce(v_balance,0),'chargedIc',10);
    end if;
    return jsonb_build_object('ok',false,'code','IDEMPOTENCY_ALREADY_USED');
  end if;

  select a.balance_ic into v_balance
  from wallet_private.accounts a
  where a.user_id=p_user_id and a.environment='test' and a.account_status='active'
  for update;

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
    openings_count,region_label,district_label,status,published_at,
    contact_name,contact_phone
  ) values (
    p_organization_id,p_user_id,btrim(p_title),btrim(p_description),
    coalesce(btrim(p_salary_label),''),btrim(p_location_label),p_employment_type,
    coalesce(p_required_skills,'{}'::text[]),coalesce(p_experience_years_min,0),
    coalesce(btrim(p_schedule_label),''),p_openings_count,
    btrim(p_region_label),btrim(p_district_label),'pending_review',null,
    btrim(p_contact_name),btrim(p_contact_phone)
  ) returning id into v_job_id;

  update wallet_private.accounts
  set balance_ic=balance_ic-10,updated_at=now()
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

  update wallet_private.service_orders
  set status='charged',service_reference=v_job_id,updated_at=now()
  where id=v_order_id;

  return jsonb_build_object('ok',true,'replay',false,'vacancyId',v_job_id,
    'serviceOrderId',v_order_id,'balanceIc',v_balance-10,'chargedIc',10);
end;
$function$


CREATE OR REPLACE FUNCTION wallet_private.refund_vacancy_order(p_job_post_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order wallet_private.service_orders%rowtype;
  v_balance bigint;
  v_refund_id uuid;
begin
  if (select auth.uid()) is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;

  select so.* into v_order
  from wallet_private.service_orders so
  where so.service_code='vacancy_post'
    and so.service_reference=p_job_post_id
    and so.status='charged'
  for update;

  if not found then return false; end if;

  select a.balance_ic into v_balance
  from wallet_private.accounts a
  where a.user_id=v_order.user_id and a.environment='test'
  for update;

  if not found then
    raise exception 'Wallet account missing for charged vacancy';
  end if;

  insert into wallet_private.refunds(
    user_id,service_order_id,amount_ic,reason,status,idempotency_key,environment
  ) values (
    v_order.user_id,v_order.id,v_order.amount_ic,
    'Vakansiya moderator tomonidan rad etildi','posted',
    'vacancy-reject-refund:'||v_order.id::text,'test'
  )
  on conflict (service_order_id) do nothing
  returning id into v_refund_id;

  if v_refund_id is null then return false; end if;

  update wallet_private.accounts
  set balance_ic=balance_ic+v_order.amount_ic,updated_at=now()
  where user_id=v_order.user_id;

  insert into wallet_private.transactions(
    user_id,direction,transaction_type,amount_ic,balance_before_ic,balance_after_ic,
    reference_type,reference_id,idempotency_key,description,metadata
  ) values (
    v_order.user_id,'credit','refund',v_order.amount_ic,v_balance,
    v_balance+v_order.amount_ic,'service_order',v_order.id,
    'vacancy-reject-refund:'||v_order.id::text,
    'Rad etilgan vakansiya uchun IDEA COIN qaytarimi',
    jsonb_build_object('vacancy_id',p_job_post_id,'refund_id',v_refund_id,'environment','test')
  );

  update wallet_private.service_orders
  set status='refunded',updated_at=now()
  where id=v_order.id;

  return true;
end;
$function$


CREATE OR REPLACE FUNCTION public.idea_lab_review_job_post(p_job_post_id uuid, p_approve boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_count integer;
begin
  if auth.uid() is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ) then
    raise exception 'Moderator access required' using errcode='42501';
  end if;

  update idea_app.job_posts
  set status=case when p_approve then 'published' else 'rejected' end,
      published_at=case when p_approve then now() else published_at end,
      updated_at=now()
  where id=p_job_post_id and status='pending_review';
  get diagnostics v_count=row_count;

  if v_count=1 and not p_approve then
    perform wallet_private.refund_vacancy_order(p_job_post_id);
  end if;

  return v_count=1;
end;
$function$


revoke all on function public.idea_coin_create_paid_vacancy(
  uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text
) from public, anon, authenticated;
grant execute on function public.idea_coin_create_paid_vacancy(
  uuid,text,uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text
) to service_role;

revoke all on function wallet_private.refund_vacancy_order(uuid) from public, anon;
grant execute on function wallet_private.refund_vacancy_order(uuid) to authenticated, service_role;

revoke execute on function public.idea_lab_create_job_post(
  uuid,text,text,text,text,text,text[],smallint,text,smallint,text,text,text,text
) from public, anon, authenticated;
