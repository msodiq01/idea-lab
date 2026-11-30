begin;

create index if not exists job_application_messages_sender_idx
  on idea_app.job_application_messages(sender_id);

create index if not exists job_application_status_history_changed_by_idx
  on idea_app.job_application_status_history(changed_by);

commit;
