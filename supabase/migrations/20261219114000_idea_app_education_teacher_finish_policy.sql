-- Allow only the owning teacher to transition a published session to completed.
begin;
drop policy if exists education_sessions_teacher_finish_published on idea_app.education_sessions;
create policy education_sessions_teacher_finish_published
on idea_app.education_sessions
for update to authenticated
using (teacher_id = (select auth.uid()) and status = 'published')
with check (teacher_id = (select auth.uid()) and status = 'completed');
commit;
