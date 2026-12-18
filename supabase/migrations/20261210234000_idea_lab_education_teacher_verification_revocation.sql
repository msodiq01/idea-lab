-- IDEA LAB Education: immediately hide published teacher profiles when identity verification is revoked.
-- Repository migration only. Apply to staging only with explicit authorization.
begin;

create or replace function idea_app.suspend_public_teacher_profile_on_verification_revocation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if old.teacher_verification_status = 'verified'
     and new.teacher_verification_status <> 'verified' then
    update idea_app.education_teacher_public_profiles p
    set teacher_verified = false,
        publication_state = case
          when p.publication_state = 'published' then 'approved'
          else p.publication_state
        end,
        published_at = null,
        updated_at = now()
    where p.user_id = new.user_id
      and p.publication_state in ('published','approved');
  end if;
  return new;
end;
$function$;

revoke all on function idea_app.suspend_public_teacher_profile_on_verification_revocation()
  from public, anon, authenticated;

drop trigger if exists education_teacher_verification_revocation_hides_public_profile
  on idea_app.education_profiles;

create trigger education_teacher_verification_revocation_hides_public_profile
after update of teacher_verification_status on idea_app.education_profiles
for each row
when (old.teacher_verification_status is distinct from new.teacher_verification_status)
execute function idea_app.suspend_public_teacher_profile_on_verification_revocation();

comment on function idea_app.suspend_public_teacher_profile_on_verification_revocation() is
  'Immediately removes a published teacher from public discovery when identity verification is revoked. Re-publication requires current verification and a moderator publication action.';

commit;
