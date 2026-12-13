-- IDEA LAB Education: learner requests to join a published lesson offering.
-- Repository-only migration. Staging/production application requires separate explicit authorization.
begin;

create unique index if not exists education_teacher_lessons_id_teacher_uidx
  on idea_app.education_teacher_lessons(id, teacher_user_id);

create table if not exists idea_app.education_lesson_requests (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null,
  learner_user_id uuid not null,
  learner_role text not null default 'student' check (learner_role='student'),
  teacher_user_id uuid not null,
  teacher_display_name_snapshot text not null default '',
  status text not null default 'pending'
    check (status in ('pending','accepted','declined','withdrawn')),
  learner_message text not null default '',
  teacher_response text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  withdrawn_at timestamptz,
  constraint education_lesson_requests_lesson_fk
    foreign key (lesson_id,teacher_user_id)
    references idea_app.education_teacher_lessons(id,teacher_user_id) on delete restrict,
  constraint education_lesson_requests_learner_fk
    foreign key (learner_user_id,learner_role)
    references idea_app.education_profiles(user_id,role) on delete cascade,
  constraint education_lesson_requests_distinct_people
    check (learner_user_id <> teacher_user_id),
  constraint education_lesson_requests_message_length
    check (char_length(learner_message) <= 600),
  constraint education_lesson_requests_response_length
    check (char_length(teacher_response) <= 600),
  constraint education_lesson_requests_state
    check (
      (status='pending' and decided_at is null and decided_by is null and withdrawn_at is null and teacher_response='') or
      (status in ('accepted','declined') and decided_at is not null and decided_by=teacher_user_id and withdrawn_at is null) or
      (status='withdrawn' and decided_at is null and decided_by is null and withdrawn_at is not null and teacher_response='')
    )
);


-- Preserve the teacher's display name on each request so learner history remains
-- readable after the teacher withdraws or edits the public profile.
create or replace function idea_app.capture_education_lesson_request_teacher_name()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
begin
  if new.teacher_display_name_snapshot = '' then
    select p.display_name into new.teacher_display_name_snapshot
    from idea_app.education_teacher_public_profiles p
    where p.user_id=new.teacher_user_id;
  end if;
  if new.teacher_display_name_snapshot is null or new.teacher_display_name_snapshot = '' then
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

create unique index if not exists education_lesson_requests_one_pending_uidx
  on idea_app.education_lesson_requests(learner_user_id,lesson_id)
  where status='pending';
create index if not exists education_lesson_requests_teacher_created_idx
  on idea_app.education_lesson_requests(teacher_user_id,created_at desc);
create index if not exists education_lesson_requests_learner_created_idx
  on idea_app.education_lesson_requests(learner_user_id,created_at desc);

alter table idea_app.education_lesson_requests enable row level security;
alter table idea_app.education_lesson_requests force row level security;
revoke all on table idea_app.education_lesson_requests from public,anon,authenticated;
grant usage on schema idea_app to authenticated;

