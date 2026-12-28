-- Allow the server-managed Super Admin role in the platform role table.
-- Role assignment remains restricted to the trusted server-side admin API.
alter table public.user_roles
  drop constraint if exists user_roles_role_check;

alter table public.user_roles
  add constraint user_roles_role_check
  check (role = any (array[
    'investor'::text,
    'resource_owner'::text,
    'admin'::text,
    'moderator'::text,
    'super_admin'::text
  ]));
