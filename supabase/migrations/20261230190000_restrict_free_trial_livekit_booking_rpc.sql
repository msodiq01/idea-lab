-- The LiveKit booking lookup is a signed-in participant RPC, not a public endpoint.
-- It was introduced directly in the hosted project before being represented in every test schema.
begin;
do $migration$
begin
 if to_regprocedure('public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid)') is not null then
  execute 'revoke all on function public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid) from public,anon,authenticated';
  execute 'grant execute on function public.idea_lab_get_my_education_free_trial_booking_for_livekit(uuid) to authenticated';
 end if;
end;
$migration$;
commit;
