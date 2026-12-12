# IDEA LAB Education — Teacher public-profile moderation contract

Status: implemented on the feature branch. The profile workflow and audit migrations are applied to the staging Supabase project. Production is unchanged.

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

## Integration-test coverage and remaining validation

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

## Verified implementation status

Implemented on `feat/idea-lab-global-foundation`:

- Teacher consent submission, status lookup, feedback, and withdrawal RPCs.
- Moderator-only queue, review, and final publication RPCs.
- A standalone moderator page at `education-moderation.html`.
- Moderator queue recovery controls for returned RPC errors, thrown network errors, and failed authorization lookups; a successful negative moderator check remains a clear access-denied state.
- An internal append-only audit table and trigger for profile lifecycle state changes.
- Disposable-PostgreSQL integration tests covering consent, moderation, publication gates, audit actor/reason capture, and browser-role denial of direct audit-table access.

Staging status (project `idea-lab-staging`): both the teacher-profile moderation migration and the audit migration are recorded in migration history. The audit table exists, RLS is enabled and forced, browser roles have no direct table privileges, the trigger exists, and its function uses an empty search path.

CI status: run [#48708034536](https://github.com/msodiq01/idea-lab/actions/runs/48708034536) passed all three jobs on commit `29dff44eebfe91e8d3ac654f5f096aa430f373a3`: PostgreSQL integration, Node regression tests, and Edge Function type-check.

Preview status: the matching Vercel Preview is READY at https://idea-lab-preview-cwo9cnlvc-msodiq01.vercel.app/education-moderation.html. The page and moderation script returned HTTP 200; the deployed script was checked for both RPC-error retry and moderator-access retry behavior. This is a source/HTTP check, not an authenticated browser end-to-end test.

Remaining validation before any production release:

1. Assign a real moderator through the trusted administrative process; no moderator has been assigned as part of this work.
2. Test the full flow in the exact matching preview build with separate teacher and moderator accounts, including mobile layout, reload persistence, and network retry behavior.
3. Confirm identity verification and at least one published lesson before testing final public publication.
4. Review outstanding Supabase security advisories and decide whether the existing guarded `SECURITY DEFINER` RPC warnings are acceptable; the leaked-password protection warning is a separate Auth setting.
5. Obtain separate explicit authorization before merging or deploying to production.

No browser end-to-end test or production deployment is claimed by this status.
