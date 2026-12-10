-- IDEA LAB Education: authenticated teacher lesson settings.
-- Separate structured storage; never overload legacy teaching_method/availability text.
begin;

create table if not exists idea_app.education_teacher_settings (
  user_id uuid primary key,
  role text not null default 'teacher' check (role = 'teacher'),
  formats jsonb not null default '{}'::jsonb,
  weekly_availability jsonb not null default
    '{"mon":[],"tue":[],"wed":[],"thu":[],"fri":[],"sat":[],"sun":[]}'::jsonb,
  timezone text not null default 'Asia/Tashkent' check (timezone = 'Asia/Tashkent'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_teacher_settings_profile_fk
    foreign key (user_id, role)
    references idea_app.education_profiles(user_id, role) on delete cascade,
  constraint education_teacher_settings_formats_object check (jsonb_typeof(formats) = 'object'),
  constraint education_teacher_settings_availability_object check (jsonb_typeof(weekly_availability) = 'object')
);

alter table idea_app.education_teacher_settings enable row level security;
drop policy if exists education_teacher_settings_select_own on idea_app.education_teacher_settings;
create policy education_teacher_settings_select_own on idea_app.education_teacher_settings
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists education_teacher_settings_insert_own on idea_app.education_teacher_settings;
create policy education_teacher_settings_insert_own on idea_app.education_teacher_settings
  for insert to authenticated with check (user_id = (select auth.uid()) and role = 'teacher');
drop policy if exists education_teacher_settings_update_own on idea_app.education_teacher_settings;
create policy education_teacher_settings_update_own on idea_app.education_teacher_settings
  for update to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and role = 'teacher');
revoke all on table idea_app.education_teacher_settings from public, anon, authenticated;
grant usage on schema idea_app to authenticated;
grant select on table idea_app.education_teacher_settings to authenticated;
grant insert (user_id,role,formats,weekly_availability,timezone)
  on idea_app.education_teacher_settings to authenticated;
grant update (formats,weekly_availability,timezone,updated_at)
  on idea_app.education_teacher_settings to authenticated;

create or replace function public.idea_lab_get_my_education_teacher_settings()
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $function$
declare v_settings jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  select jsonb_build_object(
    'formats', s.formats,
    'weekly_availability', s.weekly_availability,
    'timezone', s.timezone,
    'updated_at', s.updated_at
  ) into v_settings
  from idea_app.education_teacher_settings s
  where s.user_id=auth.uid() and s.role='teacher';
  return v_settings;
end;
$function$;

