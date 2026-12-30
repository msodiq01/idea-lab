begin;

-- Cohort groups use the existing scheduled-lesson / LiveKit / assessment engine.
alter table idea_app.education_course_groups
  add column if not exists internal_lesson_id uuid;

alter table idea_app.education_course_groups
  drop constraint if exists education_course_groups_capacity_check;
alter table idea_app.education_course_groups
  add constraint education_course_groups_capacity_check
  check (capacity between 2 and 30);

alter table idea_app.education_course_groups
  add constraint education_course_groups_internal_lesson_fk
  foreign key (internal_lesson_id)
  references idea_app.education_teacher_lessons(id)
  on delete restrict;

create unique index if not exists education_course_groups_internal_lesson_uidx
  on idea_app.education_course_groups(internal_lesson_id)
  where internal_lesson_id is not null;

-- A scheduled participant may come either from the legacy lesson-request flow
-- or from an accepted member of a private cohort.
alter table idea_app.education_scheduled_lesson_participants
  alter column request_id drop not null;
alter table idea_app.education_scheduled_lesson_participants
  add column if not exists course_group_id uuid;

alter table idea_app.education_scheduled_lesson_participants
  add constraint education_scheduled_participant_cohort_member_fk
  foreign key (course_group_id, learner_user_id)
  references idea_app.education_course_group_members(group_id, learner_user_id)
  on delete restrict;

alter table idea_app.education_scheduled_lesson_participants
  add constraint education_scheduled_participant_source_check
  check (
    (request_id is not null and course_group_id is null)
    or
    (request_id is null and course_group_id is not null)
  );

create table if not exists idea_app.education_course_group_sessions (
  session_id uuid primary key
    references idea_app.education_scheduled_lessons(id) on delete restrict,
  group_id uuid not null
    references idea_app.education_course_groups(id) on delete restrict,
  topic_id uuid not null
    references idea_app.education_course_topics(id) on delete restrict,
  schedule_rule_id uuid not null
    references idea_app.education_course_group_schedule_rules(id) on delete restrict,
  session_type text not null check (session_type in ('lecture','practical')),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint education_course_group_sessions_time_check check (ends_at > starts_at),
  constraint education_course_group_sessions_unique_start unique(group_id, starts_at)
);

create index if not exists education_course_group_sessions_calendar_idx
  on idea_app.education_course_group_sessions(group_id, starts_at);

alter table idea_app.education_course_group_sessions enable row level security;
alter table idea_app.education_course_group_sessions force row level security;
revoke all on table idea_app.education_course_group_sessions from public,anon,authenticated;
create policy education_course_group_sessions_deny_direct_client_access
  on idea_app.education_course_group_sessions
  for all to anon,authenticated using(false) with check(false);

