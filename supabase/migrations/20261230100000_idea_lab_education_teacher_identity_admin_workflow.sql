-- IDEA LAB Education: connect teacher identity requests to the Super Admin review desk.
begin;

alter table idea_app.education_profiles
  add column if not exists teacher_verification_submitted_at timestamptz,
  add column if not exists teacher_verification_reviewed_at timestamptz,
  add column if not exists teacher_verification_reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists teacher_verification_note text;

alter table idea_app.education_profiles
  drop constraint if exists education_profiles_teacher_verification_note_length;
alter table idea_app.education_profiles
  add constraint education_profiles_teacher_verification_note_length
  check (teacher_verification_note is null or char_length(teacher_verification_note) <= 1000);

create index if not exists education_profiles_teacher_identity_queue_idx
  on idea_app.education_profiles (teacher_verification_status, teacher_verification_submitted_at desc)
  where role = 'teacher';

create schema if not exists idea_private;
revoke all on schema idea_private from public, anon, authenticated;
grant usage on schema idea_private to authenticated;

create or replace function idea_private.submit_my_education_teacher_identity_verification()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_teacher idea_app.education_profiles%rowtype;
  v_account_confirmed boolean := false;
  v_submitted_at timestamptz := now();
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;

  select (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
    into v_account_confirmed
  from auth.users u where u.id = v_user_id;
  if not coalesce(v_account_confirmed, false) then
    raise exception using errcode='42501', message='Avval email yoki telefon orqali akkauntni tasdiqlang.';
  end if;

  select * into v_teacher
  from idea_app.education_profiles
  where user_id = v_user_id and role = 'teacher'
  for update;

  if not found then
    raise exception using errcode='P0002', message='Avval o‘qituvchi profilini yarating.';
  end if;

  if v_teacher.teacher_verification_status = 'pending' then
    return jsonb_build_object('status','pending','submitted_at',v_teacher.teacher_verification_submitted_at);
  end if;
  if v_teacher.teacher_verification_status = 'verified' then
    return jsonb_build_object('status','verified','submitted_at',v_teacher.teacher_verification_submitted_at);
  end if;
  if nullif(trim(v_teacher.display_name),'') is null
     or cardinality(v_teacher.subjects) < 1
     or v_teacher.experience_years is null
     or nullif(trim(v_teacher.teaching_method),'') is null
     or nullif(trim(v_teacher.qualifications),'') is null then
    raise exception using errcode='23514', message='Ariza yuborishdan oldin o‘qituvchi profilingizni to‘liq saqlang.';
  end if;

  update idea_app.education_profiles
  set teacher_verification_status='pending',
      teacher_verification_submitted_at=v_submitted_at,
      teacher_verification_reviewed_at=null,
      teacher_verification_reviewed_by=null,
      teacher_verification_note=null,
      updated_at=v_submitted_at
  where user_id=v_user_id and role='teacher';

  return jsonb_build_object('status','pending','submitted_at',v_submitted_at);
end;
$function$;

revoke all on function idea_private.submit_my_education_teacher_identity_verification() from public, anon, authenticated;
grant execute on function idea_private.submit_my_education_teacher_identity_verification() to authenticated;

create or replace function public.idea_lab_submit_my_education_teacher_identity_verification()
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select idea_private.submit_my_education_teacher_identity_verification();
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_identity_verification() from public, anon;
grant execute on function public.idea_lab_submit_my_education_teacher_identity_verification() to authenticated;

create or replace function public.idea_lab_get_my_education_teacher_identity_review()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $function$
  select jsonb_build_object(
    'status', ep.teacher_verification_status,
    'submitted_at', ep.teacher_verification_submitted_at,
    'reviewed_at', ep.teacher_verification_reviewed_at,
    'note', ep.teacher_verification_note
  )
  from idea_app.education_profiles ep
  where ep.user_id=auth.uid() and ep.role='teacher'
  limit 1;
$function$;

revoke all on function public.idea_lab_submit_my_education_teacher_identity_verification() from public, anon, authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_identity_verification() to authenticated;
revoke all on function public.idea_lab_get_my_education_teacher_identity_review() from public, anon;
grant execute on function public.idea_lab_get_my_education_teacher_identity_review() to authenticated;

comment on function public.idea_lab_submit_my_education_teacher_identity_verification() is
  'Allows only the authenticated teacher to submit a complete profile for manual identity review; never marks identity verified.';
comment on function public.idea_lab_get_my_education_teacher_identity_review() is
  'Returns only the authenticated teacher own identity-review status and reviewer note.';

commit;
