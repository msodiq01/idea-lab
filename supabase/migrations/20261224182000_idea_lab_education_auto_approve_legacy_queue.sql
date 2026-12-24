-- IDEA LAB Education: clear existing routine moderation queues automatically.
begin;

-- Lessons already submitted under the old workflow are published when their
-- server-side record satisfies the lesson table constraints.
update idea_app.education_teacher_lessons l
set status='published',
    published_at=coalesce(l.published_at,now()),
    updated_at=now()
where l.status='submitted'
  and l.submitted_at is not null;

-- Existing teacher profiles are published only when trusted identity verification,
-- explicit public consent and at least one published lesson are already present.
update idea_app.education_teacher_public_profiles p
set teacher_verified=true,
    publication_state='published',
    moderator_approved_at=coalesce(p.moderator_approved_at,now()),
    published_at=coalesce(p.published_at,now()),
    moderation_note='',
    updated_at=now()
from idea_app.education_profiles ep
where ep.user_id=p.user_id and ep.role='teacher'
  and ep.teacher_verification_status='verified'
  and p.teacher_consent_at is not null
  and p.publication_state in ('submitted','approved')
  and exists(
    select 1 from idea_app.education_teacher_lessons l
    where l.teacher_user_id=p.user_id and l.status='published' and l.published_at is not null
  );

-- Valid, consented legacy intro videos are auto-approved. Their public visibility
-- still depends on the teacher profile being verified and published.
update idea_app.education_teacher_intro_media m
set status='auto_approved',
    reviewed_at=null,
    reviewed_by=null,
    published_at=coalesce(m.published_at,m.submitted_at,now()),
    moderation_note='',
    updated_at=now()
where m.status='pending'
  and m.teacher_consent_at is not null
  and m.provider in ('youtube','vimeo')
  and (m.provider='youtube' and m.source_video_id ~ '^[A-Za-z0-9_-]{11}$'
       or m.provider='vimeo' and m.source_video_id ~ '^[0-9]{6,12}$');

commit;
