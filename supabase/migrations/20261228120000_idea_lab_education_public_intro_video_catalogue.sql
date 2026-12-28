-- IDEA LAB Education: public catalogue for the existing moderated teacher intro-video model.
-- Reuses idea_app.education_teacher_intro_media and its existing moderator RPC workflow.
-- This migration intentionally creates no second video table.

begin;

create or replace function public.idea_lab_list_public_education_intro_videos(
  p_limit integer default 24,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_result jsonb;
begin
  if p_limit is null or p_limit < 1 or p_limit > 48 then
    raise exception using errcode = '22023', message = 'Invalid intro video catalogue limit';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 10000 then
    raise exception using errcode = '22023', message = 'Invalid intro video catalogue offset';
  end if;

  with eligible as (
    select
      m.id,
      m.title,
      m.description,
      m.provider,
      m.source_video_id,
      m.published_at,
      m.created_at,
      p.public_id as teacher_public_id,
      p.user_id as teacher_user_id,
      p.display_name as teacher_display_name
    from idea_app.education_teacher_intro_media m
    join idea_app.education_teacher_public_profiles p
      on p.user_id = m.teacher_user_id
    where m.status = 'approved'
      and m.published_at is not null
      and p.publication_state = 'published'
      and p.teacher_verified = true
      and p.moderator_approved_at is not null
      and p.teacher_consent_at is not null
      and p.published_at is not null
      and exists (
        select 1
        from idea_app.education_teacher_lessons l
        where l.teacher_user_id = p.user_id
          and l.status = 'published'
          and l.published_at is not null
      )
    order by m.published_at desc, m.created_at desc
    limit p_limit offset p_offset
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'video_id', e.id,
    'teacher_public_id', e.teacher_public_id,
    'teacher_display_name', e.teacher_display_name,
    'title', e.title,
    'description', e.description,
    'provider', e.provider,
    'embed_url', case
      when e.provider = 'youtube'
        then 'https://www.youtube-nocookie.com/embed/' || e.source_video_id || '?rel=0'
      when e.provider = 'vimeo'
        then 'https://player.vimeo.com/video/' || e.source_video_id || '?dnt=1'
      else null
    end,
    'subjects', (
      select coalesce(jsonb_agg(distinct s.name_uz order by s.name_uz), '[]'::jsonb)
      from idea_app.education_teacher_public_subjects ps
      join idea_app.education_subjects s on s.id = ps.subject_id
      join idea_app.education_subject_categories c on c.id = s.category_id
      where ps.public_profile_id = e.teacher_public_id
        and s.is_active = true
        and c.is_active = true
    ),
    'published_at', e.published_at
  ) order by e.published_at desc, e.created_at desc), '[]'::jsonb)
  into v_result
  from eligible e;

  return v_result;
end;
$function$;

revoke all on function public.idea_lab_list_public_education_intro_videos(integer, integer)
  from public, anon, authenticated;
grant execute on function public.idea_lab_list_public_education_intro_videos(integer, integer)
  to anon, authenticated;

comment on function public.idea_lab_list_public_education_intro_videos(integer, integer) is
  'Public-safe catalogue of moderator-approved intro videos belonging to verified, consented, published teachers with at least one published lesson.';

commit;
