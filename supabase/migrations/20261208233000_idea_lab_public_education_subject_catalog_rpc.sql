-- Public, read-only RPC for the Education subject catalogue.
-- SECURITY INVOKER preserves the caller's RLS and column-level grants.
-- No teacher profile or other private data is returned.

begin;

create or replace function public.idea_lab_list_education_subject_catalog()
returns table (
  category_slug text,
  category_name_uz text,
  category_name_ru text,
  category_name_en text,
  category_sort_order smallint,
  subject_slug text,
  subject_name_uz text,
  subject_name_ru text,
  subject_name_en text,
  subject_sort_order smallint
)
language sql
stable
security invoker
set search_path = ''
as $function$
  select
    c.slug,
    c.name_uz,
    c.name_ru,
    c.name_en,
    c.sort_order,
    s.slug,
    s.name_uz,
    s.name_ru,
    s.name_en,
    s.sort_order
  from idea_app.education_subject_categories as c
  join idea_app.education_subjects as s
    on s.category_id = c.id
  where c.is_active = true
    and s.is_active = true
  order by c.sort_order, s.sort_order, c.slug, s.slug;
$function$;

revoke all on function public.idea_lab_list_education_subject_catalog()
  from public, anon, authenticated;
grant execute on function public.idea_lab_list_education_subject_catalog()
  to anon, authenticated;

comment on function public.idea_lab_list_education_subject_catalog() is
  'Read-only Education subject catalogue. SECURITY INVOKER; returns active category and subject labels only.';

commit;
