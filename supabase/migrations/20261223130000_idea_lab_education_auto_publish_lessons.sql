-- IDEA LAB Education: automatically publish validated teacher lessons.
-- Human moderation remains available for legacy submitted records and exceptional cases.
begin;

alter table idea_app.education_teacher_lessons
  drop constraint if exists education_teacher_lessons_review_state;

alter table idea_app.education_teacher_lessons
  add constraint education_teacher_lessons_review_state check (
    (status <> 'submitted' or (
      submitted_at is not null and reviewed_at is null and reviewed_by is null and published_at is null
    ))
    and (status <> 'needs_changes' or (
      reviewed_at is not null and reviewed_by is not null
      and char_length(trim(moderation_note)) between 5 and 1000
    ))
    and (status <> 'published' or (
      submitted_at is not null and published_at is not null
      and (
        (reviewed_at is null and reviewed_by is null)
        or (reviewed_at is not null and reviewed_by is not null)
      )
    ))
    and char_length(moderation_note) <= 1000
  );

create or replace function public.idea_lab_submit_my_education_teacher_lesson(p_lesson_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path=''
as $function$
declare
  v_user_id uuid:=auth.uid();
  v_count integer;
begin
  if v_user_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;

  -- All lesson content is validated by the save RPC. This narrowly scoped command
  -- only publishes the caller's own editable lesson and cannot publish another user's row.
  update idea_app.education_teacher_lessons
  set status='published',
      submitted_at=now(),
      reviewed_at=null,
      reviewed_by=null,
      published_at=now(),
      moderation_note='',
      updated_at=now()
  where id=p_lesson_id
    and teacher_user_id=v_user_id
    and status in ('draft','needs_changes');

  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Editable lesson not found';
  end if;
  return true;
end;
$function$;

alter function public.idea_lab_submit_my_education_teacher_lesson(uuid) owner to postgres;
revoke all on function public.idea_lab_submit_my_education_teacher_lesson(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_submit_my_education_teacher_lesson(uuid) to authenticated;

comment on function public.idea_lab_submit_my_education_teacher_lesson(uuid) is
  'Validates ownership and automatically publishes the caller own editable lesson; no human moderator is required for normal publication.';

commit;
