begin;

create or replace function public.idea_lab_start_education_course_group(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_active integer;
 v_released integer;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;

 perform 1 from idea_app.education_course_groups g
 where g.id=p_group_id
  and g.teacher_user_id=v_user
  and g.status in ('collecting','trial')
 for update;
 if not found then
  raise exception using errcode='42501',message='Guruhni boshlash huquqi yo‘q yoki guruh holati mos emas';
 end if;

 if exists (
  select 1
  from idea_app.education_course_group_applications a
  where a.group_id=p_group_id
   and a.status='pending'
 ) then
  raise exception using errcode='55000',
   message='Guruhni boshlashdan oldin barcha qabul so‘rovlarini ko‘rib chiqing';
 end if;

 select count(*) into v_active
 from idea_app.education_course_group_members m
 where m.group_id=p_group_id
  and m.member_status='active';
 if v_active<1 then
  raise exception using errcode='22023',
   message='Rasmiy guruhni boshlashdan oldin kamida bitta o‘quvchini rasmiy qabul qiling';
 end if;

 update idea_app.education_course_group_applications a
 set status='withdrawn',decided_at=now()
 where a.group_id=p_group_id
  and a.status='accepted_trial'
  and exists (
   select 1 from idea_app.education_course_group_members m
   where m.group_id=p_group_id
    and m.learner_user_id=a.learner_user_id
    and m.member_status='trial'
  );

 delete from idea_app.education_scheduled_lesson_participants p
 where p.course_group_id=p_group_id
  and p.status='scheduled'
  and exists (
   select 1 from idea_app.education_course_group_members m
   where m.group_id=p_group_id
    and m.learner_user_id=p.learner_user_id
    and m.member_status='trial'
  )
  and exists (
   select 1 from idea_app.education_course_group_sessions gs
   where gs.session_id=p.session_id
    and gs.starts_at>now()
  );

 update idea_app.education_course_group_members
 set member_status='withdrawn',updated_at=now()
 where group_id=p_group_id
  and member_status='trial';
 get diagnostics v_released=row_count;

 update idea_app.education_course_groups
 set status='active',updated_at=now()
 where id=p_group_id
  and teacher_user_id=v_user;

 return jsonb_build_object(
  'group_id',p_group_id,
  'status','active',
  'member_count',v_active,
  'unpromoted_trial_members_released',v_released
 );
end;
$function$;

create or replace function public.idea_lab_list_my_education_courses_and_groups()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_courses jsonb;
 v_groups jsonb;
 v_apps jsonb;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;

 select coalesce(jsonb_agg(course_row order by updated_at desc),'[]'::jsonb)
 into v_courses
 from (
  select jsonb_build_object(
   'course_id',c.id,
   'title',c.title,
   'subject_label',c.subject_label,
   'grade_label',c.grade_label,
   'description',c.description,
   'status',c.status,
   'updated_at',c.updated_at,
   'levels',(
    select coalesce(jsonb_agg(
     jsonb_build_object(
      'level_id',l.id,
      'level_number',l.level_number,
      'title',l.title,
      'description',l.description,
      'pass_score',l.pass_score,
      'topics',(
       select coalesce(jsonb_agg(
        jsonb_build_object(
         'topic_id',t.id,
         'topic_number',t.topic_number,
         'title',t.title,
         'description',t.description,
         'learning_objective',t.learning_objective
        ) order by t.topic_number
       ),'[]'::jsonb)
       from idea_app.education_course_topics t
       where t.level_id=l.id
      )
     ) order by l.level_number
    ),'[]'::jsonb)
    from idea_app.education_course_levels l
    where l.course_id=c.id
   )
  ) as course_row,
  c.updated_at
  from idea_app.education_courses c
  where c.teacher_user_id=v_user
 ) owned;

 select coalesce(jsonb_agg(group_row order by created_at desc),'[]'::jsonb)
 into v_groups
 from (
  select jsonb_build_object(
   'group_id',g.id,
   'course_id',g.course_id,
   'level_id',g.level_id,
   'title',g.title,
   'status',g.status,
   'capacity',g.capacity,
   'timezone',g.timezone,
   'teacher_owner',(g.teacher_user_id=v_user),
   'course_title',c.title,
   'subject_label',c.subject_label,
   'grade_label',c.grade_label,
   'level_title',l.title,
   'member_status',m.member_status,
   'member_count',(
    select count(*)
    from idea_app.education_course_group_members mm
    where mm.group_id=g.id
     and mm.member_status in ('trial','active')
   ),
   'schedule_rules',(
    select coalesce(jsonb_agg(
     jsonb_build_object(
      'session_type',sr.session_type,
      'weekday',sr.weekday,
      'starts_at',to_char(sr.starts_at_local,'HH24:MI'),
      'duration_minutes',sr.duration_minutes
     ) order by sr.weekday,sr.starts_at_local
    ),'[]'::jsonb)
    from idea_app.education_course_group_schedule_rules sr
    where sr.group_id=g.id
   )
  ) as group_row,
  g.created_at
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  left join idea_app.education_course_group_members m
   on m.group_id=g.id and m.learner_user_id=v_user
  where g.teacher_user_id=v_user
   or m.member_status in ('trial','active')
 ) mine;

 select coalesce(jsonb_agg(
  jsonb_build_object(
   'application_id',a.id,
   'group_id',a.group_id,
   'learner_user_id',a.learner_user_id,
   'learner_name',coalesce(ep.display_name,pr.display_name,'O‘quvchi'),
   'status',a.status,
   'member_status',m.member_status,
   'message',a.message,
   'created_at',a.created_at,
   'group_title',g.title,
   'course_title',c.title,
   'subject_label',c.subject_label
  ) order by a.created_at desc
 ),'[]'::jsonb)
 into v_apps
 from idea_app.education_course_group_applications a
 join idea_app.education_course_groups g on g.id=a.group_id
 join idea_app.education_courses c on c.id=g.course_id
 left join idea_app.education_profiles ep
  on ep.user_id=a.learner_user_id
 left join idea_app.profiles pr
  on pr.user_id=a.learner_user_id
 left join idea_app.education_course_group_members m
  on m.group_id=a.group_id and m.learner_user_id=a.learner_user_id
 where a.learner_user_id=v_user
  or g.teacher_user_id=v_user;

 return jsonb_build_object(
  'courses',v_courses,
  'groups',v_groups,
  'applications',v_apps
 );
end;
$function$;

revoke all on function public.idea_lab_start_education_course_group(uuid)
 from public,anon,authenticated;
grant execute on function public.idea_lab_start_education_course_group(uuid)
 to authenticated;

revoke all on function public.idea_lab_list_my_education_courses_and_groups()
 from public,anon,authenticated;
grant execute on function public.idea_lab_list_my_education_courses_and_groups()
 to authenticated;

commit;