create or replace function public.idea_lab_submit_education_lesson_request(
  p_lesson_id uuid,
  p_message text default ''
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_learner uuid:=auth.uid();
  v_teacher uuid;
  v_id uuid;
begin
  if v_learner is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_lesson_id is null or char_length(coalesce(p_message,'')) > 600 then
    raise exception using errcode='22023',message='Invalid lesson request';
  end if;
  if not exists (
    select 1 from idea_app.education_profiles p
    where p.user_id=v_learner and p.role='student'
  ) then
    raise exception using errcode='P0002',message='Student profile required';
  end if;

  select l.teacher_user_id into v_teacher
  from idea_app.education_teacher_lessons l
  where l.id=p_lesson_id
    and l.status='published'
    and l.published_at is not null
    and idea_private.education_teacher_is_public(l.teacher_user_id);

  if v_teacher is null then
    raise exception using errcode='P0002',message='Published lesson is unavailable';
  end if;
  if v_teacher=v_learner then
    raise exception using errcode='42501',message='Learners cannot request their own lesson';
  end if;
  if exists (
    select 1 from idea_app.education_lesson_requests r
    where r.learner_user_id=v_learner and r.lesson_id=p_lesson_id
      and r.status='accepted'
  ) then
    raise exception using errcode='23505',message='This lesson request was already accepted';
  end if;

  insert into idea_app.education_lesson_requests(
    lesson_id,learner_user_id,teacher_user_id,learner_message
  ) values (
    p_lesson_id,v_learner,v_teacher,trim(coalesce(p_message,''))
  ) returning id into v_id;

  return jsonb_build_object('request_id',v_id,'status','pending','created_at',now());
exception
  when unique_violation then
    raise exception using errcode='23505',message='An active request already exists for this lesson';
end;
$function$;

create or replace function public.idea_lab_list_my_education_lesson_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,'lesson_id',r.lesson_id,'lesson_title',l.title,
    'teacher_display_name',r.teacher_display_name_snapshot,'status',r.status,
    'learner_message',r.learner_message,'teacher_response',r.teacher_response,
    'created_at',r.created_at,'decided_at',r.decided_at,'withdrawn_at',r.withdrawn_at
  ) order by r.created_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_requests r
  join idea_app.education_teacher_lessons l on l.id=r.lesson_id
  join idea_app.education_teacher_public_profiles p on p.user_id=r.teacher_user_id
  where r.learner_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_withdraw_my_education_lesson_request(p_request_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_count integer;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  update idea_app.education_lesson_requests
  set status='withdrawn',withdrawn_at=now()
  where id=p_request_id and learner_user_id=v_user and status='pending';
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Pending request not found';
  end if;
  return true;
end;
$function$;

create or replace function public.idea_lab_list_teacher_education_lesson_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_result jsonb;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'request_id',r.id,'lesson_id',r.lesson_id,'lesson_title',l.title,
    'learner_display_name',s.display_name,'status',r.status,
    'learner_message',r.learner_message,'teacher_response',r.teacher_response,
    'created_at',r.created_at,'decided_at',r.decided_at
  ) order by r.created_at desc),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_requests r
  join idea_app.education_teacher_lessons l on l.id=r.lesson_id
  join idea_app.education_profiles s on s.user_id=r.learner_user_id and s.role='student'
  where r.teacher_user_id=v_user;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_decide_education_lesson_request(
  p_request_id uuid,
  p_accept boolean,
  p_response text default ''
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_request idea_app.education_lesson_requests%rowtype;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_request_id is null or p_accept is null or char_length(coalesce(p_response,'')) > 600 then
    raise exception using errcode='22023',message='Invalid teacher decision';
  end if;

  select * into v_request
  from idea_app.education_lesson_requests r
  where r.id=p_request_id and r.teacher_user_id=v_user
  for update;
  if not found or v_request.status <> 'pending' then
    raise exception using errcode='P0002',message='Pending request not found';
  end if;
  update idea_app.education_lesson_requests
  set status=case when p_accept then 'accepted' else 'declined' end,
      teacher_response=trim(coalesce(p_response,'')),
      decided_at=now(),decided_by=v_user
  where id=p_request_id
  returning * into v_request;

  return jsonb_build_object(
    'request_id',v_request.id,'status',v_request.status,
    'teacher_response',v_request.teacher_response,'decided_at',v_request.decided_at
  );
end;
$function$;

revoke all on function public.idea_lab_submit_education_lesson_request(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_lesson_requests() from public,anon,authenticated;
revoke all on function public.idea_lab_withdraw_my_education_lesson_request(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_teacher_education_lesson_requests() from public,anon,authenticated;
revoke all on function public.idea_lab_decide_education_lesson_request(uuid,boolean,text) from public,anon,authenticated;

grant execute on function public.idea_lab_submit_education_lesson_request(uuid,text) to authenticated;
grant execute on function public.idea_lab_list_my_education_lesson_requests() to authenticated;
grant execute on function public.idea_lab_withdraw_my_education_lesson_request(uuid) to authenticated;
grant execute on function public.idea_lab_list_teacher_education_lesson_requests() to authenticated;
grant execute on function public.idea_lab_decide_education_lesson_request(uuid,boolean,text) to authenticated;

comment on table idea_app.education_lesson_requests is
  'Private learner-to-teacher expressions of interest for published offerings. Not an enrollment, booking, payment, or live session.';
commit;
