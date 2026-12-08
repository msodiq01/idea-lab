# IDEA LAB Education — live session moderation

## Workflow

1. A teacher creates a session as a draft.
2. Only a verified teacher can submit the draft for review.
3. The session stays private while its status is `pending_review`.
4. An education moderator can review the queue in the Education workspace and either publish or reject a pending session.
5. Only `published` sessions appear in the public schedule and can accept enrollment requests.

Moderators can change the review status only. They cannot edit the teacher's title, subject, description, schedule, format, duration, timezone, or capacity.

## Moderator authorization

The moderator role is read only from the trusted Supabase Auth `app_metadata` claim:

```json
{
  "education_moderator": true
}
```

Do not use `user_metadata` for authorization; users can edit their own user metadata.

Assign this claim only through a trusted server-side administrative process using the Supabase Auth Admin API or an appropriately restricted administrative workflow. Never put a service-role key in browser code, a public repository, or a user-visible page. A moderator does not need to create a learner or teacher profile to open the moderation queue. After changing app_metadata, the moderator must refresh their sign-in session so the new JWT contains the claim.

## Security controls

- RLS exposes only published sessions publicly.
- Moderators can select pending-review sessions and update only their status to `published` or `rejected`.
- A database trigger independently checks the trusted claim and prevents moderator edits to lesson content.
- Teachers can submit only their own drafts, and only after teacher verification.
- A session that has already started cannot be published.
- Enrollment records remain private to the student and the session owner.

## Rollout checklist

1. Apply the migration only to a disposable/non-production Supabase environment.
2. Create one test moderator using a trusted Auth Admin operation; verify the JWT contains `app_metadata.education_moderator=true`.
3. Verify an ordinary authenticated user cannot read or update pending-review sessions.
4. Verify a teacher cannot publish or reject a session directly.
5. Verify a moderator can publish or reject a pending session but cannot edit its content.
6. Verify only published future sessions appear in the public list.
7. Run the Education test suite and review the CI result.
8. Apply to production only after explicit approval.

This repository change does not assign any real user as a moderator, apply the migration, or deploy the application.
