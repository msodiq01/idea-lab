begin;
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
  left(case when char_length(btrim(coalesce(v_course.description,'')))>=10 then btrim(v_course.description)
    else 'Kurs guruhi uchun maxsus dars yozuvi.' end,240),
  left(case when char_length(btrim(coalesce(v_course.description,'')))>=30 then btrim(v_course.description)
    else 'Ushbu ichki dars yozuvi kurs guruhi mashg‘ulotlari, davomat va imtihonlarni boshqarish uchun ishlatiladi.' end,4000),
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

comment on function public.idea_lab_create_my_education_course_group(uuid,uuid,text,integer,text,jsonb) is 'Creates an isolated course cohort and its private internal lesson reference; hidden from the public teacher lesson directory.';
commit;