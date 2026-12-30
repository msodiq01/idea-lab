create or replace function idea_private.guard_education_assessment_reinforcement()
returns trigger
language plpgsql
security definer
set search_path=''
as $function$
begin
  if not exists (
    select 1 from idea_app.education_session_learning_progress p
    where p.session_id=new.session_id
      and p.session_kind=new.session_kind
      and p.learner_user_id=new.learner_user_id
      and p.reinforcement_status='completed'
  ) then
    raise exception using errcode='42501',message='AI reinforcement must be completed before the exam';
  end if;
  return new;
end;
$function$;
revoke all on function idea_private.guard_education_assessment_reinforcement() from public,anon,authenticated,service_role;
drop trigger if exists education_assessment_requires_reinforcement on idea_app.education_assessment_attempts;
create trigger education_assessment_requires_reinforcement
before insert on idea_app.education_assessment_attempts
for each row execute function idea_private.guard_education_assessment_reinforcement();