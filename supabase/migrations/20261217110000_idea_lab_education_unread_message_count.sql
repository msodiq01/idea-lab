-- Exact unread-message count for the signed-in Education participant.
begin;

create or replace function public.idea_lab_count_my_education_unread_messages()
returns bigint
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user uuid:=auth.uid();
  v_count bigint;
begin
  if v_user is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;

  select count(*) into v_count
  from idea_app.education_lesson_messages m
  join idea_app.education_lesson_requests r on r.id=m.request_id
  where v_user in (r.teacher_user_id,r.learner_user_id)
    and m.sender_user_id<>v_user
    and m.read_at is null;

  return v_count;
end;
$function$;

revoke all on function public.idea_lab_count_my_education_unread_messages() from public,anon,authenticated;
grant execute on function public.idea_lab_count_my_education_unread_messages() to authenticated;

commit;
