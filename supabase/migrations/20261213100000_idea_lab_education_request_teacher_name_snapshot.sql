-- IDEA LAB Education: preserve teacher name snapshots in learner request history.
-- Repository-only migration. Apply to staging/production only with separate explicit authorization.
begin;
alter table idea_app.education_lesson_requests
  add column if not exists teacher_display_name_snapshot text not null default '';
update idea_app.education_lesson_requests r
set teacher_display_name_snapshot=p.display_name
from idea_app.education_teacher_public_profiles p
where p.user_id=r.teacher_user_id and r.teacher_display_name_snapshot='';
create or replace function idea_app.capture_education_lesson_request_teacher_name()
returns trigger language plpgsql security definer set search_path=''
as $function$
begin
  if new.teacher_display_name_snapshot='' then
    select p.display_name into new.teacher_display_name_snapshot
    from idea_app.education_teacher_public_profiles p where p.user_id=new.teacher_user_id;
  end if;
  if new.teacher_display_name_snapshot is null or new.teacher_display_name_snapshot='' then
    raise exception using errcode='23502',message='Teacher display name snapshot is required';
  end if;
  return new;
end;
$function$;
revoke all on function idea_app.capture_education_lesson_request_teacher_name() from public,anon,authenticated;
drop trigger if exists education_lesson_request_teacher_name_snapshot on idea_app.education_lesson_requests;
create trigger education_lesson_request_teacher_name_snapshot
before insert on idea_app.education_lesson_requests
for each row execute function idea_app.capture_education_lesson_request_teacher_name();
create or replace function public.idea_lab_list_my_education_lesson_requests()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
  if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,'lesson_id',r.lesson_id,'lesson_title',l.title,
    'teacher_display_name',r.teacher_display_name_snapshot,'status',r.status,
    'learner_message',r.learner_message,'teacher_response',r.teacher_response,
    'created_at',r.created_at,'decided_at',r.decided_at,'withdrawn_at',r.withdrawn_at,
    'schedule_proposal',case when sp.id is null then null else jsonb_build_object(
      'proposal_id',sp.id,'status',sp.status,'timezone',sp.timezone,
      'options',coalesce((select jsonb_agg(jsonb_build_object(
        'option_id',o.id,'starts_at',o.starts_at,'ends_at',o.ends_at,'status',o.status
      ) order by o.starts_at) from idea_app.education_lesson_schedule_options o where o.proposal_id=sp.id),'[]'::jsonb)
    ) end,
    'scheduled_session',case when ss.id is null then null else jsonb_build_object(
      'session_id',ss.id,'starts_at',ss.starts_at,'ends_at',ss.ends_at,'timezone',ss.timezone,'status',ss.status
    ) end
  ) order by r.created_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_requests r
  join idea_app.education_teacher_lessons l on l.id=r.lesson_id
  left join idea_app.education_lesson_schedule_proposals sp on sp.request_id=r.id
  left join idea_app.education_lesson_sessions ss on ss.request_id=r.id
  where r.learner_user_id=v_user;
  return v_result;
end;
$function$;
revoke all on function public.idea_lab_list_my_education_lesson_requests() from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_lesson_requests() to authenticated;
comment on column idea_app.education_lesson_requests.teacher_display_name_snapshot is
  'Immutable display-name snapshot captured when the learner submits the request; retained for private request history.';
commit;