-- Create one private, unpublished lesson record per cohort. Its only purpose is
-- to satisfy the existing scheduled lesson / session-plan lesson reference.
create or replace function public.idea_lab_create_my_education_course_group(
 p_course_id uuid,p_level_id uuid,p_title text,p_capacity integer,p_timezone text,p_schedule_rules jsonb
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_group_id uuid;
 v_internal_lesson_id uuid;
 v_course idea_app.education_courses%rowtype;
 v_slot jsonb;
 v_lecture_count integer:=0;
 v_practical_count integer:=0;
begin
 if v_user is null then
  raise exception using errcode='28000',message='Authentication required';
 end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 if char_length(btrim(coalesce(p_title,''))) not between 2 and 120
  or p_capacity not between 2 and 30
  or char_length(coalesce(p_timezone,'')) not between 1 and 80
  or not exists(select 1 from pg_catalog.pg_timezone_names z where z.name=p_timezone)
  or jsonb_typeof(p_schedule_rules) is distinct from 'array'
  or jsonb_array_length(p_schedule_rules) not between 4 and 14 then
  raise exception using errcode='22023',message='Guruh nomi, sig‘imi, vaqt mintaqasi yoki haftalik jadval noto‘g‘ri';
 end if;

 select * into v_course from idea_app.education_courses c
 where c.id=p_course_id and c.teacher_user_id=v_user and c.status='published';
 if not found or not exists(
  select 1 from idea_app.education_course_levels l
  where l.id=p_level_id and l.course_id=p_course_id
 ) then
  raise exception using errcode='42501',message='E’lon qilingan kurs darajasi topilmadi yoki sizga tegishli emas';
 end if;

 for v_slot in select value from jsonb_array_elements(p_schedule_rules) loop
  if jsonb_typeof(v_slot) is distinct from 'object'
   or coalesce(v_slot->>'session_type','') not in ('lecture','practical')
   or coalesce(v_slot->>'weekday','') !~ '^[0-6]$'
   or coalesce(v_slot->>'starts_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   or coalesce((v_slot->>'duration_minutes')::integer,60) not in (45,60,90,120) then
   raise exception using errcode='22023',message='Jadvaldagi kun, vaqt yoki davomiylik noto‘g‘ri';
  end if;
  if v_slot->>'session_type'='lecture' then
   v_lecture_count:=v_lecture_count+1;
  else
   v_practical_count:=v_practical_count+1;
  end if;
 end loop;
 if v_lecture_count<2 or v_practical_count<2 then
  raise exception using errcode='22023',message='Haftasiga kamida 2 ta ma’ruza va 2 ta amaliy dars belgilang';
 end if;
 if exists(
  select 1 from (
   select (value->>'weekday')||'|'||(value->>'starts_at') as slot_key
   from jsonb_array_elements(p_schedule_rules)
  ) x group by slot_key having count(*)>1
 ) then
  raise exception using errcode='23505',message='Hafta kuni va vaqti takrorlangan';
 end if;

 insert into idea_app.education_course_groups(
  course_id,level_id,teacher_user_id,title,capacity,timezone
 ) values(p_course_id,p_level_id,v_user,btrim(p_title),p_capacity,p_timezone)
 returning id into v_group_id;

 insert into idea_app.education_teacher_lessons(
  teacher_user_id,teacher_role,title,subject_slug,summary,description,
  level,lesson_format,delivery,duration_minutes,capacity,status
 ) values(
  v_user,'teacher',
  left(v_course.title||' · '||btrim(p_title),120),
  'course-'||replace(v_group_id::text,'-',''),
  left(coalesce(nullif(btrim(v_course.description),''),'Yopiq kurs guruhi uchun ichki dars yozuvi.'),240),
  left(coalesce(nullif(btrim(v_course.description),''),'Ushbu dars yozuvi IDEA LAB Education kurs guruhi sessiyalarini boshqarish uchun ishlatiladi.'),4000),
  'all','group','online',60,p_capacity,'draft'
 ) returning id into v_internal_lesson_id;

 update idea_app.education_course_groups
 set internal_lesson_id=v_internal_lesson_id,updated_at=now()
 where id=v_group_id;

 for v_slot in select value from jsonb_array_elements(p_schedule_rules) loop
  insert into idea_app.education_course_group_schedule_rules(
   group_id,session_type,weekday,starts_at_local,duration_minutes
  ) values(
   v_group_id,v_slot->>'session_type',(v_slot->>'weekday')::smallint,
   (v_slot->>'starts_at')::time,(v_slot->>'duration_minutes')::integer
  );
 end loop;

 return jsonb_build_object('group_id',v_group_id,'status','collecting',
  'weekly_lectures',v_lecture_count,'weekly_practicals',v_practical_count);
end;
$function$;

create or replace function public.idea_lab_create_education_course_group_session(
 p_group_id uuid,p_topic_id uuid,p_session_type text,p_starts_at timestamptz
)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_group idea_app.education_course_groups%rowtype;
 v_rule idea_app.education_course_group_schedule_rules%rowtype;
 v_topic idea_app.education_course_topics%rowtype;
 v_session_id uuid;
 v_ends_at timestamptz;
 v_member_count integer:=0;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_group_id is null or p_topic_id is null or p_session_type not in ('lecture','practical') or p_starts_at is null then
  raise exception using errcode='22023',message='Dars guruhi, mavzu, turi va vaqti kerak';
 end if;

 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_group_id::text,0));
 select * into v_group from idea_app.education_course_groups g
 where g.id=p_group_id and g.teacher_user_id=v_user and g.status in ('trial','active')
 for update;
 if not found then raise exception using errcode='42501',message='Faol yoki sinov guruhini boshqarish huquqi yo‘q'; end if;
 if v_group.internal_lesson_id is null then
  raise exception using errcode='55000',message='Guruhning ichki dars bog‘lanishi tayyor emas';
 end if;
 if p_starts_at<now()+interval '30 minutes' or p_starts_at>now()+interval '90 days'
  or extract(second from p_starts_at)<>0 then
  raise exception using errcode='22023',message='Dars 30 daqiqadan 90 kungacha oldindan va butun daqiqada belgilanadi';
 end if;

 select * into v_topic from idea_app.education_course_topics t
 where t.id=p_topic_id and t.course_id=v_group.course_id
  and t.level_id=v_group.level_id;
 if not found then raise exception using errcode='22023',message='Mavzu tanlangan guruh darajasiga tegishli emas'; end if;

 select * into v_rule from idea_app.education_course_group_schedule_rules r
 where r.group_id=p_group_id
  and r.session_type=p_session_type
  and r.weekday=extract(dow from p_starts_at at time zone v_group.timezone)::smallint
  and r.starts_at_local=(p_starts_at at time zone v_group.timezone)::time;
 if not found then
  raise exception using errcode='22023',message='Tanlangan sana va vaqt guruhning haftalik jadvaliga mos kelmaydi';
 end if;
 v_ends_at:=p_starts_at+make_interval(mins=>v_rule.duration_minutes);

 if v_group.status='trial' then
  select count(*) into v_member_count from idea_app.education_course_group_members m
  where m.group_id=p_group_id and m.member_status='trial';
 else
  select count(*) into v_member_count from idea_app.education_course_group_members m
  where m.group_id=p_group_id and m.member_status='active';
 end if;
 if v_member_count<1 then
  raise exception using errcode='22023',message='Dars yaratishdan oldin guruhda tegishli a’zolar bo‘lishi kerak';
 end if;

 if exists(
  select 1 from idea_app.education_scheduled_lessons s
  where s.teacher_user_id=v_user and s.status='scheduled'
   and tstzrange(s.starts_at,s.ends_at,'[)') && tstzrange(p_starts_at,v_ends_at,'[)')
 ) or exists(
  select 1 from idea_app.education_free_trial_slots fs
  join idea_app.education_free_trial_bookings fb on fb.slot_id=fs.id
  where fs.teacher_user_id=v_user and fb.status='booked'
   and tstzrange(fs.starts_at,fs.ends_at,'[)') && tstzrange(p_starts_at,v_ends_at,'[)')
 ) then
  raise exception using errcode='23P01',message='Ustozning bu vaqtda boshqa darsi yoki sinov bandi bor';
 end if;

 insert into idea_app.education_scheduled_lessons(
  lesson_id,teacher_user_id,starts_at,ends_at,timezone,lesson_format,capacity
 ) values(
  v_group.internal_lesson_id,v_user,p_starts_at,v_ends_at,v_group.timezone,'group',v_group.capacity
 ) returning id into v_session_id;

 insert into idea_app.education_course_group_sessions(
  session_id,group_id,topic_id,schedule_rule_id,session_type,starts_at,ends_at
 ) values(
  v_session_id,p_group_id,p_topic_id,v_rule.id,p_session_type,p_starts_at,v_ends_at
 );

 insert into idea_app.education_scheduled_lesson_participants(
  session_id,teacher_user_id,learner_user_id,request_id,course_group_id
 )
 select v_session_id,v_user,m.learner_user_id,null,p_group_id
 from idea_app.education_course_group_members m
 where m.group_id=p_group_id
  and m.member_status=case when v_group.status='trial' then 'trial' else 'active' end;

 return jsonb_build_object(
  'session_id',v_session_id,'group_id',p_group_id,'topic_id',p_topic_id,
  'topic_title',v_topic.title,'session_type',p_session_type,
  'starts_at',p_starts_at,'ends_at',v_ends_at,'timezone',v_group.timezone,
  'participant_count',v_member_count,'status','scheduled'
 );
