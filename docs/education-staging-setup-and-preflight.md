# IDEA LAB Education: staging setup and verification runbook

Status: operational guide only. This document does not create a Supabase project, connect credentials, apply migrations, or change production.

## Purpose

The teacher profile form is currently a non-persistent preview. Before connecting it to Supabase, the project needs a separate staging environment where schema, row-level security (RLS), grants, storage policies, and moderator-role foundations can be verified safely.

## 1. Confirm or create a separate staging project

1. Open the Supabase dashboard and check whether IDEA LAB already has a dedicated staging project.
2. If it does not, create a **new Supabase project** named clearly, for example `idea-lab-staging`.
3. Keep production (`hfxkiudvlmibpffrppzc`) and staging as separate projects. Do not use production as a test environment.
4. Use the same database region as production when available, to reduce environment differences.
5. Use a unique staging database password and store it only in your own password manager.
6. Do not import production users, personal profiles, resumes, or private files into staging. Use synthetic test accounts and fictional data only.
7. Do not paste service-role keys, database passwords, access tokens, or other secrets into this chat or a pull request.

If a staging project already exists, confirm its project name and reference in the dashboard before running any SQL. Do not infer that a project is staging from its name alone.

## 2. Confirm which education migrations exist in staging

Open the staging project's SQL Editor and run this read-only query:

```sql
select
  to_regclass('idea_app.education_profiles') as private_profiles,
  to_regclass('idea_app.education_subject_categories') as subject_categories,
  to_regclass('idea_app.education_subjects') as subjects,
  to_regclass('idea_app.education_teacher_public_profiles') as public_teacher_profiles,
  to_regclass('idea_app.education_teacher_public_subjects') as public_teacher_subjects;
```

A `NULL` value means that table is not present in this staging database. This query does not create or change anything.

Do not apply a migration just because a table is missing. First compare the staging migration history with the repository migrations and review dependencies/order. The repository's disposable PostgreSQL CI already tests the education migration chain; staging still needs its own controlled review.

## 3. Run the moderator-role preflight

1. In the repository, open `supabase/verification/education-moderator-role-preflight.sql`.
2. Copy the complete script into the **staging** SQL Editor and run it.
3. It reads schema metadata, grants, policies, routine/trigger definitions, and aggregate counts only. It does not return account IDs/emails or modify rows, grants, policies, or roles.
4. If `public.user_roles` does not exist, the script reports that fact and continues. Do not create a replacement role table as a workaround.
5. Review whether `anon` or `authenticated` has write privileges on the role table. If either can mutate privileged role assignments, stop and fix that foundation before building moderator actions.
6. Identify the trusted owner-controlled process for granting/revoking `admin` and `moderator`. Do not promote anyone to make tests pass.

## 4. What to share for review

Share only:
- Whether a separate staging project exists (yes/no).
- The staging project reference, if comfortable; never share credentials.
- The table-presence query output.
- The preflight output with any project names or unrelated details removed.

The preflight intentionally reports only aggregate admin/moderator counts, not user identities. Never send screenshots or exports containing email addresses, UUIDs, API keys, database URLs, or personal profile data.

## 5. Exit gates before real profile saving

Real profile CRUD remains blocked until all are confirmed:

- Staging is a separate project from production.
- The private profile migration is present and its constraints match the current form.
- The owner-only RLS policy and browser column grants pass staging tests.
- Anonymous users cannot read private education profiles.
- The trusted moderator-role source and role-grant process are understood.
- File bucket, owner-scoped upload/download policies, MIME restrictions, and size limits are reviewed before enabling uploads.
- Verification state changes only through a trusted server-side operation.
- Draft saving and profile submission are separate actions.
- The teacher explicitly consents to the exact public fields before a public projection can be published.

Until then, keep the form preview disconnected. Do not weaken RLS, expose the private profile table, or use a service-role key in browser code.

## Safety boundary

This runbook is not authorization to query or modify production. No production migration, deployment, merge, or moderator assignment is approved by following these steps.
