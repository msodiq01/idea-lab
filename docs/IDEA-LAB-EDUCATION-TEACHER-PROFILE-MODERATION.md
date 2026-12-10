# IDEA LAB Education — Teacher public-profile moderation contract

Status: implementation specification only. No database migration is applied by this document.

## Goal

Connect the authenticated teacher profile to the separate public-safe projection without allowing a teacher to publish their own profile or bypass identity verification, consent, or moderator review.

## Existing source-of-truth tables

- `idea_app.education_profiles`: private teacher profile and identity verification status.
- `idea_app.education_teacher_settings`: lesson formats and weekly availability.
- `idea_app.education_teacher_public_profiles`: public-safe projection with its own publication state.
- `idea_app.education_teacher_public_subjects`: public subject links.
- `public.user_roles`: trusted moderator/admin assignments.

The public directory already filters for published + verified + moderator-approved + consented profiles and returns a restricted public field allowlist.

## Required state transitions

Teacher-owned actions:

- `private -> submitted`: only through a server RPC after an explicit, affirmative public-profile consent argument. Record consent timestamp server-side.
- `needs_changes -> submitted`: only after the teacher has updated their private profile and explicitly resubmitted.
- `submitted -> withdrawn`: teacher may withdraw their submission; this must immediately remove public visibility if it was previously published.
- A teacher must never set `approved`, `published`, `teacher_verified`, `moderator_approved_at`, `published_at`, or reviewer identity/timestamps directly.

Moderator-owned actions:

- `submitted -> needs_changes`: require a clear 5–1000 character feedback note.
- `submitted -> approved`: record moderator identity and timestamp. Approval alone must not publish.
- `approved -> published`: only when identity verification is `verified`, explicit consent is still present, the profile has at least one published lesson, and the public-safe projection is complete.
- Re-review or suspension must remove public visibility immediately.

## Identity verification gate

The authoritative identity status is `education_profiles.teacher_verification_status`, whose allowed values include `unverified`, `pending`, `verified`, and `rejected`.

The projection's `teacher_verified` value must be derived server-side from that source. Never accept it from browser input. If identity verification is not `verified`, the profile may be submitted and reviewed, but it must not become publicly visible.

## Public projection mapping

- `display_name`: private profile display name.
- `biography`: bounded public biography only.
- `teaching_languages`: normalize the private language string to a validated BCP-47/code allowlist; reject malformed or more than eight values.
- `lesson_format`: derive from saved settings, not a free-form browser value. Map supported individual/group combinations to `individual`, `group`, or `both`; do not infer a format when settings are absent.
- `experience_years`: private profile experience value after server-side range validation.
- `subjects`: resolve private subject slugs against active catalogue entries and write matching subject IDs to the public subject-link table.
- `avatar_public_url`: do not copy a private storage path into a public URL. Leave null until a separately reviewed public-avatar delivery method exists.

Never project `teaching_method`, `qualifications`, private document paths, resume paths, verification evidence, user IDs, contact details, or internal moderation notes into the public directory.

## Security requirements for implementation

1. Keep browser roles without direct INSERT/UPDATE/DELETE grants on public projection tables.
2. RPCs must derive the actor from `auth.uid()`; never accept an owner ID from the client.
3. Teacher submission must verify the caller owns a teacher profile and has explicitly consented.
4. Moderator queue/review RPCs must check `public.user_roles` for `admin` or `moderator`.
5. A moderator must not approve their own teacher profile.
6. Moderator approval must not change identity verification status.
7. Publish only after all gates pass, including at least one published lesson.
8. Public read policy and public RPC output must retain the existing field allowlist.
9. All state changes should be auditable with actor, timestamp, and reason where applicable.
10. All functions must use a fixed safe search path and least-privilege grants.

## Required integration tests before staging authorization

- unauthenticated submit is rejected;
- teacher cannot submit another user's profile;
- missing consent is rejected and no consent timestamp is written;
- teacher cannot write moderation/verification/publication fields directly;
- ordinary user cannot list or review the moderation queue;
- moderator can list pending submissions and request changes with a valid note;
- moderator cannot approve their own profile;
- approval does not publish an unverified teacher;
- verified teacher cannot publish without consent or a published lesson;
- publication becomes visible only after every gate passes;
- withdrawing/suspending a profile removes it from anonymous and authenticated public reads;
- public JSON excludes owner IDs, qualifications, teaching method, private paths, contact data, and moderation notes;
- profile and subject projection stay consistent on resubmission and withdrawal.

## Current boundary

This document changes no runtime behavior. The next implementation step is to add the RPCs and trigger/RLS protections plus disposable-Postgres integration tests on the feature branch. Only after CI passes should a separate explicit authorization be requested for applying the migration to staging.
