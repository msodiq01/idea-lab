begin;
create table if not exists idea_app.education_courses (
 id uuid primary key default gen_random_uuid(),
 teacher_user_id uuid not null references auth.users(id) on delete restrict,
 title text not null check (char_length(btrim(title)) between 3 and 140),
 subject_label text not null check (char_length(btrim(subject_label)) between 2 and 100),
 grade_label text not null default '' check (char_length(grade_label)<=80),
 description text not null default '' check (char_length(description)<=3000),
 status text not null default 'draft' check (status in ('draft','published','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,teacher_user_id)
);
create table if not exists idea_app.education_course_levels (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references idea_app.education_courses(id) on delete cascade,
 level_number smallint not null check (level_number between 1 and 20),
 title text not null check (char_length(btrim(title)) between 2 and 100),
 description text not null default '' check (char_length(description)<=1500),
 pass_score smallint not null default 70 check (pass_score between 40 and 100),
 created_at timestamptz not null default now(),
 unique(course_id,level_number), unique(id,course_id)
);
create table if not exists idea_app.education_course_topics (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null,
 level_id uuid not null,
 topic_number smallint not null check (topic_number between 1 and 100),
 title text not null check (char_length(btrim(title)) between 3 and 160),
 description text not null default '' check (char_length(description)<=2000),
 learning_objective text not null default '' check (char_length(learning_objective)<=1500),
 created_at timestamptz not null default now(),
 constraint education_course_topics_level_fk foreign key(level_id,course_id)
   references idea_app.education_course_levels(id,course_id) on delete cascade,
 unique(level_id,topic_number), unique(id,level_id,course_id)
);
create table if not exists idea_app.education_course_groups (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null,
 level_id uuid not null,
 teacher_user_id uuid not null references auth.users(id) on delete restrict,
 title text not null check (char_length(btrim(title)) between 2 and 120),
 capacity smallint not null default 20 check (capacity between 2 and 100),
 timezone text not null default 'Asia/Tashkent' check (char_length(timezone) between 1 and 80),
 status text not null default 'collecting' check (status in ('collecting','trial','active','paused','completed','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint education_course_groups_course_owner_fk foreign key(course_id,teacher_user_id)
   references idea_app.education_courses(id,teacher_user_id) on delete cascade,
 constraint education_course_groups_level_fk foreign key(level_id,course_id)
   references idea_app.education_course_levels(id,course_id) on delete restrict,
 unique(id,teacher_user_id)
);
create table if not exists idea_app.education_course_group_schedule_rules (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
 session_type text not null check (session_type in ('lecture','practical')),
 weekday smallint not null check (weekday between 0 and 6),
 starts_at_local time not null,
 duration_minutes smallint not null default 60 check (duration_minutes between 25 and 180),
 created_at timestamptz not null default now(),
 unique(group_id,session_type,weekday,starts_at_local)
);
create table if not exists idea_app.education_course_group_applications (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 message text not null default '' check (char_length(message)<=800),
 status text not null default 'pending' check (status in ('pending','accepted_trial','rejected','withdrawn')),
 created_at timestamptz not null default now(),
 decided_at timestamptz,
 unique(group_id,learner_user_id)
);
create table if not exists idea_app.education_course_group_members (
 group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
 learner_user_id uuid not null references auth.users(id) on delete cascade,
 member_status text not null check (member_status in ('trial','active','suspended','completed','withdrawn')),
 joined_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key(group_id,learner_user_id)
);
create table if not exists idea_app.education_course_group_messages (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references idea_app.education_course_groups(id) on delete cascade,
 sender_user_id uuid not null references auth.users(id) on delete restrict,
 message_type text not null default 'text' check (message_type in ('text','image','video','audio','file','system')),
 body text not null default '' check (char_length(body)<=4000),
 attachment_path text,
 attachment_name text,
 created_at timestamptz not null default now(),
 constraint education_course_group_message_content check (char_length(btrim(body))>0 or attachment_path is not null)
);
create index if not exists education_courses_teacher_recent_idx on idea_app.education_courses(teacher_user_id,updated_at desc);
create index if not exists education_courses_public_idx on idea_app.education_courses(created_at desc) where status='published';
create index if not exists education_course_groups_public_idx on idea_app.education_course_groups(status,created_at desc);
create index if not exists education_course_group_members_learner_idx on idea_app.education_course_group_members(learner_user_id,member_status,joined_at desc);
create index if not exists education_course_group_applications_teacher_idx on idea_app.education_course_group_applications(group_id,status,created_at);
create index if not exists education_course_group_messages_recent_idx on idea_app.education_course_group_messages(group_id,created_at desc);
alter table idea_app.education_courses enable row level security;
alter table idea_app.education_courses force row level security;
alter table idea_app.education_course_levels enable row level security;
alter table idea_app.education_course_levels force row level security;
alter table idea_app.education_course_topics enable row level security;
alter table idea_app.education_course_topics force row level security;
alter table idea_app.education_course_groups enable row level security;
alter table idea_app.education_course_groups force row level security;
alter table idea_app.education_course_group_schedule_rules enable row level security;
alter table idea_app.education_course_group_schedule_rules force row level security;
alter table idea_app.education_course_group_applications enable row level security;
alter table idea_app.education_course_group_applications force row level security;
alter table idea_app.education_course_group_members enable row level security;
alter table idea_app.education_course_group_members force row level security;
alter table idea_app.education_course_group_messages enable row level security;
alter table idea_app.education_course_group_messages force row level security;
revoke all on table idea_app.education_courses,idea_app.education_course_levels,idea_app.education_course_topics,
 idea_app.education_course_groups,idea_app.education_course_group_schedule_rules,
 idea_app.education_course_group_applications,idea_app.education_course_group_members,
 idea_app.education_course_group_messages from public,anon,authenticated;
grant usage on schema idea_app to authenticated,service_role;

create or replace function public.idea_lab_create_my_education_course(
 p_title text,p_subject_label text,p_grade_label text,p_description text,p_levels jsonb
) returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_course_id uuid; v_level jsonb; v_topic jsonb;
 v_level_id uuid; v_level_no integer:=0; v_topic_no integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 if char_length(btrim(coalesce(p_title,''))) not between 3 and 140
  or char_length(btrim(coalesce(p_subject_label,''))) not between 2 and 100
  or char_length(coalesce(p_grade_label,''))>80 or char_length(coalesce(p_description,''))>3000
  or jsonb_typeof(p_levels) is distinct from 'array' or jsonb_array_length(p_levels) not between 1 and 20 then
  raise exception using errcode='22023',message='Kurs nomi, yo‘nalishi yoki darajalari noto‘g‘ri';
 end if;
 insert into idea_app.education_courses(teacher_user_id,title,subject_label,grade_label,description)
 values(v_user,btrim(p_title),btrim(p_subject_label),btrim(coalesce(p_grade_label,'')),coalesce(p_description,''))
 returning id into v_course_id;
 for v_level in select value from jsonb_array_elements(p_levels) loop
  v_level_no:=v_level_no+1;
  if jsonb_typeof(v_level) is distinct from 'object'
   or char_length(btrim(coalesce(v_level->>'title',''))) not between 2 and 100
   or char_length(coalesce(v_level->>'description',''))>1500
   or coalesce((v_level->>'pass_score')::integer,70) not between 40 and 100
   or jsonb_typeof(v_level->'topics') is distinct from 'array' then
   raise exception using errcode='22023',message='Daraja yoki mavzular tuzilmasini tekshiring';
  end if;
  if jsonb_array_length(v_level->'topics') not between 1 and 100 then
   raise exception using errcode='22023',message='Har bir darajada 1 dan 100 tagacha mavzu bo‘lishi kerak';
  end if;
  insert into idea_app.education_course_levels(course_id,level_number,title,description,pass_score)
  values(v_course_id,v_level_no,btrim(v_level->>'title'),coalesce(v_level->>'description',''),coalesce((v_level->>'pass_score')::integer,70))
  returning id into v_level_id;
  v_topic_no:=0;
  for v_topic in select value from jsonb_array_elements(v_level->'topics') loop
   v_topic_no:=v_topic_no+1;
   if jsonb_typeof(v_topic) is distinct from 'object'
    or char_length(btrim(coalesce(v_topic->>'title',''))) not between 3 and 160
    or char_length(coalesce(v_topic->>'description',''))>2000
    or char_length(coalesce(v_topic->>'learning_objective',''))>1500 then
    raise exception using errcode='22023',message='Mavzu nomi yoki tavsifi noto‘g‘ri';
   end if;
   insert into idea_app.education_course_topics(course_id,level_id,topic_number,title,description,learning_objective)
   values(v_course_id,v_level_id,v_topic_no,btrim(v_topic->>'title'),coalesce(v_topic->>'description',''),coalesce(v_topic->>'learning_objective',''));
  end loop;
 end loop;
 return jsonb_build_object('course_id',v_course_id,'status','draft','level_count',v_level_no);
end;
$function$;

create or replace function public.idea_lab_publish_my_education_course(p_course_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_levels integer; v_topics integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_courses c where c.id=p_course_id and c.teacher_user_id=v_user and c.status in ('draft','published')) then
  raise exception using errcode='42501',message='Kurs topilmadi yoki sizga tegishli emas';
 end if;
 select count(*) into v_levels from idea_app.education_course_levels l where l.course_id=p_course_id;
 select count(*) into v_topics from idea_app.education_course_topics t where t.course_id=p_course_id;
 if v_levels<1 or v_topics<v_levels then
  raise exception using errcode='22023',message='Har bir kurs darajasida kamida bitta mavzu bo‘lishi kerak';
 end if;
 update idea_app.education_courses set status='published',updated_at=now()
 where id=p_course_id and teacher_user_id=v_user;
 return jsonb_build_object('course_id',p_course_id,'status','published');
end;
$function$;

create or replace function public.idea_lab_create_my_education_course_group(
 p_course_id uuid,p_level_id uuid,p_title text,p_capacity integer,p_timezone text,p_schedule_rules jsonb
) returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare
 v_user uuid:=auth.uid(); v_group_id uuid; v_slot jsonb;
 v_lecture_count integer:=0; v_practical_count integer:=0;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='teacher') then
  raise exception using errcode='42501',message='Teacher profile required';
 end if;
 if char_length(btrim(coalesce(p_title,''))) not between 2 and 120
  or p_capacity not between 2 and 100
  or char_length(coalesce(p_timezone,'')) not between 1 and 80
  or jsonb_typeof(p_schedule_rules) is distinct from 'array' then
  raise exception using errcode='22023',message='Guruh nomi, sig‘imi yoki haftalik jadval noto‘g‘ri';
 end if;
 if jsonb_array_length(p_schedule_rules) not between 4 and 14 then
  raise exception using errcode='22023',message='Haftalik jadvalda 4 dan 14 tagacha mashg‘ulot bo‘lishi kerak';
 end if;
 if not exists(select 1 from idea_app.education_courses c join idea_app.education_course_levels l on l.course_id=c.id
  where c.id=p_course_id and l.id=p_level_id and c.teacher_user_id=v_user and c.status='published') then
  raise exception using errcode='42501',message='E’lon qilingan kurs darajasi topilmadi yoki sizga tegishli emas';
 end if;
 for v_slot in select value from jsonb_array_elements(p_schedule_rules) loop
  if jsonb_typeof(v_slot) is distinct from 'object'
   or coalesce(v_slot->>'session_type','') not in ('lecture','practical')
   or coalesce(v_slot->>'weekday','') !~ '^[0-6]$'
   or coalesce(v_slot->>'starts_at','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
   or coalesce((v_slot->>'duration_minutes')::integer,60) not between 25 and 180 then
   raise exception using errcode='22023',message='Jadvaldagi kun, vaqt yoki mashg‘ulot turi noto‘g‘ri';
  end if;
  if v_slot->>'session_type'='lecture' then v_lecture_count:=v_lecture_count+1; else v_practical_count:=v_practical_count+1; end if;
 end loop;
 if v_lecture_count<2 or v_practical_count<2 then
  raise exception using errcode='22023',message='Haftasiga kamida 2 ta ma’ruza va 2 ta amaliy dars belgilang';
 end if;
 insert into idea_app.education_course_groups(course_id,level_id,teacher_user_id,title,capacity,timezone)
 values(p_course_id,p_level_id,v_user,btrim(p_title),p_capacity,p_timezone) returning id into v_group_id;
 for v_slot in select value from jsonb_array_elements(p_schedule_rules) loop
  insert into idea_app.education_course_group_schedule_rules(group_id,session_type,weekday,starts_at_local,duration_minutes)
  values(v_group_id,v_slot->>'session_type',(v_slot->>'weekday')::smallint,(v_slot->>'starts_at')::time,coalesce((v_slot->>'duration_minutes')::integer,60));
 end loop;
 return jsonb_build_object('group_id',v_group_id,'status','collecting','weekly_lectures',v_lecture_count,'weekly_practicals',v_practical_count);
end;
$function$;

create or replace function public.idea_lab_apply_to_education_course_group(p_group_id uuid,p_message text default '')
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_application_id uuid; v_status text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if not exists(select 1 from idea_app.education_profiles p where p.user_id=v_user and p.role='student') then
  raise exception using errcode='42501',message='Student profile required';
 end if;
 if char_length(coalesce(p_message,''))>800 then raise exception using errcode='22023',message='Izoh juda uzun'; end if;
 if not exists(select 1 from idea_app.education_course_groups g join idea_app.education_courses c on c.id=g.course_id
  where g.id=p_group_id and g.status in ('collecting','trial') and c.status='published' and g.teacher_user_id<>v_user) then
  raise exception using errcode='42501',message='Guruhga qabul hozir ochiq emas';
 end if;
 insert into idea_app.education_course_group_applications(group_id,learner_user_id,message)
 values(p_group_id,v_user,coalesce(p_message,''))
 on conflict(group_id,learner_user_id) do update
 set message=excluded.message,status='pending',decided_at=null
 where idea_app.education_course_group_applications.status in ('rejected','withdrawn')
 returning id,status into v_application_id,v_status;
 if v_application_id is null then
  select id,status into v_application_id,v_status from idea_app.education_course_group_applications
  where group_id=p_group_id and learner_user_id=v_user;
 end if;
 return jsonb_build_object('application_id',v_application_id,'status',v_status);
end;
$function$;

create or replace function public.idea_lab_review_education_course_group_application(p_application_id uuid,p_decision text)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_app idea_app.education_course_group_applications%rowtype;
 v_group idea_app.education_course_groups%rowtype; v_count integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_decision not in ('accept_trial','reject') then raise exception using errcode='22023',message='Qaror noto‘g‘ri'; end if;
 select * into v_app from idea_app.education_course_group_applications a where a.id=p_application_id for update;
 if not found then raise exception using errcode='P0002',message='Ariza topilmadi'; end if;
 select * into v_group from idea_app.education_course_groups g where g.id=v_app.group_id and g.teacher_user_id=v_user for update;
 if not found or v_group.status not in ('collecting','trial') then raise exception using errcode='42501',message='Guruhni boshqarish huquqi yo‘q yoki qabul yopilgan'; end if;
 if v_app.status<>'pending' then raise exception using errcode='55000',message='Ariza allaqachon ko‘rib chiqilgan'; end if;
 if p_decision='accept_trial' then
  select count(*) into v_count from idea_app.education_course_group_members m where m.group_id=v_group.id and m.member_status in ('trial','active');
  if v_count>=v_group.capacity then raise exception using errcode='54000',message='Guruh sig‘imi to‘lgan'; end if;
  insert into idea_app.education_course_group_members(group_id,learner_user_id,member_status)
  values(v_group.id,v_app.learner_user_id,'trial')
  on conflict(group_id,learner_user_id) do update set member_status='trial',updated_at=now()
  where idea_app.education_course_group_members.member_status in ('withdrawn','suspended');
  update idea_app.education_course_group_applications set status='accepted_trial',decided_at=now() where id=v_app.id;
  update idea_app.education_course_groups set status='trial',updated_at=now() where id=v_group.id and status='collecting';
 else
  update idea_app.education_course_group_applications set status='rejected',decided_at=now() where id=v_app.id;
 end if;
 return jsonb_build_object('application_id',v_app.id,'status',case when p_decision='accept_trial' then 'accepted_trial' else 'rejected' end);
end;
$function$;

create or replace function public.idea_lab_promote_education_course_group_member(p_group_id uuid,p_learner_user_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_group idea_app.education_course_groups%rowtype; v_count integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select * into v_group from idea_app.education_course_groups g where g.id=p_group_id and g.teacher_user_id=v_user for update;
 if not found or v_group.status not in ('collecting','trial') then raise exception using errcode='42501',message='Guruhni boshqarish huquqi yo‘q'; end if;
 select count(*) into v_count from idea_app.education_course_group_members m where m.group_id=p_group_id and m.member_status in ('trial','active');
 if v_count>v_group.capacity then raise exception using errcode='54000',message='Guruh sig‘imi oshib ketdi'; end if;
 update idea_app.education_course_group_members set member_status='active',updated_at=now()
 where group_id=p_group_id and learner_user_id=p_learner_user_id and member_status='trial';
 if not found then raise exception using errcode='P0002',message='Sinov a’zosi topilmadi'; end if;
 return jsonb_build_object('group_id',p_group_id,'learner_user_id',p_learner_user_id,'status','active');
end;
$function$;

create or replace function public.idea_lab_start_education_course_group(p_group_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_active integer;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 perform 1 from idea_app.education_course_groups g where g.id=p_group_id and g.teacher_user_id=v_user and g.status in ('collecting','trial') for update;
 if not found then raise exception using errcode='42501',message='Guruhni boshlash huquqi yo‘q yoki guruh holati mos emas'; end if;
 select count(*) into v_active from idea_app.education_course_group_members m where m.group_id=p_group_id and m.member_status='active';
 if v_active<1 then raise exception using errcode='22023',message='Guruhni boshlashdan oldin kamida bitta o‘quvchini rasmiy qabul qiling'; end if;
 update idea_app.education_course_groups set status='active',updated_at=now() where id=p_group_id and teacher_user_id=v_user;
 return jsonb_build_object('group_id',p_group_id,'status','active','member_count',v_active);
end;
$function$;

create or replace function public.idea_lab_list_my_education_courses_and_groups()
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_courses jsonb; v_groups jsonb; v_apps jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 select coalesce(jsonb_agg(course_row order by updated_at desc),'[]'::jsonb) into v_courses
 from (
  select jsonb_build_object('course_id',c.id,'title',c.title,'subject_label',c.subject_label,'grade_label',c.grade_label,
   'description',c.description,'status',c.status,'updated_at',c.updated_at,
   'levels',(select coalesce(jsonb_agg(jsonb_build_object('level_id',l.id,'level_number',l.level_number,'title',l.title,
    'description',l.description,'pass_score',l.pass_score,
    'topics',(select coalesce(jsonb_agg(jsonb_build_object('topic_id',t.id,'topic_number',t.topic_number,'title',t.title,
     'description',t.description,'learning_objective',t.learning_objective) order by t.topic_number),'[]'::jsonb)
     from idea_app.education_course_topics t where t.level_id=l.id))
    order by l.level_number),'[]'::jsonb) from idea_app.education_course_levels l where l.course_id=c.id)
  ) as course_row,c.updated_at
  from idea_app.education_courses c where c.teacher_user_id=v_user
 ) owned;
 select coalesce(jsonb_agg(group_row order by created_at desc),'[]'::jsonb) into v_groups
 from (
  select jsonb_build_object('group_id',g.id,'course_id',g.course_id,'level_id',g.level_id,'title',g.title,'status',g.status,
   'capacity',g.capacity,'timezone',g.timezone,'teacher_owner',(g.teacher_user_id=v_user),
   'course_title',c.title,'subject_label',c.subject_label,'grade_label',c.grade_label,'level_title',l.title,
   'member_status',m.member_status,
   'member_count',(select count(*) from idea_app.education_course_group_members mm where mm.group_id=g.id and mm.member_status in ('trial','active')),
   'schedule_rules',(select coalesce(jsonb_agg(jsonb_build_object('session_type',sr.session_type,'weekday',sr.weekday,
    'starts_at',to_char(sr.starts_at_local,'HH24:MI'),'duration_minutes',sr.duration_minutes)
    order by sr.weekday,sr.starts_at_local),'[]'::jsonb) from idea_app.education_course_group_schedule_rules sr where sr.group_id=g.id)
  ) as group_row,g.created_at
  from idea_app.education_course_groups g join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  left join idea_app.education_course_group_members m on m.group_id=g.id and m.learner_user_id=v_user
  where g.teacher_user_id=v_user or m.member_status in ('trial','active')
 ) mine;
 select coalesce(jsonb_agg(jsonb_build_object('application_id',a.id,'group_id',a.group_id,
  'learner_user_id',a.learner_user_id,'learner_name',coalesce(ep.display_name,pr.display_name,'O‘quvchi'),
  'status',a.status,'message',a.message,'created_at',a.created_at,
  'group_title',g.title,'course_title',c.title,'subject_label',c.subject_label)
  order by a.created_at desc),'[]'::jsonb) into v_apps
 from idea_app.education_course_group_applications a join idea_app.education_course_groups g on g.id=a.group_id
 join idea_app.education_courses c on c.id=g.course_id
 left join idea_app.education_profiles ep on ep.user_id=a.learner_user_id
 left join idea_app.profiles pr on pr.user_id=a.learner_user_id
 where a.learner_user_id=v_user or g.teacher_user_id=v_user;
 return jsonb_build_object('courses',v_courses,'groups',v_groups,'applications',v_apps);
end;
$function$;

create or replace function public.idea_lab_list_public_education_course_groups(p_search text default null,p_limit integer default 24,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_rows jsonb; v_total integer; v_search text:=nullif(btrim(coalesce(p_search,'')),'');
begin
 if p_limit not between 1 and 48 or p_offset not between 0 and 10000 or char_length(coalesce(p_search,''))>100 then
  raise exception using errcode='22023',message='Qidiruv parametrlari noto‘g‘ri';
 end if;
 select count(*)::integer into v_total from idea_app.education_course_groups g
 join idea_app.education_courses c on c.id=g.course_id join idea_app.education_course_levels l on l.id=g.level_id
 where c.status='published' and g.status in ('collecting','trial') and
  (v_search is null or position(lower(v_search) in lower(c.title))>0 or position(lower(v_search) in lower(c.subject_label))>0
   or position(lower(v_search) in lower(c.grade_label))>0 or position(lower(v_search) in lower(g.title))>0);
 select coalesce(jsonb_agg(row_data),'[]'::jsonb) into v_rows from (
  select jsonb_build_object('group_id',g.id,'course_id',c.id,'course_title',c.title,'subject_label',c.subject_label,
   'grade_label',c.grade_label,'course_description',c.description,'group_title',g.title,'level_number',l.level_number,
   'level_title',l.title,'capacity',g.capacity,
   'member_count',(select count(*) from idea_app.education_course_group_members m where m.group_id=g.id and m.member_status in ('trial','active')),
   'teacher_display_name',coalesce(tp.display_name,'Ustoz'),'teacher_avatar_url',tp.avatar_public_url,
   'schedule_rules',(select coalesce(jsonb_agg(jsonb_build_object('session_type',sr.session_type,'weekday',sr.weekday,
    'starts_at',to_char(sr.starts_at_local,'HH24:MI'),'duration_minutes',sr.duration_minutes)
    order by sr.weekday,sr.starts_at_local),'[]'::jsonb) from idea_app.education_course_group_schedule_rules sr where sr.group_id=g.id)
  ) as row_data,g.created_at
  from idea_app.education_course_groups g join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  left join idea_app.education_teacher_public_profiles tp on tp.user_id=g.teacher_user_id
   and tp.publication_state='published' and tp.teacher_verified=true
   and tp.moderator_approved_at is not null and tp.teacher_consent_at is not null and tp.published_at is not null
  where c.status='published' and g.status in ('collecting','trial') and
   (v_search is null or position(lower(v_search) in lower(c.title))>0 or position(lower(v_search) in lower(c.subject_label))>0
    or position(lower(v_search) in lower(c.grade_label))>0 or position(lower(v_search) in lower(g.title))>0)
  order by g.created_at desc limit p_limit offset p_offset
 ) page_rows;
 return jsonb_build_object('items',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$function$;

create or replace function public.idea_lab_list_education_course_group_messages(p_group_id uuid,p_limit integer default 60)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_rows jsonb;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if p_limit not between 1 and 100 then raise exception using errcode='22023',message='Xabarlar soni noto‘g‘ri'; end if;
 if not exists(select 1 from idea_app.education_course_groups g where g.id=p_group_id and
  (g.teacher_user_id=v_user or exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')))) then
  raise exception using errcode='42501',message='Siz ushbu guruh a’zosi emassiz';
 end if;
 select coalesce(jsonb_agg(row_data order by created_at),'[]'::jsonb) into v_rows from (
  select m.created_at,jsonb_build_object('message_id',m.id,'sender_user_id',m.sender_user_id,
   'sender_name',coalesce(p.display_name,pr.display_name,'Ishtirokchi'),'message_type',m.message_type,
   'body',m.body,'attachment_path',m.attachment_path,'attachment_name',m.attachment_name,'created_at',m.created_at) as row_data
  from idea_app.education_course_group_messages m
  left join idea_app.education_profiles p on p.user_id=m.sender_user_id
  left join idea_app.profiles pr on pr.user_id=m.sender_user_id
  where m.group_id=p_group_id order by m.created_at desc limit p_limit
 ) recent;
 return v_rows;
end;
$function$;

create or replace function public.idea_lab_send_education_course_group_message(p_group_id uuid,p_body text)
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_message_id uuid; v_name text;
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if char_length(btrim(coalesce(p_body,''))) not between 1 and 4000 then
  raise exception using errcode='22023',message='Xabar 1–4000 belgidan iborat bo‘lishi kerak';
 end if;
 if not exists(select 1 from idea_app.education_course_groups g where g.id=p_group_id and
  (g.teacher_user_id=v_user or exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')))) then
  raise exception using errcode='42501',message='Siz ushbu guruhga xabar yubora olmaysiz';
 end if;
 insert into idea_app.education_course_group_messages(group_id,sender_user_id,body)
 values(p_group_id,v_user,btrim(p_body)) returning id into v_message_id;
 select coalesce(p.display_name,pr.display_name,'Ishtirokchi') into v_name
 from (select v_user as user_id) x left join idea_app.education_profiles p on p.user_id=x.user_id
 left join idea_app.profiles pr on pr.user_id=x.user_id;
 return jsonb_build_object('message_id',v_message_id,'sender_name',v_name);
end;
$function$;

revoke all on function public.idea_lab_create_my_education_course(text,text,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_publish_my_education_course(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_create_my_education_course_group(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
revoke all on function public.idea_lab_apply_to_education_course_group(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_review_education_course_group_application(uuid,text) from public,anon,authenticated;
revoke all on function public.idea_lab_promote_education_course_group_member(uuid,uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_start_education_course_group(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_my_education_courses_and_groups() from public,anon,authenticated;
revoke all on function public.idea_lab_list_public_education_course_groups(text,integer,integer) from public,anon,authenticated;
revoke all on function public.idea_lab_list_education_course_group_messages(uuid,integer) from public,anon,authenticated;
revoke all on function public.idea_lab_send_education_course_group_message(uuid,text) from public,anon,authenticated;
grant execute on function public.idea_lab_create_my_education_course(text,text,text,text,jsonb) to authenticated;
grant execute on function public.idea_lab_publish_my_education_course(uuid) to authenticated;
grant execute on function public.idea_lab_create_my_education_course_group(uuid,uuid,text,integer,text,jsonb) to authenticated;
grant execute on function public.idea_lab_apply_to_education_course_group(uuid,text) to authenticated;
grant execute on function public.idea_lab_review_education_course_group_application(uuid,text) to authenticated;
grant execute on function public.idea_lab_promote_education_course_group_member(uuid,uuid) to authenticated;
grant execute on function public.idea_lab_start_education_course_group(uuid) to authenticated;
grant execute on function public.idea_lab_list_my_education_courses_and_groups() to authenticated;
grant execute on function public.idea_lab_list_public_education_course_groups(text,integer,integer) to anon,authenticated;
grant execute on function public.idea_lab_list_education_course_group_messages(uuid,integer) to authenticated;
grant execute on function public.idea_lab_send_education_course_group_message(uuid,text) to authenticated;
comment on table idea_app.education_courses is 'Teacher-owned reusable course blueprint with levels and ordered topics. Existing assessment engine remains authoritative.';
comment on table idea_app.education_course_groups is 'Private cohort groups with separate application, trial and official membership states.';
comment on table idea_app.education_course_group_messages is 'Persistent member-only group text messages; private media storage is added separately.';
commit;