end;
$function$;

create or replace function public.idea_lab_list_education_course_group_topics(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb; v_course uuid; v_level uuid;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select g.course_id,g.level_id into v_course,v_level
 from idea_app.education_course_groups g
 where g.id=p_group_id and (
  g.teacher_user_id=v_user or exists(
   select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')
  )
 );
 if v_course is null then raise exception using errcode='42501',message='Siz ushbu guruh a’zosi emassiz'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'topic_id',t.id,'topic_number',t.topic_number,'title',t.title,
  'description',t.description,'learning_objective',t.learning_objective
 ) order by t.topic_number),'[]'::jsonb) into v_rows
 from idea_app.education_course_topics t
 where t.course_id=v_course and t.level_id=v_level;
 return v_rows;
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
    where p.session_id=gs.session_id and p.status='scheduled'),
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
    select 1 from idea_app.education_course_group_members m
    where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')
   ))
 ) rows;
 return v_rows;
end;
$function$;

create or replace function public.idea_lab_get_my_education_course_group_session(p_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_result jsonb; v_role text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select case when g.teacher_user_id=v_user then 'teacher' else 'student' end,
  jsonb_build_object(
   'session_id',gs.session_id,'group_id',gs.group_id,'group_title',g.title,
   'course_title',c.title,'level_title',l.title,'topic_id',t.id,'topic_title',t.title,
   'session_type',gs.session_type,'starts_at',gs.starts_at,'ends_at',gs.ends_at,
   'timezone',g.timezone,'status',s.status
  )
 into v_role,v_result
 from idea_app.education_course_group_sessions gs
 join idea_app.education_course_groups g on g.id=gs.group_id
 join idea_app.education_courses c on c.id=g.course_id
 join idea_app.education_course_levels l on l.id=g.level_id
 join idea_app.education_course_topics t on t.id=gs.topic_id
 join idea_app.education_scheduled_lessons s on s.id=gs.session_id
 where gs.session_id=p_session_id
  and (g.teacher_user_id=v_user or exists(
   select 1 from idea_app.education_scheduled_lesson_participants p
   join idea_app.education_course_group_members m
    on m.group_id=p.course_group_id and m.learner_user_id=p.learner_user_id
   where p.session_id=gs.session_id and p.learner_user_id=v_user
    and p.course_group_id=g.id and p.status='scheduled'
    and m.member_status in ('trial','active')
  ));
 if v_result is null then
  raise exception using errcode='42501',message='Ushbu guruh darsiga kirish huquqingiz yo‘q';
 end if;
 return v_result||jsonb_build_object('role',v_role);
end;
$function$;

-- Hide internal cohort lesson records from the standalone teacher lesson list.
create or replace function public.idea_lab_get_my_education_teacher_lessons()
returns jsonb language plpgsql stable security invoker set search_path=''
as $function$
declare v_user_id uuid:=auth.uid(); v_lessons jsonb;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',l.id,'title',l.title,'subject_slug',l.subject_slug,'summary',l.summary,
  'description',l.description,'level',l.level,'format',l.lesson_format,
  'delivery',l.delivery,'duration_minutes',l.duration_minutes,'capacity',l.capacity,
  'status',l.status,'created_at',l.created_at,'updated_at',l.updated_at
 ) order by l.updated_at desc),'[]'::jsonb)
 into v_lessons
 from idea_app.education_teacher_lessons l
 where l.teacher_user_id=v_user_id
  and not exists(select 1 from idea_app.education_course_groups g where g.internal_lesson_id=l.id);
 return v_lessons;
end;
$function$;

revoke all on function public.idea_lab_create_my_education_course_group(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_create_education_course_group_session(uuid,uuid,text,timestamptz) from public,anon,authenticated;
revoke all on function public.idea_lab_list_education_course_group_topics(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_course_group_sessions(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_course_group_session(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_get_my_education_teacher_lessons() from public,anon,authenticated;

grant execute on function public.idea_lab_create_my_education_course_group(uuid,uuid,text,integer,text,jsonb) to authenticated;
grant execute on function public.idea_lab_create_education_course_group_session(uuid,uuid,text,timestamptz) to authenticated;
grant execute on function public.idea_lab_list_education_course_group_topics(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_course_group_sessions(uuid) to authenticated;
grant execute on function public.idea_lab_get_my_education_course_group_session(uuid) to authenticated;
grant execute on function public.idea_lab_get_my_education_teacher_lessons() to authenticated;

comment on table idea_app.education_course_group_sessions is
 'Maps cohort-topic lesson sessions onto the existing scheduled lesson engine. The same session ID is used by LiveKit, attendance and assessments.';

commit;