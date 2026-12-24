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
