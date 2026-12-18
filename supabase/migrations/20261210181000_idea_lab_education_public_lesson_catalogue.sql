-- IDEA LAB Education: public read-only catalogue for moderator-approved lessons.
-- Depends on 20261210180000 lesson moderation workflow.
begin;

drop policy if exists education_teacher_lessons_public_published_read
  on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_public_published_read
  on idea_app.education_teacher_lessons
  for select to anon, authenticated
  using (status='published' and published_at is not null);

grant usage on schema idea_app to anon, authenticated;
grant select (
  id,title,subject_slug,summary,description,level,lesson_format,
  delivery,duration_minutes,capacity,status,published_at
) on idea_app.education_teacher_lessons to anon, authenticated;

create or replace function public.idea_lab_list_published_education_lessons(
  p_subject_slug text default null,
  p_limit integer default 24
)
returns jsonb
language plpgsql
stable
security invoker
set search_path=''
as $function$
declare v_lessons jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    raise exception using errcode='22023',message='Invalid catalogue limit';
  end if;
  if p_subject_slug is not null and (
    char_length(p_subject_slug) > 80
    or p_subject_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
  ) then
    raise exception using errcode='22023',message='Invalid subject filter';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'lesson_id',l.id,
    'title',l.title,
    'subject_slug',l.subject_slug,
    'summary',l.summary,
    'description',l.description,
    'level',l.level,
    'lesson_format',l.lesson_format,
    'delivery',l.delivery,
    'duration_minutes',l.duration_minutes,
    'capacity',l.capacity,
    'published_at',l.published_at
  ) order by l.published_at desc,l.title),'[]'::jsonb)
  into v_lessons
  from (
    select id,title,subject_slug,summary,description,level,lesson_format,
      delivery,duration_minutes,capacity,published_at
    from idea_app.education_teacher_lessons
    where status='published'
      and published_at is not null
      and (p_subject_slug is null or subject_slug=p_subject_slug)
    order by published_at desc,title
    limit p_limit
  ) l;
  return v_lessons;
end;
$function$;

revoke all on function public.idea_lab_list_published_education_lessons(text,integer)
  from public,anon,authenticated;
grant execute on function public.idea_lab_list_published_education_lessons(text,integer)
  to anon,authenticated;

comment on function public.idea_lab_list_published_education_lessons(text,integer) is
  'Public-safe read-only catalogue. Returns only moderator-published lessons and excludes teacher identity and private workflow fields.';
commit;
