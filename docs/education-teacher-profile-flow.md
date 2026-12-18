# IDEA LAB Education: teacher profile completion flow

Status: implementation specification only. No UI, database migration, profile write, verification action, deployment, or production change is included.

## Goal

Define one coherent teacher onboarding flow using the existing private `idea_app.education_profiles` model. Do not create a second private teacher-profile table and do not expose this table to the public catalogue.

## Existing schema mapping

The current draft migration `20261208120000_idea_app_education_profiles.sql` defines one row per (user, role), with the teacher role using:

- `display_name`: required public-facing name (2–120 characters).
- `subjects`: required array of 1–20 subject labels (up to 1,600 characters total). Important: this is currently free-text, not a foreign-key relation to the subject taxonomy. Do not imply taxonomy-backed filtering until a reviewed migration adds that relation.
- `bio`: optional short introduction, maximum 1,200 characters.
- `languages`: language information stored as text.
- `availability`: availability information stored as text.
- `experience_years`: required integer from 0 to 60 for teacher rows.
- `teaching_method`: required text, 2–300 trimmed characters.
- `qualifications`: required private text, 2–1,500 trimmed characters.
- `avatar_storage_path`: optional owner-scoped storage path.
- `resume_storage_path`: optional teacher PDF path in the owner's private project-files namespace.
- `teacher_verification_status`: server-controlled workflow field; browser INSERT/UPDATE grants intentionally exclude it.

The table is owner-scoped with RLS. It must not be made publicly readable and must not be queried with a public anonymous client.

## Proposed teacher flow

1. **Start** — explain that a teacher profile is private until reviewed and separately approved for publication.
2. **Basic information** — display name and short biography.
3. **Subjects and languages** — choose subjects from the active taxonomy in the UI, but map selections to the existing text array only as a temporary compatibility step. Preserve canonical labels; never accept arbitrary HTML.
4. **Teaching format and availability** — individual/group/both and availability. The current schema has only a free-text `availability` field and a text `teaching_method`; do not pretend structured lesson-format filtering is persisted.
5. **Experience and qualifications** — experience years and private qualifications text. Do not publish certificates or qualification claims automatically.
6. **Optional files** — avatar and resume uploaded only to private, owner-scoped storage. Store paths only after the upload flow verifies ownership and allowed file type/size. Never display a raw storage path.
7. **Review** — show the user a complete preview, explain private vs public fields, and allow saving a draft.
8. **Submit for verification** — only a dedicated trusted server operation may change verification state to `pending`. A client profile save must never set this field.
9. **Status** — show pending, verified, rejected, or needs-correction state based on trusted server data. A rejected profile must include a safe, moderator-authored reason once that workflow exists.
10. **Public listing consent** — separate from teacher verification. The teacher must preview and explicitly consent to the exact public projection; moderation approval and verification are both required before publication. Withdrawal must immediately hide the public projection.

## Important gaps before UI implementation

- The current profile migration is a repository draft; verify its application status in the intended staging database first.
- The current `subjects text[]` field is not normalized to `education_subjects`. A later migration may add a relation, but only after compatibility and migration-order review.
- `languages`, `availability`, and `teaching_method` are text fields, not structured filter dimensions.
- There is no trusted teacher-verification submission/review endpoint in this specification.
- The existing moderator authority still requires the staging preflight described in PR #258.
- File upload policies and bucket configuration must be verified before enabling uploads.
- The public projection remains separate; no private profile field should be copied automatically.

## Acceptance criteria

1. A user can hold both student and teacher roles without overwriting either row.
2. Teacher form saves only the authenticated user's teacher row.
3. Browser writes cannot set or change `teacher_verification_status`.
4. A user cannot read or edit another user's profile.
5. Anonymous visitors cannot read `education_profiles`.
6. Qualification text, resume paths, and private avatar paths never appear in public API responses.
7. Invalid subject counts, lengths, experience values, and required teacher fields are rejected by database constraints.
8. Public publication requires verification, moderator approval, and explicit teacher consent as separate conditions.
9. UI does not show fake verification or publication states.
10. Tests run against ephemeral PostgreSQL; production migration and deployment require separate explicit approval.

## Implementation order

1. Confirm staging project and apply the reviewed existing education migrations there only.
2. Run owner-isolation and column-grant integration tests.
3. Implement a private teacher profile editor with draft save only.
4. Add trusted submission and moderator review operations after PR #258's role preflight is resolved.
5. Add explicit public-preview/consent and public catalogue integration.
6. Complete mobile, accessibility, upload, and security acceptance tests.
7. Request separate approval before any production migration or deployment.

This document is a specification, not a claim that the workflow is already implemented.
