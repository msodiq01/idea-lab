-- IDEA LAB Education: read-only moderator-role preflight.
-- Run only in the intended STAGING project before implementing teacher moderation.
-- This script reads metadata and aggregate counts only; it does not expose user IDs
-- or modify roles, policies, grants, profiles, or application data.

-- 1) Confirm the expected role table and exact column types.
select
  c.table_schema,
  c.table_name,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name = 'user_roles'
order by c.ordinal_position;

-- 2) Confirm RLS state and policies without reading role assignments.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as rls_enabled,
  c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'user_roles';

select
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check
from pg_policies
where schemaname = 'public' and tablename = 'user_roles'
order by policyname;

-- 3) Inspect grants: identify whether browser roles can mutate role assignments.
select
  grantee,
  privilege_type,
  is_grantable
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name = 'user_roles'
order by grantee, privilege_type;

-- 4) Aggregate only: never return account IDs or emails.
-- Use dynamic SQL so the script remains runnable when the role table is absent.
do $preflight$
declare
  role_counts text;
begin
  if to_regclass('public.user_roles') is null then
    raise notice 'public.user_roles is absent in this staging database; no role counts can be inspected.';
  else
    execute $query$
      select string_agg(role::text || '=' || assignment_count::text, ', ' order by role)
      from (
        select role, count(*)::bigint as assignment_count
        from public.user_roles
        where role in ('admin', 'moderator')
        group by role
      ) counts
    $query$ into role_counts;
    raise notice 'Aggregate privileged-role assignments: %', coalesce(role_counts, 'no admin/moderator assignments');
  end if;
end
$preflight$;

-- 5) Find routines that mention the role table; review their definitions separately.
select
  n.nspname as routine_schema,
  p.proname as routine_name,
  pg_get_function_identity_arguments(p.oid) as arguments,
  p.prosecdef as security_definer
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where p.prokind in ('f', 'p', 'w')
  and pg_get_functiondef(p.oid) ilike '%user_roles%'
order by n.nspname, p.proname;

-- 6) Check for triggers attached to user_roles.
select
  t.tgname as trigger_name,
  pg_get_triggerdef(t.oid, true) as trigger_definition
from pg_trigger t
join pg_class c on c.oid = t.tgrelid
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'user_roles'
  and not t.tgisinternal
order by t.tgname;
