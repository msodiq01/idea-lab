-- IDEA LAB Education: append-only audit trail for teacher public-profile moderation.
-- Repository migration only. Do not apply to any Supabase project without explicit authorization.
begin;

create table if not exists idea_app.education_teacher_profile_moderation_events (
  event_id uuid primary key default gen_random_uuid(),
  public_profile_id uuid not null
    references idea_app.education_teacher_public_profiles(public_id) on delete restrict,
  teacher_user_id uuid not null,
  actor_user_id uuid,
  action text not null check (action in (
    'submitted','changes_requested','approved','published','withdrawn','state_changed'
  )),
  previous_state text,
  new_state text not null,
  reason text,
  created_at timestamptz not null default now()
);

create index if not exists education_teacher_profile_moderation_events_profile_time_idx
  on idea_app.education_teacher_profile_moderation_events(public_profile_id,created_at desc);

create index if not exists education_teacher_profile_moderation_events_actor_time_idx
  on idea_app.education_teacher_profile_moderation_events(actor_user_id,created_at desc);

alter table idea_app.education_teacher_profile_moderation_events enable row level security;
alter table idea_app.education_teacher_profile_moderation_events force row level security;
revoke all on table idea_app.education_teacher_profile_moderation_events from public,anon,authenticated;

create or replace function idea_app.capture_education_teacher_profile_moderation_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_action text;
  v_previous text;
  v_reason text;
begin
  if tg_op='INSERT' then
    v_previous:=null;
    v_action:=case when new.publication_state='submitted' then 'submitted' else 'state_changed' end;
  elsif tg_op='UPDATE' then
    if old.publication_state is not distinct from new.publication_state then
      return new;
    end if;
    v_previous:=old.publication_state;
    v_action:=case new.publication_state
      when 'submitted' then 'submitted'
      when 'needs_changes' then 'changes_requested'
      when 'approved' then 'approved'
      when 'published' then 'published'
      when 'withdrawn' then 'withdrawn'
      else 'state_changed'
    end;
  else
    return new;
  end if;

  v_reason:=case when v_action='changes_requested'
    then nullif(left(trim(coalesce(new.moderation_note,'')),1000),'')
    else null end;

  insert into idea_app.education_teacher_profile_moderation_events(
    public_profile_id,teacher_user_id,actor_user_id,action,
    previous_state,new_state,reason
  ) values (
    new.public_id,new.user_id,auth.uid(),v_action,
    v_previous,new.publication_state,v_reason
  );
  return new;
end;
$function$;

revoke all on function idea_app.capture_education_teacher_profile_moderation_event() from public,anon,authenticated;

drop trigger if exists education_teacher_public_profile_audit on idea_app.education_teacher_public_profiles;
create trigger education_teacher_public_profile_audit
after insert or update of publication_state
on idea_app.education_teacher_public_profiles
for each row
execute function idea_app.capture_education_teacher_profile_moderation_event();

comment on table idea_app.education_teacher_profile_moderation_events is
 'Append-only internal audit trail for teacher public-profile submission, moderation, publication and withdrawal. No browser role has direct access.';

commit;
