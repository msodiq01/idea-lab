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

Items 3–5 are currently in open draft PRs, not merged into `main`. They were applied to staging only after the exact PR heads and all CI jobs were verified. Staging application does not merge those PRs.

The test workflow applies this same five-file chain to a disposable PostgreSQL database, beginning with the repository's identity/organization migration rather than manually creating `idea_app`. It then runs the four Education integration SQL suites. A passing CI run is evidence for the disposable test database only; it is not evidence that staging has been migrated.

### Migration-history synchronization warning

### Migration-history reconciliation plan (read-only preparation)

The current mismatch has two separate parts, so changing five filenames in the repository's shared migration directory would not by itself make the full repository safe to push:

1. Supabase records the five staging migrations under generated versions 20261208173436, 20261208173441, 20261208173445, 20261208173450, and 20261208173455.
2. The repository's shared supabase/migrations/ directory contains 65 migration files, while the new staging project began with no migration history. Only the five Education-slice migrations have been applied there. Therefore, after aligning those five timestamps, the other repository migrations would still appear pending to a normal repository-wide supabase db push; several are unrelated and some depend on the legacy public schema.

Supabase CLI documentation confirms that supabase migration list compares migration timestamps, not the descriptive filename suffix. It also confirms that migration repair changes the remote tracking table only; it does not execute the SQL. These facts do not justify repairing the history until the complete local/remote scope is isolated and verified.

**Proposed safe sequence — not yet executed:**

1. Keep the existing 65-file application migration directory unchanged.
2. Prepare a separate, temporary Education-only CLI workspace containing exact copies of the five already-applied SQL files, with only their filename timestamp prefixes changed to the five versions currently recorded remotely. Preserve SQL bytes and ordering; do not edit the remote history table.
3. Verify the temporary workspace has exactly those five migration files and no other SQL migrations. Confirm its linked project reference is staging (qyvoukgucxazdqxndptg), never production.

4. With Supabase CLI v3, prefer an explicit remote target instead of relying on a previously linked project. The read-only comparison command is:

   `supabase migration list --remote=qyvoukgucxazdqxndptg`

5. The non-mutating preview command is:

   `supabase db push --dry-run --remote=qyvoukgucxazdqxndptg`

   Supabase documents `--dry-run` as printing the proposed migrations without applying them. The explicit project ref makes the target visible in the command itself. Do not add `--yes`, and do not run the same command without `--dry-run` during this verification stage.

6. If the installed CLI is older and does not support `--remote=<ref>`, stop and check its version-specific help rather than silently switching to an implicit linked target.
4. Run supabase migration list from that isolated workspace and confirm all five versions appear on both sides with no missing local or remote entries.
5. Run supabase db push --dry-run from the same isolated workspace and inspect the complete output. It must show no pending migrations. A dry run is a preview only; do not follow it with a real push without a separate review and authorization.
6. Separately validate that the five SQL file contents match the versions applied to staging, using Git blob/content comparisons and the recorded migration names. If any file differs, stop and investigate rather than treating the timestamp match as proof of SQL equivalence.
7. Only after the above checks should a future deployment workflow be designed. The normal shared repository migration directory must remain blocked from pushing to this partially provisioned staging project until its unrelated migration dependencies are resolved.

**Current safety boundary:** this is a plan only. No filenames were renamed, no migration repair was run, no CLI link was created, no dry-run was executed, and no remote migration history was changed. The first implementation step still requires review of the temporary-workspace mechanics and confirmation that it cannot read or target production credentials.


The Supabase migration-apply operation recorded the five supplied migration names with generated remote versions `20261208173436`, `20261208173441`, `20261208173445`, `20261208173450`, and `20261208173455`. Those generated versions differ from the original timestamp prefixes in the repository filenames.

- The SQL changes are applied and verified in staging.
- Do not run `supabase db push` or any automated migration deployment against this staging project until the remote history and repository filenames have been reconciled through a reviewed, version-preserving process.
- Do not manually edit `supabase_migrations.schema_migrations` or guess at `migration repair` commands.
- Production is not involved in this reconciliation.

## Stage D — Education-specific staging verification

The five-migration Education chain has been applied to staging only. Verified so far:

