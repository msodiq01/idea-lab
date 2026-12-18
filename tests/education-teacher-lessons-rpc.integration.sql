-- Teacher-owned lesson draft RPC integration tests. Disposable PostgreSQL only.
begin;
insert into auth.users(id) values
 ('71000000-0000-4000-8000-000000000007'),
 ('81000000-0000-4000-8000-000000000008');
insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values
 ('71000000-0000-4000-8000-000000000007','teacher','Lesson Teacher',array['mathematics'],4,'Practice','Teaching qualification'),
 ('81000000-0000-4000-8000-000000000008','teacher','Other Teacher',array['mathematics'],2,'Practice','Teaching qualification');

do $$
declare
 g oid := 'public.idea_lab_get_my_education_teacher_lessons()'::regprocedure;
 s oid := 'public.idea_lab_save_my_education_teacher_lesson(uuid,text,text,text,text,text,text,text,integer,integer)'::regprocedure;
 a oid := 'public.idea_lab_archive_my_education_teacher_lesson(uuid)'::regprocedure;
begin
 if (select bool_or(prosecdef) from pg_proc where oid in (g,s,a)) then
   raise exception 'Lesson RPCs must use SECURITY INVOKER';
 end if;
 if has_function_privilege('anon',g,'EXECUTE') or has_function_privilege('anon',s,'EXECUTE') or has_function_privilege('anon',a,'EXECUTE') then
   raise exception 'Anonymous role must not execute lesson RPCs';
 end if;
 if not has_function_privilege('authenticated',g,'EXECUTE') or not has_function_privilege('authenticated',s,'EXECUTE') or not has_function_privilege('authenticated',a,'EXECUTE') then
   raise exception 'Authenticated role must execute lesson RPCs';
 end if;
 if not (select relrowsecurity from pg_class where oid='idea_app.education_teacher_lessons'::regclass) then
   raise exception 'Lesson table RLS must be enabled';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','71000000-0000-4000-8000-000000000007',true);
do $$
declare created jsonb; lesson_id uuid; listed jsonb;
begin
 if public.idea_lab_get_my_education_teacher_lessons()<>'[]'::jsonb then raise exception 'New teacher lesson list should be empty'; end if;
 created:=public.idea_lab_save_my_education_teacher_lesson(
   null,'Algebra asoslari','mathematics','Tenglamalarni bosqichma-bosqich o‘rganamiz.',
   'Ushbu darsda algebraik ifodalar, tenglamalar va amaliy masalalar yechimini o‘rganamiz.',
   'beginner','individual','online',45,null
 );
 lesson_id:=(created->>'id')::uuid;
 if created->>'status'<>'draft' or created->>'subject_slug'<>'mathematics' then raise exception 'Lesson draft creation failed'; end if;
 listed:=public.idea_lab_get_my_education_teacher_lessons();
 if jsonb_array_length(listed)<>1 then raise exception 'Teacher lesson list did not return the created draft'; end if;
 created:=public.idea_lab_save_my_education_teacher_lesson(
   lesson_id,'Algebra va tenglamalar','mathematics','Tenglamalarni amaliy mashq qilamiz.',
   'Ushbu darsda algebraik ifodalar, tenglamalar va amaliy masalalar yechimini mashqlar orqali o‘rganamiz.',
   'beginner','group','hybrid',60,12
 );
 if created->>'title'<>'Algebra va tenglamalar' or created->>'capacity'<>'12' then raise exception 'Lesson draft update failed'; end if;
 begin
  perform public.idea_lab_save_my_education_teacher_lesson(
   null,'Noto‘g‘ri fan','physics','Bu fan uchun dars e’loni.','Ushbu dars tavsifi yetarlicha uzun bo‘lishi kerak va tekshiruvdan o‘tadi.',
   'all','group','online',60,8
  );
  raise exception 'Teacher was allowed to create a lesson for an unselected subject';
 exception when sqlstate '22023' then null; end;
 begin
  perform public.idea_lab_save_my_education_teacher_lesson(
   null,'Sig‘imi xato','mathematics','Bu dars uchun qisqa mazmun.','Ushbu dars tavsifi yetarlicha uzun bo‘lishi kerak va tekshiruvdan o‘tadi.',
   'all','group','online',60,45
  );
  raise exception 'Invalid group capacity was accepted';
 exception when sqlstate '22023' then null; end;
 perform public.idea_lab_archive_my_education_teacher_lesson(lesson_id);
 if not exists(select 1 from idea_app.education_teacher_lessons where id=lesson_id and status='archived') then
   raise exception 'Lesson archive failed';
 end if;
end $$;

select set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000008',true);
do $$
begin
 if public.idea_lab_get_my_education_teacher_lessons()<>'[]'::jsonb then
   raise exception 'Second teacher can see another teacher lessons';
 end if;
 begin
  perform public.idea_lab_archive_my_education_teacher_lesson(
   (select id from idea_app.education_teacher_lessons where teacher_user_id='71000000-0000-4000-8000-000000000007' limit 1)
  );
  raise exception 'Second teacher archived another teacher lesson';
 exception when sqlstate 'P0002' then null; end;
end $$;
reset role;
rollback;
