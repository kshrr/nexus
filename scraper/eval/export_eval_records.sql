-- Records for writing the retrieval evaluation questions (scraper/eval/rag_questions.json).
--
-- READ-ONLY: one SELECT, no writes, no functions with side effects.
-- PUBLIC DATA ONLY: published scholarships (status = 'active') and active
-- courses at active universities, which are the records students see and the
-- only ones match_knowledge_chunks can return. Only short structured fields
-- are selected (no descriptions, no admin, crawler or student tables).
--
-- Run it in the Supabase SQL editor and paste the single JSON value back.
-- Courses are capped at 6 per university and 60 overall, to keep the paste short.
with scholarships as (
  select 'scholarship' as type,
         s.id,
         s.name,
         s.provider as owner,
         array_to_string(s.education_levels, ', ') as level,
         array_to_string(s.field_of_study, ', ') as fields,
         s.deadline::text as deadline,
         left(s.funding_amount, 80) as funding
    from public.scholarships s
   where s.status = 'active'
), courses as (
  select 'course' as type, id, name, owner, level, fields, null::text as deadline, duration as funding
    from (
      select c.id,
             c.name,
             u.name as owner,
             c.pathway_type as level,
             c.field_of_study as fields,
             case when c.duration_months is not null then c.duration_months || ' months' end as duration,
             row_number() over (partition by u.id order by c.name) as n
        from public.courses c
        join public.universities u on u.id = c.university_id
       where c.is_active and u.is_active
    ) ranked
   where n <= 6
   order by owner, name
   limit 60
)
select json_agg(r order by r.type desc, r.owner, r.name) as records
  from (select * from scholarships union all select * from courses) r;
