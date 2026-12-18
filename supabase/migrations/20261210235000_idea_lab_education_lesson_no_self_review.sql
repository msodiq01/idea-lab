-- Prevent moderators from reviewing lessons they authored.
-- Repository-only additive correction; apply to staging only with explicit authorization.
begin;

create or replace function idea_private.guard_education_teacher_lesson_review_state()
returns trigger
language plpgsql
security invoker
set search_path=''
as $function$
declare
 v_actor uuid:=auth.uid();
 v_is_moderator boolean;
begin
 if new.status is not distinct from old.status then
   if new.submitted_at is distinct from old.submitted_at
     or new.reviewed_at is distinct from old.reviewed_at
     or new.reviewed_by is distinct from old.reviewed_by
     or new.published_at is distinct from old.published_at
     or new.moderation_note is distinct from old.moderation_note then
     raise exception using errcode='42501',message='Moderation fields are server-managed';
   end if;
   return new;
 end if;
 if current_user in ('postgres','supabase_admin','service_role') then return new; end if;
 if v_actor is null then raise exception using errcode='42501',message='Authentication required'; end if;

 select exists(
   select 1 from public.user_roles ur
   where ur.user_id=v_actor and ur.role in ('admin','moderator')
 ) into v_is_moderator;

 if v_is_moderator then
   if old.teacher_user_id=v_actor then
     raise exception using errcode='42501',message='Moderators cannot review their own lessons';
   end if;
   if old.status <> 'submitted' or new.status not in ('published','needs_changes')
     or new.reviewed_by is distinct from v_actor or new.reviewed_at is null then
     raise exception using errcode='42501',message='Invalid moderator lesson transition';
   end if;
   if new.status='published' and new.published_at is null then
     raise exception using errcode='22023',message='Published lesson requires publication timestamp';
   end if;
   if new.status='needs_changes' and char_length(trim(new.moderation_note)) not between 5 and 1000 then
     raise exception using errcode='22023',message='Moderator feedback is required';
   end if;
   return new;
 end if;

 if old.teacher_user_id <> v_actor or old.status not in ('draft','needs_changes')
   or new.status not in ('draft','submitted','archived') then
   raise exception using errcode='42501',message='Teacher cannot make this lesson status transition';
 end if;
 if new.status='submitted' then
   if new.submitted_at is null or new.reviewed_at is not null
     or new.reviewed_by is not null or new.published_at is not null
     or new.moderation_note <> '' then
     raise exception using errcode='22023',message='Invalid lesson submission state';
   end if;
 elsif new.submitted_at is distinct from old.submitted_at
   or new.reviewed_at is distinct from old.reviewed_at
   or new.reviewed_by is distinct from old.reviewed_by
   or new.published_at is distinct from old.published_at
   or new.moderation_note is distinct from old.moderation_note then
   raise exception using errcode='42501',message='Teacher cannot change moderation fields';
 end if;
 return new;
end;
$function$;

comment on function idea_private.guard_education_teacher_lesson_review_state() is
 'Enforces lesson moderation transitions and prevents moderators from reviewing their own lessons.';

commit;
