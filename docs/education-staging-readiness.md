# IDEA LAB Education — staging readiness runbook

## Purpose and hard boundary

This runbook prepares a separate Supabase staging project for Education profile and moderation work. It does not authorize production changes.

- Create a completely separate Supabase project named clearly as IDEA LAB staging.
- Do not reuse the production project, production database password, production API keys, or production service-role key.
- Do not copy production user records, personal information, resumes, profile images, or other private files into staging.
- Use synthetic test accounts and synthetic documents only.
- Never paste passwords, access tokens, anon keys, service-role keys, SMTP credentials, or database connection strings into ChatGPT, GitHub issues, pull requests, or source files.
- Do not merge, deploy, link a CLI session, or execute SQL against production as part of this runbook.

## Stage A — create the isolated project manually

1. In the Supabase dashboard, create a new project in the correct IDEA LAB organization.
2. Give it an unmistakable name such as `IDEA LAB — STAGING`.
3. Choose a region suitable for the application and record the project reference in the team's private environment inventory. Do not post credentials or connection strings.
4. Set a new, unique database password and store it only in the team's approved password manager.
5. Confirm the dashboard project name and project reference both identify staging before doing any database work.
6. Keep production and staging browser tabs visibly distinguishable. If there is any doubt about the selected project, stop.

## Stage B — safe Auth and Storage configuration

1. Configure staging Auth redirect URLs to staging origins only. Do not add the production site as a staging redirect.
2. Use test-only email addresses and a staging-specific mail provider/configuration. Do not send real user notifications from staging.
3. If email confirmation is enabled, test only with controlled test inboxes.
4. Inspect existing Storage buckets and policies before creating any bucket. Use synthetic files only.
5. Do not enable public access for teacher resumes, qualifications/document fields, identity evidence, or private profile documents.
6. Keep private files in private buckets and use short-lived, owner-authorized access only after a separate policy review.

## Stage C — repository and migration inventory (read-only first)

The repository contains more migrations than the Education subset. The Education CI workflow creates a disposable PostgreSQL database and applies four Education migrations, but that CI database is not a Supabase staging project.

Before linking a CLI or applying migrations:

1. Inventory every file under `supabase/migrations/`, not only the four Education files.
2. Review the complete migration history and identify prerequisites, existing schemas, extensions, triggers, functions, and policies.
3. Confirm which migrations are already represented in the staging project's migration history.
4. Confirm the staging project reference from its dashboard one more time.
5. If the repository migration history is incomplete or does not match staging, stop and prepare a reconciliation plan. Do not guess or repair migration history.

After the inventory is reviewed, a maintainer may authenticate the Supabase CLI locally and link it to the staging project only. Keep the project reference explicit. Never put a database password or token in a command that will be saved in shell history.

Use read-only inspection first:
- Check the linked project reference and dashboard project name.
- Inspect the migration list.
- Run a dry-run plan, if supported by the installed CLI version.
- Review every proposed migration in order and check that the target is staging.

**Do not run `supabase db push`, `supabase db reset`, `supabase migration repair`, or any SQL apply command yet.** A dry-run is not authorization to apply. The full migration inventory and proposed plan must be reviewed before any write.

## Stage D — Education-specific staging gates

Only after Stage C is complete and explicitly reviewed:

1. Apply the reviewed repository migrations to staging only, in their intended order.
2. Verify the private profile table has owner-only row access and that browser roles cannot update verification status.
3. Verify anonymous users cannot read private teacher profiles or qualification/document fields.
4. Verify the public teacher projection exposes only the explicitly granted public columns and only published profiles meeting all verification, moderator-approval, and teacher-consent requirements.
5. Run `supabase/verification/education-moderator-role-preflight.sql` against staging. It reports schema, policies, grants, and aggregate role counts; it must not be modified to print user IDs or emails.
6. Review the moderator role assignment process with a trusted maintainer. Do not assume a moderator account exists.
7. Test owner isolation with at least two synthetic teacher accounts.
8. Test duplicate submissions, invalid fields, status tampering, unauthorized moderator actions, consent withdrawal, and rate limiting.
9. Verify private Storage policies with synthetic files before any upload UI or endpoint is enabled.

## Stage E — approval required before implementation

Do not implement or enable a trusted teacher submission Edge Function until all of the following are true:

- A separate staging project exists and its project reference is confirmed.
- The full migration inventory and staging migration plan have been reviewed.
- Staging-only migrations have been applied and verified.
- Moderator authority and role-management path are confirmed.
- Owner isolation, protected status fields, public projection, consent, withdrawal, and Storage tests pass.
- The user explicitly authorizes the next staging-only implementation step.

Production deployment and production database changes require a separate explicit authorization after staging verification.

## Current status

- Staging project: not yet confirmed.
- Production database: not accessed or modified by this runbook.
- Education CI PostgreSQL: disposable test database only, not staging.
- Teacher profile editor: local page-memory preview only.
- Teacher verification submission: intentionally disabled.
