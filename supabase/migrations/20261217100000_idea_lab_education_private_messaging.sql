-- IDEA LAB Education: private, lesson-request-linked teacher/learner messaging.
-- Repository-only migration. Staging/production application requires separate explicit authorization.
begin;

create table if not exists idea_app.education_lesson_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null,
  lesson_id uuid not null,
  teacher_user_id uuid not null,
  learner_user_id uuid not null,
  sender_user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default pg_catalog.now(),
  read_at timestamptz,
  constraint education_lesson_messages_request_fk
    foreign key (request_id)
    references idea_app.education_lesson_requests(id)
    on delete cascade,
  constraint education_lesson_messages_sender_participant
    check (sender_user_id in (teacher_user_id,learner_user_id))
);

create index if not exists education_lesson_messages_request_time_idx
  on idea_app.education_lesson_messages(request_id,created_at,id);
create index if not exists education_lesson_messages_unread_idx
  on idea_app.education_lesson_messages(request_id,created_at)
  where read_at is null;

alter table idea_app.education_lesson_messages enable row level security;
alter table idea_app.education_lesson_messages force row level security;
revoke all on table idea_app.education_lesson_messages from public,anon,authenticated;

create or replace function public.idea_lab_list_education_lesson_messages(p_request_id uuid)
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
  if p_request_id is null or not exists(
    select 1 from idea_app.education_lesson_requests r
    where r.id=p_request_id and v_user in (r.teacher_user_id,r.learner_user_id)
  ) then
    raise exception using errcode='42501',message='Lesson conversation is not available';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'message_id',m.id,'sender_id',m.sender_user_id,'body',m.body,
    'created_at',m.created_at,'read_at',m.read_at
  ) order by m.created_at,m.id),'[]'::jsonb)
  into v_result
  from idea_app.education_lesson_messages m
  where m.request_id=p_request_id;
  return v_result;
end;
$function$;

create or replace function public.idea_lab_send_education_lesson_message(
  p_request_id uuid,
  p_body text
)
returns uuid
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_request idea_app.education_lesson_requests%rowtype;
  v_id uuid;
  v_recent_count integer;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if p_request_id is null or p_body is null
     or char_length(btrim(p_body)) not between 1 and 2000 then
    raise exception using errcode='22023',message='Message must contain 1 to 2000 characters';
  end if;

  select * into v_request
  from idea_app.education_lesson_requests r
  where r.id=p_request_id and v_user in (r.teacher_user_id,r.learner_user_id)
  for update;
  if not found or v_request.status not in ('pending','accepted') then
    raise exception using errcode='42501',message='Messaging is available only to active lesson-request participants';
  end if;

  select count(*) into v_recent_count
  from idea_app.education_lesson_messages m
  where m.request_id=p_request_id and m.sender_user_id=v_user
    and m.created_at>pg_catalog.clock_timestamp()-interval '1 minute';
  if v_recent_count>=20 then
    raise exception using errcode='54000',message='Message rate limit reached; try again shortly';
  end if;

  insert into idea_app.education_lesson_messages(
    request_id,lesson_id,teacher_user_id,learner_user_id,sender_user_id,body,created_at
  ) values (
    v_request.id,v_request.lesson_id,v_request.teacher_user_id,
    v_request.learner_user_id,v_user,btrim(p_body),pg_catalog.clock_timestamp()
  ) returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.idea_lab_mark_education_lesson_messages_read(p_request_id uuid)
returns integer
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
  if p_request_id is null or not exists(
    select 1 from idea_app.education_lesson_requests r
    where r.id=p_request_id and v_user in (r.teacher_user_id,r.learner_user_id)
  ) then
    raise exception using errcode='42501',message='Lesson conversation is not available';
  end if;

  update idea_app.education_lesson_messages m
  set read_at=pg_catalog.clock_timestamp()
  where m.request_id=p_request_id and m.sender_user_id<>v_user and m.read_at is null;
  get diagnostics v_count=row_count;
  return v_count;
end;
$function$;

create or replace function public.idea_lab_list_my_education_message_notifications()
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

  select coalesce(jsonb_agg(n.payload order by n.created_at desc,n.message_id desc),'[]'::jsonb)
  into v_result
  from (
    select
      m.id as message_id,
      m.created_at,
      jsonb_build_object(
        'message_id',m.id,
        'request_id',r.id,
        'lesson_id',r.lesson_id,
        'lesson_title',l.title,
        'sender_id',m.sender_user_id,
        'sender_display_name',case
          when r.teacher_user_id=v_user then coalesce((
            select p.display_name from idea_app.education_profiles p
            where p.user_id=r.learner_user_id and p.role='student'
          ),'O‘quvchi')
          else coalesce(nullif(r.teacher_display_name_snapshot,''),'Ustoz')
        end,
        'body',m.body,
        'created_at',m.created_at,
        'read_at',m.read_at
      ) as payload
    from idea_app.education_lesson_messages m
    join idea_app.education_lesson_requests r on r.id=m.request_id
    join idea_app.education_teacher_lessons l on l.id=r.lesson_id
    where v_user in (r.teacher_user_id,r.learner_user_id)
      and m.sender_user_id<>v_user
    order by m.created_at desc,m.id desc
    limit 50
  ) n;
  return v_result;
end;
$function$;

revoke all on function public.idea_lab_list_education_lesson_messages(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_send_education_lesson_message(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_mark_education_lesson_messages_read(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_message_notifications() from public,anon,authenticated;
grant execute on function public.idea_lab_list_education_lesson_messages(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_message_notifications() to authenticated;
grant execute on function public.idea_lab_send_education_lesson_message(uuid,text) to authenticated;
grant execute on function public.idea_lab_mark_education_lesson_messages_read(uuid) to authenticated;

comment on table idea_app.education_lesson_messages is
  'Private platform messages between the learner and teacher attached to a lesson request; no public contact details or payment actions.';
commit;
