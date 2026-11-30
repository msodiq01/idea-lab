begin;

alter table idea_app.job_application_activity
  drop constraint if exists job_application_activity_to_status_check;

alter table idea_app.job_application_activity
  add constraint job_application_activity_to_status_check
  check (to_status = any (array[
    'submitted', 'interview', 'accepted', 'declined', 'withdrawn'
  ]::text[]));

commit;
