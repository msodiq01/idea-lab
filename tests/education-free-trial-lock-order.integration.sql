-- Regression guard for free trial slot/booking lock ordering.
-- The booking transaction locks the slot row before the teacher advisory lock.
-- Cancellation therefore must not acquire the teacher advisory lock before its UPDATE.
do $$
declare
  definition text;
begin
  select pg_get_functiondef(
    'idea_private.cancel_my_education_free_trial_slot(uuid)'::regprocedure
  ) into definition;

  if position('pg_advisory_xact_lock' in definition)>0 then
    raise exception 'Slot cancellation must not acquire the teacher advisory lock before updating the slot row';
  end if;

  if position('update idea_app.education_free_trial_slots' in lower(definition))=0 then
    raise exception 'Slot cancellation must continue to update the owned slot row';
  end if;
end $$;
