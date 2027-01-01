begin;

alter table idea_app.education_course_group_applications
  add column if not exists learner_read_at timestamptz;

create index if not exists education_course_group_applications_learner_unread_idx
  on idea_app.education_course_group_applications(learner_user_id, decided_at desc)
  where learner_read_at is null
    and status in ('accepted_trial','rejected','withdrawn');

create or replace function idea_app.reset_education_course_group_application_read_state()
returns trigger
language plpgsql
set search_path=''
as $function$
begin
  if new.status = 'pending' and old.status is distinct from new.status then
    new.learner_read_at := null;
  end if;
  return new;
end;
$function$;

revoke all on function idea_app.reset_education_course_group_application_read_state()
  from public, anon, authenticated;

drop trigger if exists education_course_group_application_reset_read_state
  on idea_app.education_course_group_applications;

create trigger education_course_group_application_reset_read_state
before update of status on idea_app.education_course_group_applications
for each row
execute function idea_app.reset_education_course_group_application_read_state();

create or replace function public.idea_lab_list_my_education_course_group_application_notifications()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;

  select coalesce(
    jsonb_agg(
      n.payload
      order by n.sort_at desc, n.application_id desc
    ),
    '[]'::jsonb
  )
  into v_result
  from (
    select
      a.id as application_id,
      coalesce(a.decided_at, a.created_at) as sort_at,
      jsonb_build_object(
        'application_id', a.id,
        'group_id', a.group_id,
        'recipient_role', case when g.teacher_user_id = v_user then 'teacher' else 'student' end,
        'learner_name', coalesce(ep.display_name, pr.display_name, 'O‘quvchi'),
        'course_title', c.title,
        'group_title', g.title,
        'status', a.status,
        'message', a.message,
        'created_at', a.created_at,
        'decided_at', a.decided_at,
        'learner_read_at', a.learner_read_at
      ) as payload
    from idea_app.education_course_group_applications a
    join idea_app.education_course_groups g on g.id = a.group_id
    join idea_app.education_courses c on c.id = g.course_id
    left join idea_app.education_profiles ep
      on ep.user_id = a.learner_user_id and ep.role = 'student'
    left join idea_app.profiles pr on pr.user_id = a.learner_user_id
    where
      (g.teacher_user_id = v_user and a.status = 'pending')
      or
      (a.learner_user_id = v_user and a.status in ('accepted_trial','rejected','withdrawn'))
    order by coalesce(a.decided_at, a.created_at) desc, a.id desc
    limit 80
  ) n;

  return v_result;
end;
$function$;

create or replace function public.idea_lab_mark_my_education_course_group_application_read(
  p_application_id uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid := auth.uid();
  v_status text;
  v_read_at timestamptz;
begin
  if v_user is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;

  update idea_app.education_course_group_applications
  set learner_read_at = coalesce(learner_read_at, now())
  where id = p_application_id
    and learner_user_id = v_user
    and status in ('accepted_trial','rejected','withdrawn')
  returning status, learner_read_at into v_status, v_read_at;

  if not found then
    raise exception using errcode='42501',
      message='Bildirishnoma topilmadi yoki uni o‘qishga ruxsatingiz yo‘q';
  end if;

  return jsonb_build_object(
    'application_id', p_application_id,
    'status', v_status,
    'learner_read_at', v_read_at
  );
end;
$function$;

revoke all on function public.idea_lab_list_my_education_course_group_application_notifications()
  from public, anon, authenticated;
revoke all on function public.idea_lab_mark_my_education_course_group_application_read(uuid)
  from public, anon, authenticated;

grant execute on function public.idea_lab_list_my_education_course_group_application_notifications()
  to authenticated;
grant execute on function public.idea_lab_mark_my_education_course_group_application_read(uuid)
  to authenticated;

commit;
