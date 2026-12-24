-- IDEA LAB Education: automatically report Supabase Auth account confirmation.
-- This is deliberately separate from legal identity verification.
begin;

create or replace function public.idea_lab_get_my_education_teacher_account_verification_status()
returns text
language plpgsql
stable
security definer
set search_path=''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_confirmed boolean := false;
begin
  if v_user_id is null then
    raise exception using errcode='28000', message='Authentication required';
  end if;

  select (u.email_confirmed_at is not null or u.phone_confirmed_at is not null)
    into v_confirmed
  from auth.users u
  where u.id = v_user_id;

  if not found then
    raise exception using errcode='28000', message='Authenticated account not found';
  end if;

  return case when coalesce(v_confirmed, false) then 'verified' else 'pending' end;
end;
$function$;

revoke all on function public.idea_lab_get_my_education_teacher_account_verification_status() from public, anon;
grant execute on function public.idea_lab_get_my_education_teacher_account_verification_status() to authenticated;

comment on function public.idea_lab_get_my_education_teacher_account_verification_status() is
  'Returns Supabase Auth email/phone confirmation only. This is not government identity verification and must never set teacher_verification_status.';

commit;
