-- The LiveKit booking lookup is a signed-in participant RPC, not a public endpoint.
begin;
revoke all on function public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)
 from public,anon,authenticated;
grant execute on function public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)
 to authenticated;
commit;
