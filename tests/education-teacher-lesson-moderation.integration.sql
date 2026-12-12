-- Teacher lesson moderation workflow integration tests. Disposable PostgreSQL only.
begin;
insert into auth.users(id) values
 ('71000000-0000-4000-8000-000000000007'),
 ('81000000-0000-4000-8000-000000000008'),
 ('91000000-0000-4000-8000-000000000009');
insert into public.user_roles(user_id,role) values
 ('91000000-0000-4000-8000-000000000009','moderator');
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values
 ('71000000-0000-4000-8000-000000000007','teacher','Lesson Teacher',array['mathematics'],4,'Practice','Teaching qualification'),
 ('81000000-0000-4000-8000-000000000008','teacher','Other Teacher',array['mathematics'],2,'Practice','Teaching qualification'),
 ('91000000-0000-4000-8000-000000000009','teacher','Moderator Teacher',array['mathematics'],5,'Practice','Teaching qualification');

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'a1000000-0000-4000-8000-000000000002',
 '71000000-0000-4000-8000-000000000007',
 'Lesson Teacher','Public lesson catalogue test profile.',array['uz'],
 'individual',4,true,'published',now(),now(),now()
);

do $$
declare
 g oid := 'public.idea_lab_get_my_education_teacher_lessons()'::regprocedure;
 s oid := 'public.idea_lab_submit_my_education_teacher_lesson(uuid)'::regprocedure;
 w oid := 'public.idea_lab_withdraw_my_education_teacher_lesson(uuid)'::regprocedure;
 m oid := 'public.idea_lab_is_education_moderator()'::regprocedure;
 q oid := 'public.idea_lab_list_pending_education_teacher_lessons()'::regprocedure;
 r oid := 'public.idea_lab_review_education_teacher_lesson(uuid,boolean,text)'::regprocedure;
 catalogue oid := 'public.idea_lab_list_published_education_lessons(text,integer)'::regprocedure;
begin
 if not (select prosecdef from pg_proc where oid=catalogue) then
  raise exception 'Public lesson catalogue must use a narrow SECURITY DEFINER projection to keep teacher owner IDs private';
 end if;
 if (select bool_or(prosecdef) from pg_proc where oid in (g,s,w,m,q,r)) then
  raise exception 'Education lesson moderation RPCs must use SECURITY INVOKER';
 end if;
 if exists(select 1 from pg_proc where oid in (g,s,w,m,q,r) and has_function_privilege('anon',oid,'EXECUTE')) then
  raise exception 'Anonymous role must not execute lesson moderation RPCs';
 end if;
 if exists(select 1 from pg_proc where oid in (g,s,w,m,q,r) and not has_function_privilege('authenticated',oid,'EXECUTE')) then
  raise exception 'Authenticated role must execute lesson moderation RPCs';
 end if;
 if not (select relrowsecurity from pg_class where oid='idea_app.education_teacher_lessons'::regclass) then
  raise exception 'Lesson RLS must remain enabled';
 end if;
end $$;

insert into idea_app.education_teacher_lessons(
 teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at
) values (
 '91000000-0000-4000-8000-000000000009','Moderator own lesson','mathematics',
 'Lesson authored by moderator account.','This lesson belongs to the moderator and must never be reviewed by the same account.',
 'beginner','individual','online',45,null,'submitted',now()
);

insert into idea_app.education_teacher_lessons(
 id,teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at
) values (
 'a1000000-0000-4000-8000-000000000001','71000000-0000-4000-8000-000000000007',
 'Cross account withdrawal guard','mathematics','Fixture lesson for owner isolation.',
 'A fixed identifier is used to verify that another authenticated teacher cannot withdraw this submission.',
 'beginner','individual','online',45,null,'submitted',now()
);

