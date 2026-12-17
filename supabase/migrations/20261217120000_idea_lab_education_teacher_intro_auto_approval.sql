-- IDEA LAB Education: temporarily auto-approve teacher introductory videos.
-- Keep URL allowlists and teacher sharing consent; bypass only the manual review queue.
begin;

alter table idea_app.education_teacher_intro_media
  drop constraint if exists education_teacher_intro_media_status_check;
alter table idea_app.education_teacher_intro_media
  add constraint education_teacher_intro_media_status_check
  check (status in ('pending','approved','auto_approved','rejected','archived'));

alter table idea_app.education_teacher_intro_media
  drop constraint if exists education_teacher_intro_media_moderation;
alter table idea_app.education_teacher_intro_media
  add constraint education_teacher_intro_media_moderation
  check (
    (status='pending' and reviewed_at is null and reviewed_by is null
      and published_at is null and moderation_note='')
    or
    (status='approved' and reviewed_at is not null and reviewed_by is not null
      and published_at is not null and moderation_note='')
    or
    (status='auto_approved' and reviewed_at is null and reviewed_by is null
      and published_at is not null and moderation_note='')
    or
    (status='rejected' and reviewed_at is not null and reviewed_by is not null
      and published_at is null and char_length(trim(moderation_note)) between 5 and 1000)
    or status='archived'
  );

drop index if exists idea_app.education_teacher_intro_media_one_active_uidx;
create unique index education_teacher_intro_media_one_active_uidx
  on idea_app.education_teacher_intro_media(teacher_user_id)
  where status in ('pending','approved','auto_approved');

-- Existing videos waiting for review are published by the temporary auto-approval policy.
update idea_app.education_teacher_intro_media
set status='auto_approved',
    reviewed_at=null,
    reviewed_by=null,
    published_at=coalesce(published_at,now()),
    moderation_note='',
    updated_at=now()
where status='pending';

create or replace function idea_private.auto_approve_education_teacher_intro_video()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
begin
  if new.status='pending' then
    new.status='auto_approved';
    new.reviewed_at=null;
    new.reviewed_by=null;
    new.published_at=now();
    new.moderation_note='';
  end if;
  return new;
end;
$function$;

revoke all on function idea_private.auto_approve_education_teacher_intro_video() from public,anon,authenticated;

drop trigger if exists education_teacher_intro_video_auto_approve
  on idea_app.education_teacher_intro_media;
create trigger education_teacher_intro_video_auto_approve
before insert or update of status on idea_app.education_teacher_intro_media
for each row
execute function idea_private.auto_approve_education_teacher_intro_video();

create or replace function idea_private.get_public_education_teacher_intro_video(
  p_teacher_public_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_result jsonb;
begin
  if p_teacher_public_id is null then
    raise exception using errcode='22023',message='Teacher profile identifier is required';
  end if;
  select jsonb_build_object(
    'title',m.title,
    'description',m.description,
    'provider',m.provider,
    'embed_url',case when m.provider='youtube'
      then 'https://www.youtube-nocookie.com/embed/'||m.source_video_id||'?rel=0'
      else 'https://player.vimeo.com/video/'||m.source_video_id||'?dnt=1' end,
    'published_at',m.published_at
  )
  into v_result
  from idea_app.education_teacher_intro_media m
  join idea_app.education_teacher_public_profiles p
    on p.user_id=m.teacher_user_id
  where p.public_id=p_teacher_public_id
    and p.publication_state='published'
    and p.teacher_verified=true
    and p.moderator_approved_at is not null
    and p.teacher_consent_at is not null
    and p.published_at is not null
    and m.status in ('approved','auto_approved')
    and m.published_at is not null;

  return v_result;
end;
$function$;

comment on table idea_app.education_teacher_intro_media is
  'Teacher-owned intro video metadata. Intro videos are auto-approved after allowlist and sharing-consent validation; only published verified teacher profiles expose them.';

commit;
