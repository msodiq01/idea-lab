-- Teacher intro video moderation integration tests. Disposable PostgreSQL only.
begin;

insert into auth.users(id) values
 ('94000000-0000-4000-8000-000000000001'),
 ('94000000-0000-4000-8000-000000000099');

insert into idea_app.education_profiles(
 user_id,role,display_name,subjects,experience_years,teaching_method,qualifications
) values (
 '94000000-0000-4000-8000-000000000001','teacher','Intro Video Teacher',
 array['mathematics'],4,'Clear explanations','Teaching qualification'
);

insert into idea_app.education_teacher_lessons(
 teacher_user_id,title,subject_slug,summary,description,level,lesson_format,
 delivery,duration_minutes,capacity,status,submitted_at,reviewed_at,reviewed_by,published_at
) values (
 '94000000-0000-4000-8000-000000000001','Intro video mathematics lesson','mathematics',
 'Guided mathematics practice.','A published mathematics lesson with clear goals and guided practice.',
 'beginner','individual','online',45,null,'published',now(),now(),
 '94000000-0000-4000-8000-000000000099',now()
);

insert into idea_app.education_teacher_public_profiles(
 public_id,user_id,display_name,biography,teaching_languages,lesson_format,experience_years,
 teacher_verified,publication_state,moderator_approved_at,teacher_consent_at,published_at
) values (
 'a4000000-0000-4000-8000-000000000001',
 '94000000-0000-4000-8000-000000000001',
 'Intro Video Teacher','A teacher profile approved for public display.',
 array['uz','en'],'individual',4,true,'published',now(),now(),now()
);

insert into public.user_roles(user_id,role)
values ('94000000-0000-4000-8000-000000000099','moderator');

do $$
declare
 public_video oid := 'public.idea_lab_get_public_education_teacher_intro_video(uuid)'::regprocedure;
 own_video oid := 'public.idea_lab_get_my_education_teacher_intro_video()'::regprocedure;
 submit_video oid := 'public.idea_lab_submit_my_education_teacher_intro_video(text,text,text,boolean)'::regprocedure;
 archive_video oid := 'public.idea_lab_archive_my_education_teacher_intro_video(uuid)'::regprocedure;
 pending_queue oid := 'public.idea_lab_list_pending_education_teacher_intro_videos()'::regprocedure;
 review_video oid := 'public.idea_lab_review_education_teacher_intro_video(uuid,text,text)'::regprocedure;
begin
 if not (select relrowsecurity from pg_class where oid='idea_app.education_teacher_intro_media'::regclass) then
   raise exception 'Teacher intro media table must have RLS enabled';
 end if;
 if has_table_privilege('anon','idea_app.education_teacher_intro_media','SELECT')
   or has_table_privilege('authenticated','idea_app.education_teacher_intro_media','SELECT')
   or has_table_privilege('authenticated','idea_app.education_teacher_intro_media','INSERT') then
   raise exception 'Teacher intro media must not be directly exposed through table grants';
 end if;
 if has_function_privilege('anon',own_video,'EXECUTE')
   or has_function_privilege('anon',submit_video,'EXECUTE')
   or has_function_privilege('anon',archive_video,'EXECUTE')
   or has_function_privilege('anon',pending_queue,'EXECUTE')
   or has_function_privilege('anon',review_video,'EXECUTE') then
   raise exception 'Anonymous role must not execute private intro video actions';
 end if;
 if not has_function_privilege('anon',public_video,'EXECUTE')
   or not has_function_privilege('authenticated',review_video,'EXECUTE') then
   raise exception 'Expected public intro video or moderator review grants are missing';
 end if;
 if exists(select 1 from pg_proc where oid in (public_video,own_video,submit_video,archive_video,pending_queue,review_video) and prosecdef) then
   raise exception 'Public intro video wrappers must be SECURITY INVOKER';
 end if;
 if not (select prosecdef from pg_proc where oid='idea_private.review_education_teacher_intro_video(uuid,text,text)'::regprocedure)
   or not (select prosecdef from pg_proc where oid='idea_private.submit_my_education_teacher_intro_video(text,text,text,boolean)'::regprocedure) then
   raise exception 'Internal intro video operations must be SECURITY DEFINER';
 end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000001',true);
do $$
declare
 submitted jsonb;
 mine jsonb;