1. The five migrations are present in the staging migration history.
2. The Education private profile table has RLS enabled with owner-scoped policies; anonymous users have no SELECT access.
3. Authenticated users do not have UPDATE permission on `teacher_verification_status`.
4. Public subject category and subject label columns are readable by anonymous users; their write permissions are not granted.
5. The public teacher projection exposes `display_name` to anonymous users but not owner IDs or moderation-state columns.
6. The subject catalogue RPC is `SECURITY INVOKER`, has a pinned empty search path, and is executable by anonymous users.
7. The catalogue contains 6 active categories and 30 active subjects.
8. No private teacher profiles or public teacher profiles have been created; the staging database contains no test user data.
9. The moderator role table `public.user_roles` is absent. The moderator preflight is blocked; do not execute its aggregate query until the expected table is confirmed.

Still required before enabling profile submission or publication:

- Test owner isolation with at least two synthetic teacher accounts.
- Test invalid fields, status tampering, consent withdrawal, duplicate submissions, and unauthorized reads/writes.
- Inspect Storage policies separately before enabling any upload flow.
- Confirm the existing moderator authority and role-management path; do not create a parallel role system.

The Supabase issue scan returned informational findings only: four private foundation tables have RLS enabled with no policies (deny-by-default and no browser table grants), and one unused foreign-key index was reported on the organization foundation. These are not evidence of public data exposure; review them before expanding the foundation schema.

## Stage E — gates before enabling workflow

Do not implement or enable a trusted teacher submission/moderation Edge Function until all of the following are true:

- The Education migration chain is applied and verified in staging.
- Migration-history synchronization is resolved before any CLI-based migration deployment.
- Moderator authority and the existing role-management path are confirmed; no substitute role system is created.
- Owner isolation, protected verification status, public projection, consent, withdrawal, and Storage tests pass.
- The user explicitly authorizes the next staging-only implementation step.

Production deployment and production database changes require separate explicit authorization after staging verification.

## Current status

- Staging project: created, confirmed, and healthy.
- Staging Education migrations: all five applied successfully.
- Staging application tables: created with no teacher/user data.
- Subject catalogue: 6 categories and 30 subjects seeded.
- RLS/grants: initial metadata checks passed; two-user owner-isolation tests remain pending.
- Migration history: remote versions were generated by the apply tool and differ from repository timestamp prefixes; CLI `db push` is blocked until reconciliation.
- Moderator role table: `public.user_roles` is absent from staging and its creation migration is absent from the tracked migration directory.
- Storage uploads, teacher submission, moderator decisions, merges, and deployment: not enabled or performed.
- Production database: not accessed or modified.
- Teacher profile editor: local page-memory preview only.

## Stage D1 — detailed read-only schema and privilege audit

A further metadata-only audit was run against the staging project after Stage D. No rows were inserted or updated.

- All 9 tables in the `idea_app` schema have row-level security enabled.
- The private `education_profiles` table has owner-scoped SELECT, INSERT, and UPDATE policies for authenticated users. Column grants allow profile fields to be managed, while `teacher_verification_status` is SELECT-only and `role` is not user-updatable.
- The profile primary key is `(user_id, role)`, allowing a user to hold separate student and teacher profile rows.
- The public subject tables expose only their approved read columns to anon/authenticated roles; inactive rows are filtered by RLS.
- Public teacher projection tables have SELECT-only column grants for the public allowlist. No browser-role INSERT or UPDATE grants were found.
- The public teacher subject policy calls `idea_private.education_teacher_public_subject_is_visible(uuid, uuid)`. This helper is SECURITY DEFINER with a pinned `pg_catalog, idea_app` search path and returns only a boolean visibility decision. The `idea_private` schema has USAGE granted to browser roles so the policy can invoke the helper; keep this schema limited to reviewed helper functions and audit any future additions.
- The staging counts remain 0 private Education profiles, 0 public teacher profiles, 0 public teacher-subject links, 6 active categories, and 30 active subjects.
- The public catalogue RPC remains SECURITY INVOKER with an empty pinned search path and is executable by anon/authenticated roles.

The audit confirms the intended column-level access boundary at the metadata level. It does not replace authenticated two-user API tests, nor does it prove the exact SQL bytes previously applied by the migration tool. Do not treat this audit as authorization to enable profile submission, publication, Storage uploads, or moderation.
