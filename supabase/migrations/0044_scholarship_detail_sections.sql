-- The rest of a scholarship page (what it covers, how to apply, documents,
-- selection, bond, contact …) as readable sections for the detail page.
--
-- The crawler stores them as record.detail_sections =
--   [{key, title, items: [text]}]
-- in the admin-only discovery staging row, refreshed on every run. As with the
-- official requirement documents (0030) this read-only function serves them for a
-- PUBLISHED scholarship only, so no column has to be copied by every publish and
-- monitoring function.
--
-- Rules, re-applied here although the crawler already enforces them:
--   * the scholarship must be published (linked from a non-ignored discovery)
--     and visible as active or expired — not flagged or archived
--   * a section needs a title of 1-120 characters and a list of text items
--   * at most 14 sections, 24 items each, 600 characters per item
create function public.scholarship_detail_sections(p_scholarship_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with raw as (
    select sec, ord
      from public.scholarships s
      join public.scholarship_discoveries d
        on d.scholarship_id = s.id and d.review_state <> 'ignored'
      cross join lateral jsonb_array_elements(
        case when jsonb_typeof((d.extracted_record || d.approved_overrides) -> 'detail_sections') = 'array'
             then (d.extracted_record || d.approved_overrides) -> 'detail_sections'
             else '[]'::jsonb end
      ) with ordinality as x(sec, ord)
     where s.id = p_scholarship_id
       and s.status in ('active', 'expired')
  ), valid as (
    select sec, ord
      from raw
     where jsonb_typeof(sec) = 'object'
       and jsonb_typeof(sec -> 'title') = 'string'
       and length(trim(sec ->> 'title')) between 1 and 120
       and jsonb_typeof(sec -> 'items') = 'array'
     order by ord
     limit 14
  ), cleaned as (
    select ord,
           left(trim(sec ->> 'title'), 120) as title,
           case when jsonb_typeof(sec -> 'key') = 'string' and sec ->> 'key' ~ '^[a-z_]{1,20}$'
                then sec ->> 'key' else 'other' end as key,
           (select coalesce(jsonb_agg(left(trim(item #>> '{}'), 600) order by n), '[]'::jsonb)
              from (select item, n
                      from jsonb_array_elements(sec -> 'items') with ordinality as y(item, n)
                     where jsonb_typeof(item) = 'string'
                       and length(trim(item #>> '{}')) > 0
                     order by n
                     limit 24) kept) as items
      from valid
  )
  select coalesce(
           (select jsonb_agg(jsonb_build_object('key', key, 'title', title, 'items', items) order by ord)
              from cleaned
             where jsonb_array_length(items) > 0),
           '[]'::jsonb)
$$;

revoke all on function public.scholarship_detail_sections(uuid) from public;
grant execute on function public.scholarship_detail_sections(uuid) to anon, authenticated;