set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000007',true);
do $$
declare created jsonb; lesson_id uuid; second_created jsonb; third_created jsonb;
begin
 created:=public.idea_lab_save_my_education_teacher_lesson(
  null,'Algebra asoslari','mathematics','Tenglamalarni bosqichma-bosqich o‘rganamiz.',
  'Ushbu darsda algebraik ifodalar, tenglamalar va amaliy masalalar yechimini o‘rganamiz.',
  'beginner','individual','online',45,null);
 lesson_id:=(created->>'id')::uuid;
 second_created:=public.idea_lab_save_my_education_teacher_lesson(
  null,'Geometriya asoslari','mathematics','Geometrik shakllarni o‘rganamiz.',
  'Ushbu darsda geometrik shakllar, burchaklar va oddiy masalalar yechimini bosqichma-bosqich o‘rganamiz.',
  'beginner','group','online',60,8);
 if not public.idea_lab_submit_my_education_teacher_lesson(lesson_id) then raise exception 'Teacher submission failed'; end if;
 if not public.idea_lab_submit_my_education_teacher_lesson((second_created->>'id')::uuid) then raise exception 'Second teacher submission failed'; end if;
 third_created:=public.idea_lab_save_my_education_teacher_lesson(
  null,'Fizika asoslari','mathematics','Asosiy fizik tushunchalarni o‘rganamiz.',
  'Ushbu darsda fizik kattaliklar, birliklar va kundalik hayotdagi oddiy misollarni ko‘rib chiqamiz.',
  'beginner','individual','online',45,null);
 if not public.idea_lab_submit_my_education_teacher_lesson((third_created->>'id')::uuid) then raise exception 'Third lesson submission failed'; end if;
 if not public.idea_lab_withdraw_my_education_teacher_lesson((third_created->>'id')::uuid) then raise exception 'Teacher could not withdraw pending lesson'; end if;
 if not exists(select 1 from idea_app.education_teacher_lessons where id=(third_created->>'id')::uuid and status='draft' and submitted_at is null and reviewed_at is null and reviewed_by is null and published_at is null and moderation_note='') then
  raise exception 'Withdrawn lesson did not return to a clean draft state';
 end if;
 if not public.idea_lab_submit_my_education_teacher_lesson((third_created->>'id')::uuid) then raise exception 'Withdrawn lesson could not be resubmitted'; end if;
 if (select status from idea_app.education_teacher_lessons where id=lesson_id)<>'submitted' then raise exception 'Lesson not marked submitted'; end if;
 begin
  update idea_app.education_teacher_lessons set status='published',reviewed_at=now(),reviewed_by=auth.uid(),published_at=now() where id=lesson_id;
  raise exception 'Teacher directly changed submitted lesson to published';
 exception when sqlstate '42501' then null; end;
 if (select status from idea_app.education_teacher_lessons where id=lesson_id)<>'submitted' then
  raise exception 'Rejected direct publish attempt changed lesson state';
 end if;
 if public.idea_lab_is_education_moderator() then raise exception 'Ordinary teacher incorrectly detected as moderator'; end if;
 if has_table_privilege('authenticated','public.user_roles','INSERT') then raise exception 'Authenticated users can assign platform roles'; end if;
 if exists(select 1 from public.idea_lab_list_pending_education_teacher_lessons()) then raise exception 'Ordinary teacher can see moderation queue'; end if;
 begin
  perform public.idea_lab_review_education_teacher_lesson(lesson_id,true,'');
  raise exception 'Ordinary teacher reviewed a lesson';
 exception when sqlstate '42501' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_lesson(
   lesson_id,'Changed after submission','mathematics','A changed summary for the submitted lesson.',
   'This longer description tries to update a lesson after submission to moderator review.',
   'beginner','individual','online',45,null);
  raise exception 'Teacher edited a submitted lesson';
 exception when sqlstate 'P0002' then null; end;
end $$;

