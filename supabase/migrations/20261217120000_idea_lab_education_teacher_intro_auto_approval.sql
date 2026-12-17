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
    if exists (
      select 1
      from idea_app.education_teacher_intro_media m
      where m.teacher_user_id=new.teacher_user_id
        and m.id is distinct from new.id
        and m.status in ('pending','approved','auto_approved')
    ) then
      raise exception using errcode='22023',
        message='An introductory video is already awaiting review or published; archive it before replacing';
    end if;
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


-- Extend the existing owner-only archive operation to include auto-approved videos.
create or replace function idea_private.archive_my_education_teacher_intro_video(
  p_video_id uuid
)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_count integer;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  update idea_app.education_teacher_intro_media
  set status='archived',updated_at=now()
  where id=p_video_id
    and teacher_user_id=v_teacher_id
    and status in ('pending','approved','auto_approved');
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Active introductory video not found';
  end if;
  return true;
end;
$function$;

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

-- Keep the submission RPC's pre-insert guard aligned with the auto-approved state.
create or replace function idea_private.submit_my_education_teacher_intro_video(
  p_video_url text,
  p_title text,
  p_description text,
  p_teacher_consent boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_url text:=trim(coalesce(p_video_url,''));
  v_match text[];
  v_provider text;
  v_video_id text;
  v_existing_id uuid;
  v_existing_status text;
  v_result jsonb;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher_id and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;
  if p_teacher_consent is distinct from true then
    raise exception using errcode='22023',message='Teacher must confirm video ownership or permission to share';
  end if;
  if char_length(v_url)>500 or p_title is null
     or char_length(trim(p_title)) not between 5 and 100
     or char_length(coalesce(p_description,''))>500 then
    raise exception using errcode='22023',message='Invalid introductory video details';
  end if;

  v_match:=regexp_match(v_url,'^https://(www\.)?youtube\.com/watch\?v=([A-Za-z0-9_-]{11})(?:&[A-Za-z0-9_=&%-]*)?$','i');
  if v_match is not null then
    v_provider:='youtube';
    v_video_id:=v_match[2];
  else
    v_match:=regexp_match(v_url,'^https://youtu\.be/([A-Za-z0-9_-]{11})(?:\?[A-Za-z0-9_=&%-]*)?$','i');
    if v_match is not null then
      v_provider:='youtube';
      v_video_id:=v_match[1];
    else
      v_match:=regexp_match(v_url,'^https://(www\.)?youtube\.com/shorts/([A-Za-z0-9_-]{11})(?:\?[A-Za-z0-9_=&%-]*)?$','i');
      if v_match is not null then
        v_provider:='youtube';
        v_video_id:=v_match[2];
      else
        v_match:=regexp_match(v_url,'^https://(www\.)?vimeo\.com/([0-9]{6,12})$','i');
        if v_match is not null then
          v_provider:='vimeo';
          v_video_id:=v_match[2];
        end if;
      end if;
    end if;
  end if;

  if v_provider is null or v_video_id is null then
    raise exception using errcode='22023',message='Only valid HTTPS YouTube or Vimeo video links are accepted';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_teacher_id::text,1));
  if exists (
    select 1 from idea_app.education_teacher_intro_media m
    where m.teacher_user_id=v_teacher_id and m.status in ('pending','approved','auto_approved')
  ) then
    raise exception using errcode='22023',message='An introductory video is already active or published; archive it before replacing';
  end if;

  select m.id,m.status into v_existing_id,v_existing_status
  from idea_app.education_teacher_intro_media m
  where m.teacher_user_id=v_teacher_id and m.status='rejected'
  order by m.created_at desc limit 1
  for update;

  if v_existing_id is not null then
    update idea_app.education_teacher_intro_media
    set provider=v_provider,
        source_video_id=v_video_id,
        title=trim(p_title),
        description=trim(coalesce(p_description,'')),
        status='pending',
        teacher_consent_at=now(),
        submitted_at=now(),
        reviewed_at=null,
        reviewed_by=null,
        published_at=null,
        moderation_note='',
        updated_at=now()
    where id=v_existing_id
    returning jsonb_build_object(
      'video_id',id,'provider',provider,'title',title,'status',status,
      'submitted_at',submitted_at
    ) into v_result;
  else
    insert into idea_app.education_teacher_intro_media(
      teacher_user_id,teacher_role,provider,source_video_id,title,description,
      status,teacher_consent_at,submitted_at
    ) values (
      v_teacher_id,'teacher',v_provider,v_video_id,trim(p_title),
      trim(coalesce(p_description,'')),'pending',now(),now()
    )
    returning jsonb_build_object(
      'video_id',id,'provider',provider,'title',title,'status',status,
      'submitted_at',submitted_at
    ) into v_result;
  end if;

  return v_result;
end;
$function$;


commit;
,'i');
        if v_match is not null then
          v_provider:='vimeo';
          v_video_id:=v_match[2];
        end if;
      end if;
    end if;
  end if;

  if v_provider is null or v_video_id is null then
    raise exception using errcode='22023',message='Only valid HTTPS YouTube or Vimeo video links are accepted';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_teacher_id::text,1));
  if exists (
    select 1 from idea_app.education_teacher_intro_media m
    where m.teacher_user_id=v_teacher_id and m.status in ('pending','approved','auto_approved')
  ) then
    raise exception using errcode='22023',message='An introductory video is already active or published; archive it before replacing';
  end if;

  select m.id,m.status into v_existing_id,v_existing_status
  from idea_app.education_teacher_intro_media m
  where m.teacher_user_id=v_teacher_id and m.status='rejected'
  order by m.created_at desc limit 1
  for update;

  if v_existing_id is not null then
    update idea_app.education_teacher_intro_media
    set provider=v_provider,
        source_video_id=v_video_id,
        title=trim(p_title),
        description=trim(coalesce(p_description,'')),
        status='pending',
        teacher_consent_at=now(),
        submitted_at=now(),
        reviewed_at=null,
        reviewed_by=null,
        published_at=null,
        moderation_note='',
        updated_at=now()
    where id=v_existing_id
    returning jsonb_build_object(
      'video_id',id,'provider',provider,'title',title,'status',status,
      'submitted_at',submitted_at
    ) into v_result;
  else
    insert into idea_app.education_teacher_intro_media(
      teacher_user_id,teacher_role,provider,source_video_id,title,description,
      status,teacher_consent_at,submitted_at
    ) values (
      v_teacher_id,'teacher',v_provider,v_video_id,trim(p_title),
      trim(coalesce(p_description,'')),'pending',now(),now()
    )
    returning jsonb_build_object(
      'video_id',id,'provider',provider,'title',title,'status',status,
      'submitted_at',submitted_at
    ) into v_result;
  end if;

  return v_result;
end;
$function$;


commit;
