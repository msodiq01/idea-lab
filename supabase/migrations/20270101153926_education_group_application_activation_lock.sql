begin;

create or replace function public.idea_lab_apply_to_education_course_group(
 p_group_id uuid,
 p_message text default ''
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_application_id uuid;
 v_status text;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;

 if not exists(
  select 1
  from idea_app.education_profiles p
  where p.user_id=v_user and p.role='student'
 ) then
  raise exception using errcode='42501',message='Student profile required';
 end if;

 if char_length(coalesce(p_message,''))>800 then
  raise exception using errcode='22023',message='Izoh juda uzun';
 end if;

 -- Serialize new applications against group activation and admission decisions.
 perform 1
 from idea_app.education_course_groups g
 join idea_app.education_courses c on c.id=g.course_id
 where g.id=p_group_id
  and g.status in ('collecting','trial')
  and c.status='published'
  and g.teacher_user_id<>v_user
 for update of g;
 if not found then
  raise exception using errcode='42501',message='Guruhga qabul hozir ochiq emas';
 end if;

 insert into idea_app.education_course_group_applications(
  group_id,learner_user_id,message
 )
 values(p_group_id,v_user,coalesce(p_message,''))
 on conflict(group_id,learner_user_id) do update
 set message=excluded.message,
     status='pending',
     decided_at=null
 where idea_app.education_course_group_applications.status in ('rejected','withdrawn')
 returning id,status into v_application_id,v_status;

 if v_application_id is null then
  select id,status
  into v_application_id,v_status
  from idea_app.education_course_group_applications
  where group_id=p_group_id and learner_user_id=v_user;
 end if;

 return jsonb_build_object(
  'application_id',v_application_id,
  'status',v_status
 );
end;
$function$;

revoke all on function public.idea_lab_apply_to_education_course_group(uuid,text)
 from public,anon,authenticated;
grant execute on function public.idea_lab_apply_to_education_course_group(uuid,text)
 to authenticated;

commit;
