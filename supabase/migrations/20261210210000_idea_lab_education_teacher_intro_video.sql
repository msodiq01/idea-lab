-- IDEA LAB Education: moderated teacher introductory videos.
-- Only allowlisted YouTube/Vimeo IDs are stored; public embeds are server-generated.
begin;

create table if not exists idea_app.education_teacher_intro_media (
  id uuid primary key default gen_random_uuid(),
  teacher_user_id uuid not null,
  teacher_role text not null default 'teacher' check (teacher_role='teacher'),
  provider text not null check (provider in ('youtube','vimeo')),
  source_video_id text not null,
  title text not null,
  description text not null default '',
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','archived')),
  teacher_consent_at timestamptz not null,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  moderation_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint education_teacher_intro_media_teacher_fk
    foreign key (teacher_user_id,teacher_role)
    references idea_app.education_profiles(user_id,role) on delete cascade,
  constraint education_teacher_intro_media_source_id
    check (
      (provider='youtube' and source_video_id ~ '^[A-Za-z0-9_-]{11}$')
      or (provider='vimeo' and source_video_id ~ '^[0-9]{6,12}$')
    ),
  constraint education_teacher_intro_media_title
    check (char_length(trim(title)) between 5 and 100),
  constraint education_teacher_intro_media_description
    check (char_length(description)<=500),
  constraint education_teacher_intro_media_moderation
    check (
      (status='pending' and reviewed_at is null and reviewed_by is null
        and published_at is null and moderation_note='')
      or
      (status='approved' and reviewed_at is not null and reviewed_by is not null
        and published_at is not null and moderation_note='')
      or
      (status='rejected' and reviewed_at is not null and reviewed_by is not null
        and published_at is null and char_length(trim(moderation_note)) between 5 and 1000)
      or status='archived'
    )
);

create unique index if not exists education_teacher_intro_media_one_active_uidx
  on idea_app.education_teacher_intro_media(teacher_user_id)
  where status in ('pending','approved');
create index if not exists education_teacher_intro_media_pending_idx
  on idea_app.education_teacher_intro_media(submitted_at)
  where status='pending';

alter table idea_app.education_teacher_intro_media enable row level security;

drop policy if exists education_teacher_intro_media_owner_read
  on idea_app.education_teacher_intro_media;
create policy education_teacher_intro_media_owner_read
  on idea_app.education_teacher_intro_media for select to authenticated
  using (teacher_user_id=(select auth.uid()));

drop policy if exists education_teacher_intro_media_moderator_read
  on idea_app.education_teacher_intro_media;
create policy education_teacher_intro_media_moderator_read
  on idea_app.education_teacher_intro_media for select to authenticated
  using (exists (
    select 1 from public.user_roles ur
    where ur.user_id=(select auth.uid()) and ur.role in ('admin','moderator')
  ));

revoke all on table idea_app.education_teacher_intro_media
  from public,anon,authenticated;

create or replace function idea_private.get_my_education_teacher_intro_video()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_result jsonb;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  if not exists(select 1 from idea_app.education_profiles p
    where p.user_id=v_teacher_id and p.role='teacher') then
    raise exception using errcode='P0002',message='Teacher profile required';
  end if;

  select jsonb_build_object(
    'video_id',m.id,
    'provider',m.provider,
    'source_video_id',m.source_video_id,
    'video_url',case when m.provider='youtube'
      then 'https://www.youtube.com/watch?v='||m.source_video_id
      else 'https://vimeo.com/'||m.source_video_id end,
    'title',m.title,
    'description',m.description,
    'status',m.status,
    'moderation_note',m.moderation_note,
    'submitted_at',m.submitted_at,
    'reviewed_at',m.reviewed_at,
    'published_at',m.published_at
  )
  into v_result
  from idea_app.education_teacher_intro_media m
  where m.teacher_user_id=v_teacher_id
  order by m.created_at desc
  limit 1;

  return v_result;
end;
$function$;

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
    where m.teacher_user_id=v_teacher_id and m.status in ('pending','approved')
  ) then
    raise exception using errcode='22023',message='An introductory video is already awaiting review or published; archive it before replacing';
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
    and status in ('pending','approved');
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Active introductory video not found';
  end if;
  return true;
end;
$function$;

create or replace function idea_private.list_pending_education_teacher_intro_videos()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_actor uuid:=auth.uid();
  v_result jsonb;
begin
  if v_actor is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=v_actor and ur.role in ('admin','moderator')
  ) then
    raise exception using errcode='42501',message='Education moderator permission required';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'video_id',m.id,
    'teacher_name',ep.display_name,
    'provider',m.provider,
    'source_video_id',m.source_video_id,
    'embed_url',case when m.provider='youtube'
      then 'https://www.youtube-nocookie.com/embed/'||m.source_video_id||'?rel=0'
      else 'https://player.vimeo.com/video/'||m.source_video_id||'?dnt=1' end,
    'title',m.title,
    'description',m.description,
    'submitted_at',m.submitted_at
  ) order by m.submitted_at),'[]'::jsonb)
  into v_result
  from idea_app.education_teacher_intro_media m
  join idea_app.education_profiles ep
    on ep.user_id=m.teacher_user_id and ep.role='teacher'
  where m.status='pending';

  return v_result;
end;
$function$;

create or replace function idea_private.review_education_teacher_intro_video(
  p_video_id uuid,
  p_decision text,
  p_moderation_note text default ''
)
returns jsonb
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_actor uuid:=auth.uid();
  v_result jsonb;
