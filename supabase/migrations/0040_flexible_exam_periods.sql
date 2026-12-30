-- Let students record any examination, not just the three fixed ones.
--
-- exam_type was limited to form4_final / spm_trial / spm_actual. Students also sit mid-year papers and
-- state or school trials, so the column now accepts any short lowercase key (the app uses preset keys
-- such as form4_mid and form5_mid, plus custom_<name> for an exam the student names themselves), and
-- exam_label stores the display name for a custom exam. The strength rule is unchanged: it averages
-- the points of every exam recorded for a subject (compute_subject_strengths).
alter table public.academic_results
  drop constraint if exists academic_results_exam_type_check;

alter table public.academic_results
  add constraint academic_results_exam_type_check
    check (exam_type ~ '^[a-z0-9_]{1,40}$');

alter table public.academic_results
  add column if not exists exam_label text
    check (exam_label is null or char_length(exam_label) between 1 and 60);

comment on column public.academic_results.exam_label is
  'Display name for a student-named exam (exam_type custom_*); null for the preset exams.';
