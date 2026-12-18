# IDEA LAB — Education subject catalogue

## Purpose

Provide a curated, public taxonomy of learning categories and subjects before learner/teacher accounts or personal cabinets are introduced.

## Data model

- `idea_app.education_subject_categories`: six top-level categories with Uzbek, Russian, and English labels and descriptions.
- `idea_app.education_subjects`: subjects attached to one category, with the same three-language fields.
- Slugs are stable identifiers for URLs and future filters. Display names may change without changing slugs.
- `icon_key` is an allow-listed value rendered through a fixed client-side icon map; database values are never treated as HTML.

## Public access and privacy

- Anonymous and authenticated visitors may read active category/subject metadata only.
- RLS hides inactive categories and subjects. A subject is visible only while its parent category is active.
- Client roles receive column-level SELECT grants only. No public INSERT, UPDATE, or DELETE permissions are granted.
- The taxonomy contains no user IDs, teacher profiles, contact information, private profile fields, or enrolment records.
- Public discovery does not require an IDEA LAB login or a learner/teacher role.

## Initial taxonomy

1. Exact and natural sciences
2. Languages
3. IT and technology
4. Social sciences and humanities
5. Creative arts and design
6. Professional and practical skills

The initial subject set is a starting catalogue, not a claim that courses or teachers already exist. Course and teacher listings will be separate, moderated data models.

## UI behavior

- The page keeps a small static taxonomy fallback so the discovery layout remains understandable before the migration is applied.
- When the public Supabase catalogue is available, `education-catalog.js` replaces the fallback cards with database records.
- Rendering uses DOM nodes and `textContent`; database strings are never inserted as HTML.
- The page uses a non-persistent anonymous Supabase client and does not inspect or create a user session.
- If the migration is unavailable, the page displays a clear status and keeps the initial category labels. It does not invent teachers, courses, enrolment counts, or activity metrics.

## Validation and rollout

1. Review `20261208200000_idea_app_education_subject_catalog.sql`.
2. Run SQL contract tests and the full GitHub Actions suite.
3. Apply the migration to a non-production database when an approved free test environment exists.
4. Verify anonymous users can read active taxonomy rows only.
5. Verify anonymous and authenticated users cannot insert, update, or delete taxonomy rows.
6. Apply to production only after separate explicit approval.

No production migration is applied by this pull request.
