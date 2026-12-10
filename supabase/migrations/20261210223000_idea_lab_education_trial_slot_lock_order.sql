-- Correct lock ordering for free trial slot cancellation.
-- Booking locks the slot row first, then the teacher advisory lock. Slot cancellation
-- must not take the teacher advisory lock before updating that same row.
create or replace function idea_private.cancel_my_education_free_trial_slot(p_slot_id uuid)
returns boolean language plpgsql volatile security definer set search_path=''
as $function$
declare
  v_teacher_id uuid:=auth.uid();
  v_count integer;
begin
  if v_teacher_id is null then
    raise exception using errcode='28000',message='Authentication required';
  end if;
  update idea_app.education_free_trial_slots
  set status='cancelled',updated_at=now()
  where id=p_slot_id and teacher_user_id=v_teacher_id
    and status='open' and starts_at>now();
  get diagnostics v_count=row_count;
  if v_count=0 then
    raise exception using errcode='P0002',message='Open trial slot not found';
  end if;
  return true;
end;
$function$;

comment on function idea_private.cancel_my_education_free_trial_slot(uuid) is
  'Cancels an owned open future trial slot without taking the teacher advisory lock before the slot row lock; preserves booking lock order.';