begin
 submitted:=public.idea_lab_submit_my_education_teacher_intro_video(
  'https://www.youtube.com/watch?v=AbCdEfGhI12',
  'Tanishuv: matematika darslari',
  'Dars uslubim va o‘quvchilar bilan ishlash yondashuvim.',
  true
 );
 if submitted->>'status'<>'pending' then
   raise exception 'Teacher intro video was not submitted as pending';
 end if;
 mine:=public.idea_lab_get_my_education_teacher_intro_video();
 if mine->>'status'<>'pending'
   or mine->>'video_url'<>'https://www.youtube.com/watch?v=AbCdEfGhI12' then
   raise exception 'Teacher did not receive pending intro video status';
 end if;
 begin
   perform public.idea_lab_submit_my_education_teacher_intro_video(
    'https://evil.example/watch?v=AbCdEfGhI12','Invalid external video','',true
   );
   raise exception 'Unapproved video host was accepted';
 exception when sqlstate '22023' then null; end;
 begin
   perform public.idea_lab_submit_my_education_teacher_intro_video(
    'https://youtu.be/AbCdEfGhI12','No consent video','',false
   );
   raise exception 'Video without teacher consent was accepted';
 exception when sqlstate '22023' then null; end;
 begin
   perform public.idea_lab_review_education_teacher_intro_video(
    (submitted->>'video_id')::uuid,'approved',''
   );
   raise exception 'Teacher approved their own intro video';
 exception when sqlstate '42501' then null; end;
end $$;
reset role;

set local role anon;
do $$
declare public_video jsonb;
begin
 public_video:=public.idea_lab_get_public_education_teacher_intro_video(
  'a4000000-0000-4000-8000-000000000001'
 );
 if public_video is not null then
   raise exception 'Pending intro video must not be publicly visible';
 end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000099',true);
do $$
declare
 pending jsonb;
 reviewed jsonb;
begin
 pending:=public.idea_lab_list_pending_education_teacher_intro_videos();
 if jsonb_array_length(pending)<>1 then
   raise exception 'Pending intro video is missing from the moderator queue';
 end if;
 reviewed:=public.idea_lab_review_education_teacher_intro_video((pending->0->>'video_id')::uuid,'approved','');
 if reviewed->>'status'<>'approved' then raise exception 'Moderator approval failed'; end if;
end $$;
reset role;

set local role anon;
do $public_video$
declare public_video jsonb;
begin
 public_video:=public.idea_lab_get_public_education_teacher_intro_video(
  'a4000000-0000-4000-8000-000000000001'
 );
 if public_video is null
   or public_video->>'embed_url'<>'https://www.youtube-nocookie.com/embed/AbCdEfGhI12?rel=0' then
   raise exception 'Moderator-approved YouTube video was not exposed through safe embed projection';
 end if;
 if public_video ? 'teacher_user_id' or public_video ? 'email' or public_video ? 'phone' then
   raise exception 'Public intro video projection exposed private fields';
 end if;
end $public_video$;
reset role;

-- The Education landing-page catalogue must reuse the same approved video and
-- expose only the public teacher projection after all publication gates pass.
set local role anon;
do $catalogue$
declare
 catalogue jsonb;
begin
 catalogue:=public.idea_lab_list_public_education_intro_videos(10,0);
 if jsonb_array_length(catalogue)<>1 then
   raise exception 'Expected one approved teacher intro video in the public catalogue';
 end if;
 if catalogue->0->>'teacher_public_id'<>'a4000000-0000-4000-8000-000000000001'
   or catalogue->0->>'teacher_display_name'<>'Intro Video Teacher'
   or catalogue->0->>'provider'<>'youtube'
   or catalogue->0->>'embed_url'<>'https://www.youtube-nocookie.com/embed/AbCdEfGhI12?rel=0' then
   raise exception 'Public catalogue did not return the expected approved video projection';
 end if;
 if catalogue->0 ? 'teacher_user_id' or catalogue->0 ? 'email' or catalogue->0 ? 'phone'
   or catalogue->0 ? 'moderation_note' then
   raise exception 'Public catalogue exposed private teacher or moderation fields';
 end if;
end $catalogue$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000001',true);
do $$
declare
 mine jsonb;
 second_video jsonb;
begin
 begin
   perform public.idea_lab_submit_my_education_teacher_intro_video(
    'https://vimeo.com/12345678','Replacement video before archive','',true
   );
   raise exception 'Teacher replaced an approved intro video without archiving it';
 exception when sqlstate '22023' then null; end;

 mine:=public.idea_lab_get_my_education_teacher_intro_video();
 perform public.idea_lab_archive_my_education_teacher_intro_video((mine->>'video_id')::uuid);
 if public.idea_lab_get_my_education_teacher_intro_video()->>'status'<>'archived' then
   raise exception 'Teacher could not archive their approved intro video';
 end if;
 second_video:=public.idea_lab_submit_my_education_teacher_intro_video(
  'https://vimeo.com/12345678',
  'Yangi tanishuv videosi',
  'Yangi qisqa tanishuv.',
  true
 );
 if second_video->>'status'<>'pending' then
   raise exception 'Replacement intro video was not submitted as pending after archiving';
 end if;
end $$;
reset role;

set local role authenticated;
select set_config('request.jwt.claim.sub','94000000-0000-4000-8000-000000000099',true);
do $$
declare pending jsonb;
begin
 pending:=public.idea_lab_list_pending_education_teacher_intro_videos();
 if jsonb_array_length(pending)<>1 then
   raise exception 'Replacement Vimeo video is missing from moderator queue';
 end if;
end $$;
reset role;

rollback;
