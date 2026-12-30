-- Security/grant smoke tests for booking-linked free-trial messaging.
do $$
begin
 if not (select relrowsecurity from pg_class where oid='idea_app.education_free_trial_messages'::regclass)
    or not (select relforcerowsecurity from pg_class where oid='idea_app.education_free_trial_messages'::regclass) then
  raise exception 'Free-trial message table must enforce RLS';
 end if;
 if has_table_privilege('anon','idea_app.education_free_trial_messages','SELECT')
    or has_table_privilege('authenticated','idea_app.education_free_trial_messages','SELECT') then
  raise exception 'Free-trial messages must not be directly exposed';
 end if;
 if has_function_privilege('anon','public.idea_lab_list_education_trial_messages(uuid)','EXECUTE')
    or has_function_privilege('anon','public.idea_lab_send_education_trial_message(uuid,text)','EXECUTE')
    or has_function_privilege('anon','public.idea_lab_mark_education_trial_messages_read(uuid)','EXECUTE') then
  raise exception 'Anonymous role must not execute free-trial chat RPCs';
 end if;
 if not has_function_privilege('authenticated','public.idea_lab_list_education_trial_messages(uuid)','EXECUTE')
    or not has_function_privilege('authenticated','public.idea_lab_send_education_trial_message(uuid,text)','EXECUTE')
    or not has_function_privilege('authenticated','public.idea_lab_mark_education_trial_messages_read(uuid)','EXECUTE') then
  raise exception 'Authenticated free-trial chat RPC grants are missing';
 end if;
 if to_regprocedure('public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)') is not null
    and (
     has_function_privilege('anon','public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)','EXECUTE')
     or not has_function_privilege('authenticated','public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)','EXECUTE')
    ) then
  raise exception 'LiveKit booking lookup must be restricted to authenticated participants';
 end if;
end $$;
