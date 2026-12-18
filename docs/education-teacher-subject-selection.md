# Teacher subject selection — implementation contract

## Purpose
Define a safe, catalogue-backed subject selection step for the teacher profile. This is a specification only; it does not write profile data or query Supabase.

## Catalogue source
- Use the public Education taxonomy: `idea_app.education_subject_categories` and `idea_app.education_subjects`.
- Read only active categories and active subjects whose parent category is active.
- Keep category/subject labels and stable slugs from the catalogue; do not duplicate the taxonomy in a second editable list.
- If the catalogue cannot be loaded, show a clear unavailable state. Do not silently save arbitrary free-text subjects as if they were catalogue-backed.

## Selection behavior
- Allow selection of 1–20 subjects, subject to the existing profile schema's `subjects text[]` limit.
- Store stable subject slugs in the existing `subjects` text array only as a compatibility bridge; this is NOT a normalized foreign-key relationship.
- Display localized labels from the taxonomy at render time.
- Prevent duplicate selections and provide remove controls.
- Search is client-side over already loaded public taxonomy; no extra private profile data is requested.
- Empty, loading, network-error, and no-search-results states must be distinct and accessible.
- Validate selection count before submission. Do not claim profile save until a trusted server write is implemented and staging-tested.

## Privacy and authorization
- Catalogue metadata is public; teacher profile subjects remain private until explicit approved publication.
- Never expose qualifications, resume paths, avatar storage paths, email, phone, auth user ID, verification state, or moderator notes through this selector.
- Browser must not write to the public teacher projection or change verification/publication status.
- Do not add a new moderator role table. Follow existing moderator authority only after PR #258 staging preflight.

## Compatibility and migration gate
- Existing `education_profiles.subjects` is a text array, not a foreign key. Do not describe current matching as relational/catalogue-backed.
- A future normalized relation requires a separately reviewed migration and a data backfill plan.
- Before real persistence, verify taxonomy migration in staging, owner-only profile RLS, grants, and trusted server write path.
- No production query, migration, deployment, or merge is authorized by this document.

## Acceptance criteria
1. Selector reads only active public taxonomy.
2. Labels come from taxonomy records; selected values are stable slugs.
3. Selection is limited to 1–20 unique values.
4. Loading, empty, unavailable, and no-results states are distinguishable.
5. No private profile fields or server-controlled status are exposed or writable.
6. UI never reports a successful save without a confirmed server response.
7. Tests cover the limits, duplicate handling, and privacy boundaries.
