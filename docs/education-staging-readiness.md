# IDEA LAB Education — staging readiness runbook

## Purpose and hard boundary

This runbook prepares a separate Supabase staging project for Education profile and catalogue work. It does not authorize production changes.

- Staging is a separate Supabase project; keep its dashboard clearly distinguished from production.
- Do not reuse production database passwords, API keys, service-role keys, or production data.
- Use synthetic test accounts and synthetic documents only.
- Never paste passwords, access tokens, anon keys, service-role keys, SMTP credentials, or database connection strings into ChatGPT, GitHub issues, pull requests, or source files.
- Do not merge, deploy, link a CLI session, or execute SQL against production as part of this runbook.

## Stage A — isolated project confirmation

1. Confirm the project name and reference in the Supabase dashboard before every write.
2. Keep the staging project reference in the team's private environment inventory; do not publish credentials or connection strings.
3. Use a unique staging database password stored only in the approved password manager.
4. Keep staging Auth redirect URLs restricted to staging origins and use controlled test inboxes.
5. Do not copy production user records, personal information, resumes, profile images, or private files.

## Stage B — Auth and Storage safeguards

1. Use test-only email addresses and staging-specific mail configuration. Do not send real user notifications from staging.
2. Inspect existing Storage buckets and policies before creating any bucket.
3. Do not enable public access for teacher resumes, qualifications, identity evidence, or private profile documents.
4. Keep private files in private buckets with short-lived, owner-authorized access only after a separate policy review.
5. The current Education UI is preview-only; no teacher document upload or trusted submission endpoint is enabled.

## Stage C — migration inventory and scope decision

The repository has 65 SQL files in `supabase/migrations/`, but they are not a self-contained, universally replayable baseline for a brand-new project.

Important findings:

- `supabase/schema.sql` is a separate legacy `public`-schema bootstrap file, not one of the 65 timestamped migrations. It creates legacy public tables and permissive initial discovery policies. It must not be treated as an Education prerequisite or applied to production.
- `20261115_security_hardening.sql` assumes legacy `public` tables such as `projects`, `profiles`, `job_posts`, and `specialist_profiles` already exist. It is not safe to run first on an empty project.
- The tracked migration directory does not create `public.user_roles`, although career moderation, IDEA COIN administration, and the Education moderator preflight expect it. The staging project currently has no such table. Do not invent a parallel role table or grant moderator authority until the existing role model is resolved.
- The separate Education CI workflow uses a disposable PostgreSQL database. It is not the staging Supabase project.

For the current Education staging slice, use the narrower dependency chain below rather than replaying unrelated legacy, supplier-verification, career, marketplace, or IDEA COIN migrations:

1. `20261116120000_idea_app_identity_organizations.sql` — creates the private `idea_app` schema and foundational identity/organization tables. This is the schema prerequisite used to avoid importing the legacy public baseline.
2. `20261208120000_idea_app_education_profiles.sql` — private student/teacher profiles.
3. `20261208200000_idea_app_education_subject_catalog.sql` — public subject taxonomy.
4. `20261208230000_idea_app_education_teacher_public_projection.sql` — separate, public-safe teacher projection.
5. `20261208233000_idea_lab_public_education_subject_catalog_rpc.sql` — read-only subject catalogue RPC.

Items 3–5 are currently in open draft PRs, not merged into `main`. They may be used for staging verification only after the exact PR head and successful CI checks are confirmed. Staging verification does not merge those PRs.

The test workflow applies this same five-file chain to a disposable PostgreSQL database, beginning with the repository's identity/organization migration rather than manually creating `idea_app`. It then runs the four Education integration SQL suites. A passing CI run is evidence for the disposable test database only; it is not evidence that staging has been migrated.

Before any staging write:
- Reconfirm the target project reference from the dashboard.
- Confirm the staging migration history is empty or reconcile it without guessing.
- Confirm the exact migration file versions and order above.
- Confirm the current CI run passes all required jobs.
- Review each migration's DDL, RLS, grants, functions, and rollback implications.
- Stop if the repository branch, PR head, or target project is ambiguous.

Do not run `supabase db push`, `supabase db reset`, `supabase migration repair`, or apply unrelated migrations as a shortcut.

## Stage D — Education-specific staging verification

After the reviewed Education chain is applied to staging only:

1. Verify `idea_app.education_profiles` has owner-only row access.
2. Verify browser roles cannot write `teacher_verification_status`.
3. Verify anonymous users cannot read private teacher profiles, qualifications, resume paths, or avatar storage paths.
4. Verify the public teacher projection exposes only its explicit public column allowlist.
5. Verify only published, verified, moderator-approved, consented teacher profiles are visible.
6. Verify subject links are visible only for published profiles and active subjects/categories.
7. Run `supabase/verification/education-moderator-role-preflight.sql` only after confirming `public.user_roles` exists. The current staging project does not have this table, so the moderator preflight is presently blocked; do not execute its aggregate query until the table is confirmed.
8. Test owner isolation with at least two synthetic teacher accounts.
9. Test invalid fields, status tampering, consent withdrawal, duplicate submissions, and unauthorized reads/writes.
10. Inspect Storage policies separately before enabling any upload flow.

## Stage E — gates before enabling workflow

Do not implement or enable a trusted teacher submission/moderation Edge Function until all of the following are true:

- The Education migration chain is applied and verified in staging.
- Moderator authority and the existing role-management path are confirmed; no substitute role system is created.
- Owner isolation, protected verification status, public projection, consent, withdrawal, and Storage tests pass.
- The user explicitly authorizes the next staging-only implementation step.

Production deployment and production database changes require separate explicit authorization after staging verification.

## Current status

- Staging project: created and confirmed; migration history is empty.
- Staging schemas: no application tables exist in `public`, `idea_app`, or `idea_private`.
- Staging writes: none performed yet.
- Education dependency plan: narrowed to the five-file chain in Stage C.
- Education CI: updated to test the repository identity/organization prerequisite plus the four Education migrations in a disposable PostgreSQL database; verify the latest run before staging writes.
- Moderator role table: `public.user_roles` is absent from the staging project and its creation migration is absent from the tracked migration directory.
- Production database: not accessed or modified.
- Teacher profile editor: local page-memory preview only.
- Teacher verification submission: intentionally disabled.
