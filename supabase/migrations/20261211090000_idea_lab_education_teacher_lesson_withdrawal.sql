-- Allow a teacher to withdraw a submitted lesson back to draft, without moderator action.
-- Repository-only additive migration; staging application requires explicit authorization.
begin;
drop policy if exists education_teacher_lessons_owner_update on idea_app.education_teacher_lessons;
create policy education_teacher_lessons_owner_update
  on idea_app.education_teacher_lessons for update to authenticated
  using (teacher_user_id=(select auth.uid()) and status in ('draft','needs_changes','submitted'))
  with check (
    teacher_user_id=(select auth.uid()) and status in ('draft','needs_changes','submitted','archived')
    and exists (select 1 from idea_app.education_profiles p where p.user_id=(select auth.uid()) and p.role='teacher' and subject_slug=any(p.subjects))
    and exists (select 1 from idea_app.education_subjects s join idea_app.education_subject_categories c on c.id=s.category_id and c.is_active=true where s.slug=subject_slug and s.is_active=true)
  );
create or replace function idea_private.guard_education_teacher_lesson_review_state()
returns trigger language plpgsql security invoker set search_path='' as $function$
declare v_actor uuid:=auth.uid(); v_is_moderator boolean;
begin
 if new.status is not distinct from old.status then
   if new.submitted_at is distinct from old.submitted_at or new.reviewed_at is distinct from old.reviewed_at
     or new.reviewed_by is distinct from old.reviewed_by or new.published_at is distinct from old.published_at
     or new.moderation_note is distinct from old.moderation_note then
     raise exception using errcode='42501',message='Moderation fields are server-managed';
   end if;
   return new;
 end if;
 if current_user in ('postgres','supabase_admin','service_role') then return new; end if;
 if v_actor is null then raise exception using errcode='42501',message='Authentication required'; end if;
 select exists(select 1 from public.user_roles ur where ur.user_id=v_actor and ur.role in ('admin','moderator')) into v_is_moderator;
 if v_is_moderator then
   if old.teacher_user_id=v_actor then raise exception using errcode='42501',message='Moderators cannot review their own lessons'; end if;
   if old.status<>'submitted' or new.status not in ('published','needs_changes')
     or new.reviewed_by is distinct from v_actor or new.reviewed_at is null then
     raise exception using errcode='42501',message='Invalid moderator lesson transition';
   end if;
   if new.status='published' and new.published_at is null then raise exception using errcode='22023',message='Published lesson requires publication timestamp'; end if;
   if new.status='needs_changes' and char_length(trim(new.moderation_note)) not between 5 and 1000 then raise exception using errcode='22023',message='Moderator feedback is required'; end if;
   return new;
 end if;
 if old.teacher_user_id<>v_actor then raise exception using errcode='42501',message='Teacher cannot change another teacher lesson'; end if;
 if old.status='submitted' and new.status='draft' then
   if new.submitted_at is not null or new.reviewed_at is not null or new.reviewed_by is not null
     or new.published_at is not null or new.moderation_note<>'' then
     raise exception using errcode='22023',message='Invalid withdrawn lesson state';
   end if;
   return new;
 end if;
 if old.status not in ('draft','needs_changes') or new.status not in ('draft','submitted','archived') then
   raise exception using errcode='42501',message='Teacher cannot make this lesson status transition';
 end if;
 if new.status='submitted' then
   if new.submitted_at is null or new.reviewed_at is not null or new.reviewed_by is not null
     or new.published_at is not null or new.moderation_note<>'' then
     raise exception using errcode='22023',message='Invalid lesson submission state';
   end if;
 elsif new.submitted_at is distinct from old.submitted_at or new.reviewed_at is distinct from old.reviewed_at
   or new.reviewed_by is distinct from old.reviewed_by or new.published_at is distinct from old.published_at
   or new.moderation_note is distinct from old.moderation_note then
   raise exception using errcode='42501',message='Teacher cannot change moderation fields';
 end if;
 return new;
end;
$function$;
create or replace function public.idea_lab_withdraw_my_education_teacher_lesson(p_lesson_id uuid)
returns boolean language plpgsql volatile security invoker set search_path='' as $function$
declare v_user_id uuid:=auth.uid(); v_count integer;
begin
 if v_user_id is null then raise exception using errcode='28000',message='Authentication required'; end if;
 update idea_app.education_teacher_lessons
 set status='draft',submitted_at=null,reviewed_at=null,reviewed_by=null,published_at=null,moderation_note='',updated_at=now()
 where id=p_lesson_id and teacher_user_id=v_user_id and status='submitted';
 get diagnostics v_count=row_count;
 if v_count=0 then raise exception using errcode='P0002',message='Submitted lesson not found or no longer withdrawable'; end if;
 return true;
end;
$function$;
revoke all on function public.idea_lab_withdraw_my_education_teacher_lesson(uuid) from public,anon,authenticated;
grant execute on function public.idea_lab_withdraw_my_education_teacher_lesson(uuid) to authenticated;
comment on function public.idea_lab_withdraw_my_education_teacher_lesson(uuid) is
 'Lets the lesson owner withdraw a pending submission to draft; published and reviewed lessons cannot be withdrawn.';
commit;
