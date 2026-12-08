# IDEA LAB Education: public teacher catalogue design

Status: design-only proposal. No database migration, UI, profile publication, or production change is included in this document.

## 1. Existing system findings

The current `idea_app.education_profiles` table stores both learner and teacher profiles. It includes private and operational fields such as `user_id`, learning goals, teacher qualifications, avatar storage path, resume storage path, and `teacher_verification_status`.

The current access model is owner-scoped: authenticated users can read and edit their own profile rows. Anonymous users have no access. This table must not be opened for public catalogue reads.

The subject taxonomy is maintained separately in `education_subject_categories` and `education_subjects`. Public catalogue filters should use active taxonomy IDs/slugs rather than arbitrary free-text labels wherever possible.

## 2. Recommended separation

Keep the existing private profile table private. Introduce a separate, deliberately small public projection in a later implementation stage:

- `idea_app.education_teacher_public_profiles`: only fields intentionally approved for public display.
- `idea_app.education_teacher_public_subjects`: optional normalized relation to active subject records, if multi-subject filtering requires it.

The public projection must not contain or expose:
- Auth user UUID, email, phone, home address, resume path, private storage paths, student learning goals, internal moderation notes, or raw verification documents.
- Private profile JSON or a direct view over the full private profile row.

Suggested public fields:
- Stable public profile ID (random UUID, not the auth user ID).
- Display name chosen for public use.
- Short biography with strict length limit.
- Public avatar URL only if an explicitly public asset is uploaded to a public-safe location; never expose private bucket paths.
- Teaching language labels.
- Teaching format (individual, group, or both).
- Years of experience (optional).
- Active subject references.
- Publication state and timestamps.

Do not publish qualifications, certificates, or claims of expertise automatically. If displayed later, they require a separate reviewed field and clear evidence/approval policy.

## 3. Publication lifecycle

Recommended states:

1. `private`: default; not visible to anyone except the owner and authorized moderators.
2. `submitted`: teacher explicitly requests public listing and confirms the exact public fields.
3. `needs_changes`: moderator returns the submission with a reason visible to the owner.
4. `approved`: moderator has approved the public fields, but the teacher has not yet confirmed publication.
5. `published`: teacher confirms publication after approval; visible in public catalogue.
6. `suspended` / `withdrawn`: immediately hidden from public search.

Teacher verification and public-profile approval are separate decisions. A verified teacher is not automatically published; a published profile must still be verified under the product's chosen trust policy. The safer initial rule is to require both verified teacher status and explicit public-profile approval before publication.

## 4. Permission model

- Anonymous and authenticated visitors: SELECT only rows whose state is `published`.
- Teacher: may request publication, edit the private source profile, confirm publication after approval, or withdraw their own listing through narrowly scoped server-side operations.
- Moderator: may review and approve/reject submissions through a privileged server-side path.
- No client role receives direct INSERT/UPDATE/DELETE on the public projection.
- Never trust a client-supplied `published` state, verification state, owner ID, or moderator ID.
- Public queries return an explicit allowlist of columns, not `select(*)`.

Publication and withdrawal operations should be implemented as transactional RPC/Edge Function operations with server-side identity checks. Moderator credentials must never be embedded in browser code.

## 5. Public catalogue UX

The public page should provide:
- Search by teacher display name and subject.
- Filters by active subject, teaching language, and lesson format.
- Clear profile status cues only when grounded in database state.
- A profile detail page containing only approved public fields.
- A contact / lesson request action only after the messaging and enrollment flow exists.

Do not show fabricated teachers, ratings, review counts, availability, prices, or lesson counts. Until approved profiles exist, show an honest empty state and a way to explore subjects.

## 6. Required security and quality tests before implementation is accepted

1. Anonymous visitor can read published public projections only.
2. Anonymous visitor cannot read private, submitted, approved-but-not-published, suspended, or withdrawn rows.
3. A teacher cannot publish by writing a status value directly.
4. A teacher cannot publish another teacher's profile or change verification/moderation fields.
5. Public responses contain no auth user IDs, emails, phone numbers, private storage paths, resumes, or moderation notes.
6. Withdrawal hides a listing from public reads immediately.
7. Inactive subjects cannot be attached to newly published profiles.
8. Profile text is rendered as text, not executable HTML.
9. Tests cover both anonymous and authenticated roles against an ephemeral PostgreSQL instance.
10. No production migration is applied until review and explicit approval.

## 7. Implementation sequence

1. Review and approve this data-boundary and publication design.
2. Add a migration for the separate public projection and restrictive RLS/grants.
3. Add server-side publication/withdrawal operations and moderator review controls.
4. Add the teacher's public-preview and consent flow.
5. Add the public catalogue and profile detail pages.
6. Run PostgreSQL RLS integration tests, browser tests, accessibility checks, and mobile layout checks.
7. Only after explicit approval, plan production migration and deployment.

This proposal intentionally does not create student or teacher cabinets and does not alter the existing onboarding flow.
