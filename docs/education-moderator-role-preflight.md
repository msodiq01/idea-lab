# Education moderator-role preflight

## Why this gate exists

The existing career moderation migrations refer to `public.user_roles(user_id, role)`, but the repository's tracked migration directory does not contain the table-creation migration. The live database may have been bootstrapped outside the repository. We must not infer its grants, RLS, role assignment process, or current administrator membership from those references alone.

Education moderation must reuse the existing `admin` / `moderator` authority. It must not create a parallel moderator table or silently change role assignments.

## Required staging inspection

Run `supabase/verification/education-moderator-role-preflight.sql` against the intended **staging** project, not production. It is read-only and returns:
- exact columns/types for `public.user_roles`;
- RLS status and policies;
- table grants, including whether `anon` or `authenticated` can write;
- aggregate counts for `admin` and `moderator` only (no account identifiers);
- routines and triggers that may grant or revoke roles.

Before implementation, confirm:
1. The table exists and its owner/constraints match the existing queries.
2. Browser roles cannot insert, update, or delete privileged role assignments.
3. The only trusted role-grant/revocation path is identified and documented.
4. At least one legitimate admin account is provisioned through that trusted path; do not add or promote accounts as part of this feature.
5. The role lookup used by the teacher moderation service is compatible with the real RLS and schema.

## Education workflow design constraints

- Teacher submission is owner-scoped: the authenticated user can submit only their own `role='teacher'` profile.
- The verification state remains non-user-editable.
- Moderator queue and decisions require the existing `admin` or `moderator` role, checked server-side on every request.
- A moderator may approve or reject verification; rejection/needs-changes must not make the public projection visible.
- Publication is a separate action and requires explicit teacher consent.
- Public projection writes are server-only; browser clients receive only its explicit public-column allowlist.
- Teacher withdrawal immediately hides the projection and its subject links.
- Every moderator decision records actor, target, decision, note, and timestamp in an append-only audit record.
- No production migration, deployment, or role assignment is authorized by this design gate.

## Known repository-side blocker (not a live verification)

The current `supabase/README.md` repository snapshot records:
- zero Auth users at the time that report was written;
- zero `admin` / `moderator` assignments in `public.user_roles`;
- moderator-only IDEA COIN test-credit operations therefore return 403 until a role is provisioned through the trusted owner process.

Treat this as a **repository-documented historical status**, not proof of the current live database state. The staging preflight remains mandatory. Do not promote a user, create a role row, or use production as a test environment to clear this blocker.

If staging also reports zero moderator assignments, implementation can still be tested with synthetic role fixtures in disposable PostgreSQL, but real moderator acceptance must remain blocked until the project owner provisions a legitimate administrator through the documented trusted process. Never weaken the server-side role check to make the UI appear functional.

## Exit criteria

Only after the staging preflight output is reviewed should a follow-up change add the narrow server-side commands, audit schema, and disposable-PostgreSQL integration tests. If the role table is absent or writable by browser roles, stop and resolve that foundation first.
