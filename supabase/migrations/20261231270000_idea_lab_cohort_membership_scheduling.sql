begin;

create or replace function public.idea_lab_review_education_course_group_application(
 p_application_id uuid,p_decision text
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_app idea_app.education_course_group_applications%rowtype;
 v_group idea_app.education_course_groups%rowtype;
 v_member_count integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_decision not in ('accept_trial','reject') then
  raise exception using errcode='22023',message='Decision must be accept_trial or reject';
 end if;
 select * into v_app from idea_app.education_course_group_applications a
 where a.id=p_application_id for update;
 if not found then raise exception using errcode='P0002',message='Application not found'; end if;
 select * into v_group from idea_app.education_course_groups g
 where g.id=v_app.group_id and g.teacher_user_id=v_user for update;
 if not found or v_group.status not in ('collecting','trial') then
  raise exception using errcode='42501',message='Guruhni boshqarish huquqi yo‘q yoki qabul yopilgan';
 end if;
 if v_app.status<>'pending' then
  raise exception using errcode='55000',message='Application is no longer pending';
 end if;

 if p_decision='accept_trial' then
  select count(*) into v_member_count from idea_app.education_course_group_members m
  where m.group_id=v_group.id and m.member_status in ('trial','active');
  if v_member_count>=v_group.capacity then
   raise exception using errcode='54000',message='Guruh sig‘imi to‘lgan';
  end if;
  insert into idea_app.education_course_group_members(group_id,learner_user_id,member_status)
  values(v_group.id,v_app.learner_user_id,'trial')
  on conflict(group_id,learner_user_id) do update
   set member_status='trial',updated_at=now()
   where idea_app.education_course_group_members.member_status in ('withdrawn','suspended');
  update idea_app.education_course_group_applications
  set status='accepted_trial',decided_at=now() where id=v_app.id;
  update idea_app.education_course_groups set status='trial',updated_at=now()
  where id=v_group.id and status='collecting';

  insert into idea_app.education_scheduled_lesson_participants(
   session_id,teacher_user_id,learner_user_id,request_id,course_group_id
  )
  select gs.session_id,v_group.teacher_user_id,v_app.learner_user_id,null,v_group.id
  from idea_app.education_course_group_sessions gs
  join idea_app.education_scheduled_lessons s on s.id=gs.session_id and s.status='scheduled'
  where gs.group_id=v_group.id and gs.starts_at>now()
  on conflict(session_id,learner_user_id) do nothing;
 else
  update idea_app.education_course_group_applications
  set status='rejected',decided_at=now() where id=v_app.id;
 end if;
 return jsonb_build_object('application_id',v_app.id,'status',
  case when p_decision='accept_trial' then 'accepted_trial' else 'rejected' end);
end;
$function$;

create or replace function public.idea_lab_promote_education_course_group_member(
 p_group_id uuid,p_learner_user_id uuid
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_group idea_app.education_course_groups%rowtype;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select * into v_group from idea_app.education_course_groups g
 where g.id=p_group_id and g.teacher_user_id=v_user for update;
 if not found or v_group.status not in ('collecting','trial') then
  raise exception using errcode='42501',message='Guruhni boshqarish huquqi yo‘q yoki sinov qabul oynasi yopilgan';
 end if;
 update idea_app.education_course_group_members
 set member_status='active',updated_at=now()
 where group_id=p_group_id and learner_user_id=p_learner_user_id and member_status='trial';
 if not found then raise exception using errcode='P0002',message='Sinov a’zosi topilmadi'; end if;

 insert into idea_app.education_scheduled_lesson_participants(
  session_id,teacher_user_id,learner_user_id,request_id,course_group_id
 )
 select gs.session_id,v_group.teacher_user_id,p_learner_user_id,null,p_group_id
 from idea_app.education_course_group_sessions gs
 join idea_app.education_scheduled_lessons s on s.id=gs.session_id and s.status='scheduled'
 where gs.group_id=p_group_id and gs.starts_at>now()
 on conflict(session_id,learner_user_id) do nothing;

 return jsonb_build_object('group_id',p_group_id,'learner_user_id',p_learner_user_id,'status','active');
end;
$function$;

create or replace function public.idea_lab_start_education_course_group(p_group_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_active integer; v_released integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 perform 1 from idea_app.education_course_groups g
 where g.id=p_group_id and g.teacher_user_id=v_user and g.status in ('collecting','trial')
 for update;
 if not found then
  raise exception using errcode='42501',message='Guruhni boshlash huquqi yo‘q yoki guruh holati mos emas';
 end if;
 select count(*) into v_active from idea_app.education_course_group_members m
 where m.group_id=p_group_id and m.member_status='active';
 if v_active<1 then
  raise exception using errcode='22023',message='Rasmiy guruhni boshlashdan oldin kamida bitta o‘quvchini rasmiy qabul qiling';
 end if;

 update idea_app.education_course_group_applications a
 set status='withdrawn',decided_at=now()
 where a.group_id=p_group_id and a.status='accepted_trial'
  and exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=p_group_id and m.learner_user_id=a.learner_user_id and m.member_status='trial');

 delete from idea_app.education_scheduled_lesson_participants p
 where p.course_group_id=p_group_id and p.status='scheduled'
  and exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=p_group_id and m.learner_user_id=p.learner_user_id and m.member_status='trial')
  and exists(select 1 from idea_app.education_course_group_sessions gs
   where gs.session_id=p.session_id and gs.starts_at>now());

 update idea_app.education_course_group_members
 set member_status='withdrawn',updated_at=now()
 where group_id=p_group_id and member_status='trial';
 get diagnostics v_released=row_count;

 update idea_app.education_course_groups
 set status='active',updated_at=now()
 where id=p_group_id and teacher_user_id=v_user;

 return jsonb_build_object('group_id',p_group_id,'status','active',
  'member_count',v_active,'unpromoted_trial_members_released',v_released);
end;
$function$;

create or replace function public.idea_lab_list_my_education_course_group_sessions(p_group_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(row_data order by starts_at),'[]'::jsonb) into v_rows
 from (
  select gs.starts_at,jsonb_build_object(
   'session_id',gs.session_id,'group_id',gs.group_id,'group_title',g.title,
   'course_title',c.title,'level_title',l.title,'topic_id',t.id,'topic_number',t.topic_number,
   'topic_title',t.title,'session_type',gs.session_type,'starts_at',gs.starts_at,
   'ends_at',gs.ends_at,'timezone',g.timezone,'session_status',s.status,
   'participant_count',(select count(*) from idea_app.education_scheduled_lesson_participants p
    where p.session_id=gs.session_id),
   'teacher_owner',(g.teacher_user_id=v_user)
  ) as row_data
  from idea_app.education_course_group_sessions gs
  join idea_app.education_course_groups g on g.id=gs.group_id
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  join idea_app.education_course_topics t on t.id=gs.topic_id
  join idea_app.education_scheduled_lessons s on s.id=gs.session_id
  where (p_group_id is null or gs.group_id=p_group_id)
   and (g.teacher_user_id=v_user or exists(
    select 1 from idea_app.education_scheduled_lesson_participants sp
    join idea_app.education_course_group_members m
     on m.group_id=sp.course_group_id and m.learner_user_id=sp.learner_user_id
    where sp.session_id=gs.session_id and sp.course_group_id=g.id
     and sp.learner_user_id=v_user and sp.status='scheduled'
     and m.member_status in ('trial','active')
   ))
 ) rows;
 return v_rows;
end;
$function$;

revoke all on function public.idea_lab_review_education_course_group_application(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_promote_education_course_group_member(uuid,uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_start_education_course_group(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_course_group_sessions(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_review_education_course_group_application(uuid,text) to authenticated;
grant execute on function public.idea_lab_promote_education_course_group_member(uuid,uuid) to authenticated;
grant execute on function public.idea_lab_start_education_course_group(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_course_group_sessions(uuid) to authenticated;

commit;