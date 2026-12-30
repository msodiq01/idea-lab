begin;
create policy education_courses_deny_direct_client_access
 on idea_app.education_courses for all to anon,authenticated using(false) with check(false);
create policy education_course_levels_deny_direct_client_access
 on idea_app.education_course_levels for all to anon,authenticated using(false) with check(false);
create policy education_course_topics_deny_direct_client_access
 on idea_app.education_course_topics for all to anon,authenticated using(false) with check(false);
create policy education_course_groups_deny_direct_client_access
 on idea_app.education_course_groups for all to anon,authenticated using(false) with check(false);
create policy education_course_group_schedule_deny_direct_client_access
 on idea_app.education_course_group_schedule_rules for all to anon,authenticated using(false) with check(false);
create policy education_course_group_applications_deny_direct_client_access
 on idea_app.education_course_group_applications for all to anon,authenticated using(false) with check(false);
create policy education_course_group_members_deny_direct_client_access
 on idea_app.education_course_group_members for all to anon,authenticated using(false) with check(false);
create policy education_course_group_messages_deny_direct_client_access
 on idea_app.education_course_group_messages for all to anon,authenticated using(false) with check(false);

create or replace function public.idea_lab_list_public_education_course_groups(
 p_search text default null,p_limit integer default 24,p_offset integer default 0
)
returns jsonb language plpgsql stable security definer set search_path=''
as $function$
declare v_rows jsonb; v_total integer; v_search text:=nullif(btrim(coalesce(p_search,'')),'');
begin
 if p_limit not between 1 and 48 or p_offset not between 0 and 10000 or char_length(coalesce(p_search,''))>100 then
  raise exception using errcode='22023',message='Qidiruv parametrlari noto‘g‘ri';
 end if;
 select count(*)::integer into v_total from idea_app.education_course_groups g
 join idea_app.education_courses c on c.id=g.course_id
 join idea_app.education_course_levels l on l.id=g.level_id
 where c.status='published' and g.status in ('collecting','trial')
  and exists(select 1 from idea_app.education_teacher_public_profiles tp
   where tp.user_id=g.teacher_user_id and tp.publication_state='published' and tp.teacher_verified=true
    and tp.moderator_approved_at is not null and tp.teacher_consent_at is not null and tp.published_at is not null)
  and (v_search is null or position(lower(v_search) in lower(c.title))>0
   or position(lower(v_search) in lower(c.subject_label))>0
   or position(lower(v_search) in lower(c.grade_label))>0
   or position(lower(v_search) in lower(g.title))>0);

 select coalesce(jsonb_agg(row_data),'[]'::jsonb) into v_rows from (
  select jsonb_build_object(
   'group_id',g.id,'course_id',c.id,'course_title',c.title,
   'subject_label',c.subject_label,'grade_label',c.grade_label,'course_description',c.description,
   'group_title',g.title,'level_number',l.level_number,'level_title',l.title,'capacity',g.capacity,
   'member_count',(select count(*) from idea_app.education_course_group_members m
    where m.group_id=g.id and m.member_status in ('trial','active')),
   'teacher_display_name',tp.display_name,'teacher_avatar_url',tp.avatar_public_url,
   'schedule_rules',(select coalesce(jsonb_agg(jsonb_build_object(
     'session_type',sr.session_type,'weekday',sr.weekday,
     'starts_at',to_char(sr.starts_at_local,'HH24:MI'),'duration_minutes',sr.duration_minutes
    ) order by sr.weekday,sr.starts_at_local),'[]'::jsonb)
    from idea_app.education_course_group_schedule_rules sr where sr.group_id=g.id)
  ) as row_data,g.created_at
  from idea_app.education_course_groups g
  join idea_app.education_courses c on c.id=g.course_id
  join idea_app.education_course_levels l on l.id=g.level_id
  join idea_app.education_teacher_public_profiles tp on tp.user_id=g.teacher_user_id
   and tp.publication_state='published' and tp.teacher_verified=true
   and tp.moderator_approved_at is not null and tp.teacher_consent_at is not null and tp.published_at is not null
  where c.status='published' and g.status in ('collecting','trial')
   and (v_search is null or position(lower(v_search) in lower(c.title))>0
    or position(lower(v_search) in lower(c.subject_label))>0
    or position(lower(v_search) in lower(c.grade_label))>0
    or position(lower(v_search) in lower(g.title))>0)
  order by g.created_at desc limit p_limit offset p_offset
 ) page_rows;
 return jsonb_build_object('items',v_rows,'total',v_total,'limit',p_limit,'offset',p_offset);
end;
$function$;
revoke all on function public.idea_lab_list_public_education_course_groups(text,integer,integer) from public,anon,authenticated;
grant execute on function public.idea_lab_list_public_education_course_groups(text,integer,integer) to anon,authenticated;
commit;