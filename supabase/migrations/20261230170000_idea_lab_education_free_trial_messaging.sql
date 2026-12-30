-- IDEA LAB Education: private teacher/learner chat for free-trial bookings.
begin;
create table if not exists idea_app.education_free_trial_messages (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references idea_app.education_free_trial_bookings(id) on delete cascade,
 teacher_user_id uuid not null,
 learner_user_id uuid not null,
 sender_user_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default pg_catalog.now(),
 read_at timestamptz,
 constraint education_free_trial_messages_sender_participant
   check (sender_user_id in (teacher_user_id,learner_user_id))
);
create index if not exists education_free_trial_messages_booking_time_idx
 on idea_app.education_free_trial_messages(booking_id,created_at,id);
create index if not exists education_free_trial_messages_unread_idx
 on idea_app.education_free_trial_messages(booking_id,created_at) where read_at is null;
alter table idea_app.education_free_trial_messages enable row level security;
alter table idea_app.education_free_trial_messages force row level security;
revoke all on table idea_app.education_free_trial_messages from public,anon,authenticated;

create or replace function public.idea_lab_list_education_trial_messages(p_booking_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_booking_id is null or not exists (
  select 1 from idea_app.education_free_trial_bookings b
  where b.id=p_booking_id and v_user in (b.teacher_user_id,b.learner_user_id)
 ) then raise exception using errcode='42501',message='Trial conversation is not available'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'message_id',m.id,'sender_id',m.sender_user_id,'body',m.body,
  'created_at',m.created_at,'read_at',m.read_at
 ) order by m.created_at,m.id),'[]'::jsonb)
 into v_result from idea_app.education_free_trial_messages m where m.booking_id=p_booking_id;
 return v_result;
end;
$function$;

create or replace function public.idea_lab_send_education_trial_message(p_booking_id uuid,p_body text)
returns uuid language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_booking idea_app.education_free_trial_bookings%rowtype;
 v_id uuid;
 v_recent_count integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_booking_id is null or p_body is null
    or char_length(btrim(p_body)) not between 1 and 2000 then
  raise exception using errcode='22023',message='Message must contain 1 to 2000 characters';
 end if;
 select * into v_booking from idea_app.education_free_trial_bookings b
 where b.id=p_booking_id and v_user in (b.teacher_user_id,b.learner_user_id) for update;
 if not found or v_booking.status<>'booked' then
  raise exception using errcode='42501',message='Messaging is available only for an active trial booking';
 end if;
 select count(*) into v_recent_count from idea_app.education_free_trial_messages m
 where m.booking_id=p_booking_id and m.sender_user_id=v_user
 and m.created_at>pg_catalog.clock_timestamp()-interval '1 minute';
 if v_recent_count>=20 then
  raise exception using errcode='54000',message='Message rate limit reached; try again shortly';
 end if;
 insert into idea_app.education_free_trial_messages(
  booking_id,teacher_user_id,learner_user_id,sender_user_id,body,created_at
 ) values (
  v_booking.id,v_booking.teacher_user_id,v_booking.learner_user_id,
  v_user,btrim(p_body),pg_catalog.clock_timestamp()
 ) returning id into v_id;
 return v_id;
end;
$function$;

create or replace function public.idea_lab_mark_education_trial_messages_read(p_booking_id uuid)
returns integer language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_count integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_booking_id is null or not exists (
  select 1 from idea_app.education_free_trial_bookings b
  where b.id=p_booking_id and v_user in (b.teacher_user_id,b.learner_user_id)
 ) then raise exception using errcode='42501',message='Trial conversation is not available'; end if;
 update idea_app.education_free_trial_messages m
 set read_at=pg_catalog.clock_timestamp()
 where m.booking_id=p_booking_id and m.sender_user_id<>v_user and m.read_at is null;
 get diagnostics v_count=row_count;
 return v_count;
end;
$function$;

revoke all on function public.idea_lab_list_education_trial_messages(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_send_education_trial_message(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_mark_education_trial_messages_read(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_list_education_trial_messages(uuid) to authenticated;
grant execute on function public.idea_lab_send_education_trial_message(uuid,text) to authenticated;
grant execute on function public.idea_lab_mark_education_trial_messages_read(uuid) to authenticated;
comment on table idea_app.education_free_trial_messages is
 'Private teacher/learner messages attached to one free-trial booking; participant-only access through validated RPCs.';
commit;
