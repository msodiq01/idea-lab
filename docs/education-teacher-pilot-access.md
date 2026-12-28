# IDEA LAB Education — trusted teacher pilot access

## Purpose
The pilot allows a specifically authorized teacher account to create lesson drafts, submit them for moderator review, and host reviewed lessons without pretending that legal identity verification has happened.

## Trusted grant
Set this Auth user's `app_metadata.education_teacher_pilot` claim to boolean `true` through a trusted Supabase Auth administrative workflow. Never use `user_metadata`: users can edit it themselves. Do not expose a service-role key in browser code or commit it to the repository.

After changing the claim, the teacher must sign out and sign in again so the new JWT contains the claim.

## What the pilot permits
- Create own individual or group lesson drafts.
- Submit own draft lessons to the existing moderator queue.
- Host a reviewed/published session through the server-issued LiveKit token.
- Keep using the normal enrollment workflow; learners need a confirmed enrollment before joining.

## What it does not permit
- It does not change `teacher_verification_status`.
- It does not verify legal identity, approve a public teacher profile, or publish teacher personal details.
- It does not let a teacher approve their own lesson or edit moderator status.
- It does not grant student media publishing, room administration, recording, or payment permissions.

## Pilot visibility
Published lesson sessions are visible only to authenticated Education users during this pilot. Anonymous access to the session schedule is revoked. A confirmed enrollment is still required to join the live room.

## Rollout
1. Apply this migration to the intended Supabase project after reviewing the dependency stack.
2. Grant the pilot claim to the intended teacher through trusted Auth administration.
3. Deploy the `education-livekit-token` Edge Function with LiveKit secrets stored only in Supabase Edge Function secrets.
4. Verify draft creation, moderator approval, authenticated-only session discovery, enrollment confirmation, and teacher/student room permissions.
5. Remove the pilot claim when the pilot ends or when the account completes the full identity verification flow.


## Live-session moderation

Live-session review is enforced in the database as well as the interface. The moderator identity source is the existing `public.user_roles` table (`admin` or `moderator`), matching the Education lesson moderation workflow. The moderator queue is loaded through `idea_lab_is_education_session_moderator()`.

A moderator may publish or reject only another teacher's `pending_review` session. The database trigger prevents moderators from reviewing their own sessions and prevents changing lesson content during a moderation decision. Teachers may continue editing their own drafts, then submit them for review. A published session is not automatically joinable: students still need a confirmed enrollment and a valid LiveKit time window.

Apply `20261226230000_idea_lab_education_session_moderation.sql` after the session table and pilot-access migrations. Do not deploy the UI before the database migration is applied to the same Supabase environment.


## Existing lesson to live-session link

A teacher may optionally attach a scheduled individual/group live session to one of their already published Education lessons. The selected lesson pre-fills the session title, subject, summary, format, duration, and capacity; format, duration, and capacity are locked to the published lesson. A database trigger re-checks publication status, teacher ownership, format, duration, and capacity on every session insert/update. Independent live sessions remain supported. The session stores its own title/subject/description snapshot, so learner-facing schedules do not expose private teacher lesson records.

Apply `20261227210000_idea_lab_education_session_lesson_link.sql` only after the existing teacher lesson schema and the live-session table are both present in the approved migration stack. This is a repository change only; no database migration has been applied.