begin
  if v_actor is null or not exists(
    select 1 from public.user_roles ur
    where ur.user_id=v_actor and ur.role in ('admin','moderator')
  ) then
    raise exception using errcode='42501',message='Education moderator permission required';
  end if;
  if p_decision is null or p_decision not in ('approved','rejected') then
    raise exception using errcode='22023',message='Invalid introductory video review decision';
  end if;
  if p_decision='rejected' and char_length(trim(coalesce(p_moderation_note,''))) not between 5 and 1000 then
    raise exception using errcode='22023',message='A clear moderation note is required when rejecting a video';
  end if;
  if p_decision='approved' and char_length(coalesce(p_moderation_note,''))>0 then
    raise exception using errcode='22023',message='Approval must not include a rejection note';
  end if;

  update idea_app.education_teacher_intro_media
  set status=p_decision,
      reviewed_at=now(),
      reviewed_by=v_actor,
      published_at=case when p_decision='approved' then now() else null end,
      moderation_note=case when p_decision='rejected' then trim(p_moderation_note) else '' end,
      updated_at=now()
  where id=p_video_id and status='pending'
  returning jsonb_build_object(
    'video_id',id,'status',status,'reviewed_at',reviewed_at,
    'published_at',published_at,'moderation_note',moderation_note
  ) into v_result;

  if v_result is null then
    raise exception using errcode='P0002',message='Pending introductory video not found';
  end if;
  return v_result;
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
    and m.status='approved'
    and m.published_at is not null;

  return v_result;
end;
$function$;

-- Restrict all internal functions and expose only narrow PostgREST wrappers.
revoke all on function idea_private.get_my_education_teacher_intro_video() from public,anon,authenticated;
revoke all on function idea_private.submit_my_education_teacher_intro_video(text,text,text,boolean) from public,anon,authenticated;
revoke all on function idea_private.archive_my_education_teacher_intro_video(uuid) from public,anon,authenticated;
revoke all on function idea_private.list_pending_education_teacher_intro_videos() from public,anon,authenticated;
revoke all on function idea_private.review_education_teacher_intro_video(uuid,text,text) from public,anon,authenticated;
revoke all on function idea_private.get_public_education_teacher_intro_video(uuid) from public,anon,authenticated;

grant usage on schema idea_private to anon,authenticated;
grant execute on function idea_private.get_my_education_teacher_intro_video() to authenticated;
grant execute on function idea_private.submit_my_education_teacher_intro_video(text,text,text,boolean) to authenticated;
grant execute on function idea_private.archive_my_education_teacher_intro_video(uuid) to authenticated;
grant execute on function idea_private.list_pending_education_teacher_intro_videos() to authenticated;
grant execute on function idea_private.review_education_teacher_intro_video(uuid,text,text) to authenticated;
grant execute on function idea_private.get_public_education_teacher_intro_video(uuid) to anon,authenticated;

create or replace function public.idea_lab_get_my_education_teacher_intro_video()
returns jsonb language sql stable security invoker set search_path=''
as $function$
  select idea_private.get_my_education_teacher_intro_video();
$function$;

create or replace function public.idea_lab_submit_my_education_teacher_intro_video(
  p_video_url text,p_title text,p_description text,p_teacher_consent boolean
)
returns jsonb language sql volatile security invoker set search_path=''
as $function$
  select idea_private.submit_my_education_teacher_intro_video($1,$2,$3,$4);
$function$;

create or replace function public.idea_lab_archive_my_education_teacher_intro_video(p_video_id uuid)
returns boolean language sql volatile security invoker set search_path=''
as $function$
  select idea_private.archive_my_education_teacher_intro_video($1);
$function$;

create or replace function public.idea_lab_list_pending_education_teacher_intro_videos()
returns jsonb language sql stable security invoker set search_path=''
as $function$
  select idea_private.list_pending_education_teacher_intro_videos();
$function$;

create or replace function public.idea_lab_review_education_teacher_intro_video(
  p_video_id uuid,p_decision text,p_moderation_note text default ''
)
returns jsonb language sql volatile security invoker set search_path=''
as $function$
  select idea_private.review_education_teacher_intro_video($1,$2,$3);
$function$;

create or replace function public.idea_lab_get_public_education_teacher_intro_video(p_teacher_public_id uuid)
returns jsonb language sql stable security invoker set search_path=''
as $function$
  select idea_private.get_public_education_teacher_intro_video($1);
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_intro_video() from public,anon,authenticated;
revoke all on function public.idea_lab_submit_my_education_teacher_intro_video(text,text,text,boolean) from public,anon,authenticated;
revoke all on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) from public,anon,authenticated;
revoke all on function public.idea_lab_list_pending_education_teacher_intro_videos() from public,anon,authenticated;
revoke all on function public.idea_lab_review_education_teacher_intro_video(uuid,text,text) from public,anon,authenticated;
revoke all on function public.idea_lab_get_public_education_teacher_intro_video(uuid) from public,anon,authenticated;

grant execute on function public.idea_lab_get_my_education_teacher_intro_video() to authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_intro_video(text,text,text,boolean) to authenticated;
grant execute on function public.idea_lab_archive_my_education_teacher_intro_video(uuid) to authenticated;
grant execute on function public.idea_lab_list_pending_education_teacher_intro_videos() to authenticated;
grant execute on function public.idea_lab_review_education_teacher_intro_video(uuid,text,text) to authenticated;
grant execute on function public.idea_lab_get_public_education_teacher_intro_video(uuid) to anon,authenticated;

comment on table idea_app.education_teacher_intro_media is
  'Teacher-owned introductory video metadata. Public playback is restricted to moderator-approved, consented teacher profiles.';
comment on function public.idea_lab_get_public_education_teacher_intro_video(uuid) is
  'Returns only the approved YouTube/Vimeo embed projection for a published verified teacher profile.';

commit;