select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000009',true);
do $$
declare queue_count integer; lesson_id uuid; public_lessons jsonb;
begin
 if not public.idea_lab_is_education_moderator() then raise exception 'Moderator role was not detected'; end if;
 select count(*) into queue_count from public.idea_lab_list_pending_education_teacher_lessons();
 if queue_count<>5 then raise exception 'Moderator queue does not contain all submitted lessons'; end if;
 begin
  update idea_app.education_teacher_lessons
  set status='published',reviewed_at=now(),reviewed_by=auth.uid(),published_at=now()
  where title='Moderator own lesson' and teacher_user_id=auth.uid();
  raise exception 'Moderator reviewed their own lesson';
 exception when sqlstate '42501' then null; end;
 if not exists(select 1 from idea_app.education_teacher_lessons
   where title='Moderator own lesson' and status='submitted') then
  raise exception 'Self-review attempt changed moderator-owned lesson';
 end if;
 select q.lesson_id into lesson_id from public.idea_lab_list_pending_education_teacher_lessons() q
 where q.teacher_user_id='71000000-0000-4000-8000-000000000007' and q.title='Algebra asoslari';
 if not public.idea_lab_review_education_teacher_lesson(lesson_id,false,'Iltimos, dars tavsifini aniqroq yozing.') then
  raise exception 'Moderator rejection action failed';
 end if;
 if not public.idea_lab_review_education_teacher_lesson(
   (select id from idea_app.education_teacher_lessons where title='Geometriya asoslari' and status='submitted'),
   true,''
 ) then raise exception 'Moderator approval action failed'; end if;
 if not exists(select 1 from idea_app.education_teacher_lessons where id=lesson_id and status='needs_changes' and char_length(moderation_note)>=5) then
  raise exception 'Moderator feedback was not stored';
 end if;
 if (select count(*) from public.idea_lab_list_pending_education_teacher_lessons())<>3
   or not exists(select 1 from public.idea_lab_list_pending_education_teacher_lessons() where teacher_user_id=auth.uid())
   or not exists(select 1 from public.idea_lab_list_pending_education_teacher_lessons() where title='Fizika asoslari') then
  raise exception 'Moderator-owned and resubmitted lessons should remain in the queue';
 end if;
 if not exists(select 1 from idea_app.education_teacher_lessons where title='Geometriya asoslari' and status='published' and published_at is not null) then
  raise exception 'Approved lesson was not published';
 end if;
 public_lessons:=public.idea_lab_list_published_education_lessons(null,24);
 if jsonb_array_length(public_lessons)<>1 or public_lessons->0->>'title'<>'Geometriya asoslari' then
  raise exception 'Public catalogue did not return only the approved lesson';
 end if;
 if public_lessons->0 ? 'teacher_user_id' or public_lessons->0 ? 'moderation_note' then
  raise exception 'Public catalogue exposed private lesson workflow fields';
 end if;
 if public_lessons->0->>'teacher_public_id'<>'a1000000-0000-4000-8000-000000000002'
   or public_lessons->0->>'teacher_display_name'<>'Lesson Teacher'
   or public_lessons->0 ? 'teacher_user_id' then
  raise exception 'Public lesson card must link to the approved public teacher profile without exposing internal owner ID';
 end if;
end $$;

select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000007',true);
do $$
declare lesson_id uuid;
begin
 select id into lesson_id from idea_app.education_teacher_lessons where teacher_user_id=auth.uid() and title='Algebra asoslari' and status='needs_changes';
 if not exists(
  select 1 from jsonb_array_elements(public.idea_lab_get_my_education_teacher_lessons()) lesson
  where lesson->>'id'=lesson_id::text and char_length(coalesce(lesson->>'moderation_note',''))>=5
 ) then raise exception 'Teacher feedback was not returned in own lesson list'; end if;
 perform public.idea_lab_save_my_education_teacher_lesson(
  lesson_id,'Algebra asoslari yangilandi','mathematics','Tenglamalarni bosqichma-bosqich o‘rganamiz.',
  'Ushbu darsda algebraik ifodalar, tenglamalar va amaliy masalalar yechimini batafsil mashqlar bilan o‘rganamiz.',
  'beginner','individual','online',45,null);
 if not exists(select 1 from idea_app.education_teacher_lessons where id=lesson_id and status='draft') then
  raise exception 'Editing a needs_changes lesson did not return it to draft';
 end if;
 perform public.idea_lab_submit_my_education_teacher_lesson(lesson_id);
end $$;

select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000008',true);
do $$
declare lesson_id uuid;
begin
 if auth.uid()<>'81000000-0000-4000-8000-000000000008' then raise exception 'Wrong account context for cross-teacher withdrawal test'; end if;
 lesson_id:='a1000000-0000-4000-8000-000000000001';
 begin
  perform public.idea_lab_withdraw_my_education_teacher_lesson(lesson_id);
  raise exception 'A different teacher withdrew another teacher lesson';
 exception when sqlstate 'P0002' then null; end;
 if public.idea_lab_is_education_moderator() then raise exception 'Non-moderator received moderator access'; end if;
 if exists(select 1 from public.idea_lab_list_pending_education_teacher_lessons()) then
  raise exception 'Non-moderator received moderation queue data';
 end if;
end $$;
reset role;
do $$
begin
 if not exists(select 1 from idea_app.education_teacher_lessons where id='a1000000-0000-4000-8000-000000000001' and status='submitted') then
  raise exception 'Unauthorized cross-account withdrawal changed the protected lesson';
 end if;
end $$;
set local role anon;
do $$
declare public_lessons jsonb;
begin
 public_lessons:=public.idea_lab_list_published_education_lessons(null,24);
 if jsonb_array_length(public_lessons)<>1 or public_lessons->0->>'title'<>'Geometriya asoslari' then
  raise exception 'Anonymous public catalogue access failed';
 end if;
end $$;
reset role;
do $$
begin
 if has_table_privilege('anon','idea_app.education_teacher_lessons','SELECT') then
  raise exception 'Anonymous role has unrestricted table SELECT';
 end if;
end $$;
rollback;
