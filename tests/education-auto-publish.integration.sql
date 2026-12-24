-- Automatic teacher lesson publication integration test. Disposable PostgreSQL only.
begin;
insert into auth.users(id) values ('71000000-0000-4000-8000-000000000007');
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values (
 '71000000-0000-4000-8000-000000000007','teacher','Auto Publish Teacher',
 array['mathematics'],2,'Practice','Teaching qualification'
);

do $$
begin
 if not has_any_column_privilege('authenticated','idea_app.education_teacher_lessons','INSERT')
   or not has_any_column_privilege('authenticated','idea_app.education_teacher_lessons','UPDATE') then
  raise exception 'Authenticated role is missing the minimum lesson write grants';
 end if;
 if has_any_column_privilege('anon','idea_app.education_teacher_lessons','INSERT')
   or has_any_column_privilege('anon','idea_app.education_teacher_lessons','UPDATE') then
  raise exception 'Anonymous role must not write teacher lessons';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000007',true);
do $$
declare created jsonb; lesson_id uuid; lesson_status text; affected integer;
begin
 created:=public.idea_lab_save_my_education_teacher_lesson(
  null,'Automatic publication test','mathematics',
  'A concise lesson summary for automated publication.',
  'This integration test verifies that a teacher can save a lesson and publish it automatically without moderator intervention.',
  'beginner','individual','online',45,null
 );
 lesson_id:=(created->>'id')::uuid;
 if lesson_id is null or created->>'status'<>'draft' then
  raise exception 'Teacher draft save failed';
 end if;
 begin
  update idea_app.education_teacher_lessons
  set status='published',submitted_at=now(),published_at=now()
  where id=lesson_id;
  raise exception 'Teacher directly published a lesson without the RPC capability';
 exception when sqlstate '42501' then null; end;
 if not exists(select 1 from idea_app.education_teacher_lessons where id=lesson_id and status='draft') then
  raise exception 'Direct publication attempt changed the draft';
 end if;
 if not public.idea_lab_submit_my_education_teacher_lesson(lesson_id) then
  raise exception 'Automatic publication RPC returned false';
 end if;
 select status into lesson_status
 from idea_app.education_teacher_lessons where id=lesson_id;
 if lesson_status<>'published' then raise exception 'Teacher lesson was not automatically published'; end if;
 if not exists(
  select 1 from idea_app.education_teacher_lessons
  where id=lesson_id and submitted_at is not null and published_at is not null
    and reviewed_at is null and reviewed_by is null and moderation_note=''
 ) then raise exception 'Automatic publication metadata is invalid'; end if;
 update idea_app.education_teacher_lessons
 set reviewed_at=now(),reviewed_by=auth.uid()
 where id=lesson_id;
 get diagnostics affected=row_count;
 if affected<>0 then raise exception 'Teacher changed server-managed review metadata'; end if;
 if not exists(
  select 1 from idea_app.education_teacher_lessons
  where id=lesson_id and status='published' and reviewed_at is null and reviewed_by is null
 ) then raise exception 'Rejected metadata update changed lesson state'; end if;
end $$;
reset role;
rollback;
