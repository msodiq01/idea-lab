begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('education-group-media','education-group-media',false,26214400,
 array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','audio/webm','audio/ogg','audio/mpeg','audio/wav','application/pdf']::text[])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Education group members upload group media" on storage.objects;
create policy "Education group members upload group media" on storage.objects for insert to authenticated
with check (bucket_id='education-group-media'
 and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 and (storage.foldername(name))[2]=(select auth.uid()::text)
 and exists(select 1 from idea_app.education_course_groups g where g.id=((storage.foldername(name))[1])::uuid
  and (g.teacher_user_id=(select auth.uid()) or exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=(select auth.uid()) and m.member_status in ('trial','active')))));
drop policy if exists "Education group members read group media" on storage.objects;
create policy "Education group members read group media" on storage.objects for select to authenticated
using (bucket_id='education-group-media'
 and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 and exists(select 1 from idea_app.education_course_groups g where g.id=((storage.foldername(name))[1])::uuid
  and (g.teacher_user_id=(select auth.uid()) or exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=(select auth.uid()) and m.member_status in ('trial','active')))));
create or replace function public.idea_lab_send_education_course_group_message(
 p_group_id uuid,p_body text,p_attachment_path text default null,p_attachment_name text default null,p_message_type text default 'text')
returns jsonb language plpgsql volatile security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_message_id uuid; v_name text;
 v_body text:=btrim(coalesce(p_body,'')); v_type text:=coalesce(nullif(p_message_type,''),'text');
begin
 if v_user is null then raise exception using errcode='28000',message='Authentication required'; end if;
 if char_length(v_body)>4000 then raise exception using errcode='22023',message='Xabar 4000 belgidan oshmasligi kerak'; end if;
 if v_type not in ('text','image','video','audio','file') then raise exception using errcode='22023',message='Fayl turi qo‘llab-quvvatlanmaydi'; end if;
 if v_body='' and p_attachment_path is null then raise exception using errcode='22023',message='Xabar matni yoki fayl biriktiring'; end if;
 if p_attachment_path is not null then
  if v_type='text' or split_part(p_attachment_path,'/',1)<>p_group_id::text
   or split_part(p_attachment_path,'/',2)<>v_user::text or position('..' in p_attachment_path)>0
   or char_length(coalesce(p_attachment_name,'')) not between 1 and 180 then
   raise exception using errcode='22023',message='Biriktirilgan fayl manzili noto‘g‘ri';
  end if;
 elsif v_type<>'text' then raise exception using errcode='22023',message='Fayl biriktirilmagan';
 end if;
 if not exists(select 1 from idea_app.education_course_groups g where g.id=p_group_id
  and (g.teacher_user_id=v_user or exists(select 1 from idea_app.education_course_group_members m
   where m.group_id=g.id and m.learner_user_id=v_user and m.member_status in ('trial','active')))) then
  raise exception using errcode='42501',message='Siz ushbu guruhga xabar yubora olmaysiz';
 end if;
 insert into idea_app.education_course_group_messages(group_id,sender_user_id,message_type,body,attachment_path,attachment_name)
 values(p_group_id,v_user,v_type,v_body,p_attachment_path,p_attachment_name) returning id into v_message_id;
 select coalesce(p.display_name,pr.display_name,'Ishtirokchi') into v_name
 from (select v_user as user_id) x left join idea_app.education_profiles p on p.user_id=x.user_id
 left join idea_app.profiles pr on pr.user_id=x.user_id;
 return jsonb_build_object('message_id',v_message_id,'sender_name',v_name,'message_type',v_type);
end;
$function$;
revoke all on function public.idea_lab_send_education_course_group_message(uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.idea_lab_send_education_course_group_message(uuid,text,text,text,text) to authenticated;
commit;