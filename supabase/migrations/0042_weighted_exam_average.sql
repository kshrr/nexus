-- A student's latest results say the most about where they are now, so a subject's average now
-- weights each exam instead of counting them all equally. SPM Actual counts 4, SPM Trial 3,
-- Form 5 mid-year 2, Form 4 exams 1, and an exam the student named themselves 2.
-- The Strong / Average / Weak cut-offs (7.0 / 4.0) are unchanged. src/types EXAM_WEIGHTS mirrors
-- this and a database test checks the two agree.
create or replace function public.exam_weight(p_exam text)
returns numeric
language sql
immutable
as $$
  select case p_exam
    when 'spm_actual'  then 4
    when 'spm_trial'   then 3
    when 'form5_mid'   then 2
    when 'form4_final' then 1
    when 'form4_mid'   then 1
    else 2
  end::numeric;
$$;

grant execute on function public.exam_weight(text) to anon, authenticated;

create or replace function public.compute_subject_strengths(p_user_id uuid default auth.uid())
returns void
language plpgsql
as $$
begin
  if auth.uid() is not null and p_user_id is distinct from auth.uid() then
    raise exception 'not authorised to compute strengths for another user'
      using errcode = '42501';
  end if;

  delete from public.subject_strengths where user_id = p_user_id;

  insert into public.subject_strengths
    (user_id, subject_code, strength, average_points, exam_count, computed_at)
  select
    user_id,
    subject_code,
    case
      when round(weighted, 2) >= 7.0 then 'strong'
      when round(weighted, 2) >= 4.0 then 'average'
      else 'weak'
    end,
    round(weighted, 2),
    exams,
    now()
  from (
    select
      ar.user_id,
      ar.subject_code,
      sum(public.grade_to_points(ar.grade) * public.exam_weight(ar.exam_type))
        / sum(public.exam_weight(ar.exam_type)) as weighted,
      count(*) as exams
    from public.academic_results ar
    where ar.user_id = p_user_id
    group by ar.user_id, ar.subject_code
  ) averaged;
end;
$$;

-- Recompute everyone's stored strengths under the new weighting.
do $$
declare
  student record;
begin
  for student in select distinct user_id from public.academic_results loop
    perform public.compute_subject_strengths(student.user_id);
  end loop;
end;
$$;