create or replace function public.idea_lab_save_my_education_teacher_settings(
  p_formats jsonb,
  p_weekly_availability jsonb,
  p_timezone text default 'Asia/Tashkent'
)
returns jsonb
language plpgsql volatile security invoker set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_key text;
  v_cfg jsonb;
  v_day text;
  v_slots jsonb;
  v_slot jsonb;
  v_start time;
  v_end time;
  v_prev_start time;
  v_prev_end time;
  v_i integer;
  v_j integer;
  v_count integer;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;
  if p_timezone is distinct from 'Asia/Tashkent' then
    raise exception using errcode='22023', message='Only Asia/Tashkent timezone is supported';
  end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user_id and p.role='teacher') then
    raise exception using errcode='P0002', message='Teacher profile must be saved first';
  end if;
  if p_formats is null or jsonb_typeof(p_formats)<>'object' then
    raise exception using errcode='22023', message='Invalid lesson formats';
  end if;
  if (select count(*) from jsonb_object_keys(p_formats))<1 or (select count(*) from jsonb_object_keys(p_formats))>3 then
    raise exception using errcode='22023', message='Select one to three lesson formats';
  end if;
  for v_key,v_cfg in select key,value from jsonb_each(p_formats) loop
    if v_key not in ('individual','group','open') or jsonb_typeof(v_cfg)<>'object'
       or (select count(*) from jsonb_object_keys(v_cfg))<>3
       or not (v_cfg ? 'duration' and v_cfg ? 'delivery' and v_cfg ? 'capacity') then
      raise exception using errcode='22023', message='Invalid lesson format configuration';
    end if;
    if jsonb_typeof(v_cfg->'duration')<>'number'
       or not ((v_cfg->>'duration')::integer = any
         (case when v_key='individual' then array[30,45,60,90] else array[30,45,60,90,120] end))
       or jsonb_typeof(v_cfg->'delivery')<>'string'
       or v_cfg->>'delivery' not in ('online','offline','hybrid') then
      raise exception using errcode='22023', message='Invalid lesson duration or delivery mode';
    end if;
    if v_key='individual' then
      if v_cfg->'capacity'<>'null'::jsonb then
        raise exception using errcode='22023', message='Individual lessons do not have group capacity';
      end if;
    elsif jsonb_typeof(v_cfg->'capacity')<>'number' then
      raise exception using errcode='22023', message='Invalid lesson capacity';
    elsif v_key='group' and ((v_cfg->>'capacity')::integer<2 or (v_cfg->>'capacity')::integer>30) then
      raise exception using errcode='22023', message='Invalid group lesson capacity';
    elsif v_key='open' and ((v_cfg->>'capacity')::integer<5 or (v_cfg->>'capacity')::integer>100) then
      raise exception using errcode='22023', message='Invalid open lesson capacity';
    end if;
  end loop;

  if p_weekly_availability is null or jsonb_typeof(p_weekly_availability)<>'object' then
    raise exception using errcode='22023', message='Weekly availability must be an object';
  end if;
  if (select count(*) from jsonb_object_keys(p_weekly_availability))<>7 then
    raise exception using errcode='22023', message='Weekly availability must contain all seven days';
  end if;
  foreach v_day in array array['mon','tue','wed','thu','fri','sat','sun'] loop
    if not (p_weekly_availability ? v_day) then
      raise exception using errcode='22023', message='Weekly availability day is missing';
    end if;
    v_slots:=p_weekly_availability->v_day;
    if jsonb_typeof(v_slots)<>'array' or jsonb_array_length(v_slots)>6 then
      raise exception using errcode='22023', message='Each day may contain at most six time slots';
    end if;
    for v_i in 0..jsonb_array_length(v_slots)-1 loop
      v_slot:=v_slots->v_i;
      if jsonb_typeof(v_slot)<>'object'
         or (select count(*) from jsonb_object_keys(v_slot))<>2
         or not (v_slot ? 'start' and v_slot ? 'end')
         or jsonb_typeof(v_slot->'start')<>'string'
         or jsonb_typeof(v_slot->'end')<>'string'
         or (v_slot->>'start') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
         or (v_slot->>'end') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
        raise exception using errcode='22023', message='Invalid weekly time slot';
      end if;
      v_start:=(v_slot->>'start')::time;
      v_end:=(v_slot->>'end')::time;
      if v_end<=v_start then
        raise exception using errcode='22023', message='Time slot end must be after start';
      end if;
      for v_j in 0..v_i-1 loop
        v_prev_start:=(v_slots->v_j->>'start')::time;
        v_prev_end:=(v_slots->v_j->>'end')::time;
        if v_start<v_prev_end and v_end>v_prev_start then
          raise exception using errcode='22023', message='Weekly time slots must not overlap';
        end if;
      end loop;
    end loop;
  end loop;

  insert into idea_app.education_teacher_settings(user_id,role,formats,weekly_availability,timezone)
  values(v_user_id,'teacher',p_formats,p_weekly_availability,p_timezone)
  on conflict(user_id) do update set
    formats=excluded.formats,
    weekly_availability=excluded.weekly_availability,
    timezone=excluded.timezone,
    updated_at=now()
  returning jsonb_build_object(
    'formats',formats,'weekly_availability',weekly_availability,
    'timezone',timezone,'updated_at',updated_at
  ) into v_result;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_settings() from public,anon,authenticated;
revoke all on function public.idea_lab_save_my_education_teacher_settings(jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_settings() to authenticated;
grant execute on function public.idea_lab_save_my_education_teacher_settings(jsonb,jsonb,text) to authenticated;

comment on table idea_app.education_teacher_settings is
  'Private structured lesson-format and weekly availability settings for the authenticated teacher.';
commit;
