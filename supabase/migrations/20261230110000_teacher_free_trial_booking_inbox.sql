-- Expose learner booking details to the owning teacher's free-trial schedule only.
create or replace function idea_private.get_my_education_free_trial_slots()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_result jsonb;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher_id and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'slot_id',s.id,'starts_at',s.starts_at,'ends_at',s.ends_at,
    'timezone',s.timezone,'status',s.status,
    'booking_status',b.status,
    'booking_id',b.id,
    'learner_display_name',coalesce(lp.display_name,'O‘quvchi')
  ) order by s.starts_at),'[]'::jsonb)
  into v_result
  from idea_app.education_free_trial_slots s
  left join lateral (
    select x.id,x.status,x.learner_user_id
    from idea_app.education_free_trial_bookings x
    where x.slot_id=s.id
    order by x.created_at desc limit 1
  ) b on true
  left join idea_app.education_profiles lp
    on lp.user_id=b.learner_user_id and lp.role='student'
  where s.teacher_user_id=v_teacher_id
    and s.starts_at>=now()-interval '7 days'
    and s.starts_at<=now()+interval '90 days';

  return v_result;
end;
$function$;
